package com.casahub.agent;

import com.casahub.CasaHubApplication;
import com.casahub.ai.LocalAiService;
import com.casahub.common.BusinessRuleException;
import com.casahub.security.User;
import com.casahub.security.UserRepository;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.time.format.DateTimeFormatter;
import java.util.*;

@Service
public class AgentService {

    private static final ZoneId MERIDA = ZoneId.of(CasaHubApplication.APP_TIMEZONE);
    private static final int MAX_TOOL_ROUNDS = 5;

    private final AgentConversationRepository conversationRepository;
    private final AgentMessageRepository messageRepository;
    private final AgentPendingActionRepository actionRepository;
    private final AgentToolRegistry toolRegistry;
    private final LocalAiService localAiService;
    private final UserRepository userRepository;

    public AgentService(
            AgentConversationRepository conversationRepository,
            AgentMessageRepository messageRepository,
            AgentPendingActionRepository actionRepository,
            AgentToolRegistry toolRegistry,
            LocalAiService localAiService,
            UserRepository userRepository
    ) {
        this.conversationRepository = conversationRepository;
        this.messageRepository = messageRepository;
        this.actionRepository = actionRepository;
        this.toolRegistry = toolRegistry;
        this.localAiService = localAiService;
        this.userRepository = userRepository;
    }

    public List<AgentDtos.ConversationSummary> listConversations(Long userId) {
        return conversationRepository.findByUserIdOrderByUpdatedAtDesc(userId).stream()
                .map(c -> new AgentDtos.ConversationSummary(c.getId(), c.getTitle(), c.getCreatedAt(), c.getUpdatedAt()))
                .toList();
    }

    public AgentDtos.ConversationDetail getConversation(Long conversationId, Long userId) {
        AgentConversation conv = requireOwnedConversation(conversationId, userId);
        List<AgentDtos.MessageResponse> msgs = messageRepository
                .findByConversationIdOrderByCreatedAtAscIdAsc(conv.getId())
                .stream()
                .filter(m -> m.getRole() != AgentMessageRole.TOOL)
                .map(this::toMessageResponse)
                .toList();
        List<AgentDtos.PendingActionResponse> actions = actionRepository
                .findByConversationIdOrderByCreatedAtAscIdAsc(conv.getId())
                .stream()
                .map(this::toActionResponse)
                .toList();
        return new AgentDtos.ConversationDetail(
                conv.getId(),
                conv.getTitle(),
                localAiService.getConfig().agentModel(),
                msgs,
                actions
        );
    }

    @Transactional
    public void deleteConversation(Long conversationId, Long userId) {
        AgentConversation conv = requireOwnedConversation(conversationId, userId);
        conversationRepository.delete(conv);
    }

    public AgentDtos.ChatResponse chat(AgentDtos.ChatRequest req, Long actorUserId) {
        User actor = userRepository.findById(actorUserId)
                .orElseThrow(() -> new BusinessRuleException("USER_NOT_FOUND", "Usuario no encontrado.", HttpStatus.NOT_FOUND));

        AgentConversation conv;
        if (req.conversationId() != null) {
            conv = requireOwnedConversation(req.conversationId(), actorUserId);
        } else {
            conv = new AgentConversation();
            conv.setUserId(actorUserId);
            String clean = req.message().trim();
            conv.setTitle(clean.length() > 64 ? clean.substring(0, 61) + "..." : clean);
            conv = conversationRepository.save(conv);
        }

        // Persist user message
        AgentMessage userMsg = new AgentMessage();
        userMsg.setConversationId(conv.getId());
        userMsg.setRole(AgentMessageRole.USER);
        userMsg.setContent(req.message().trim());
        messageRepository.save(userMsg);

        // Build OpenAI message history (system + last 12 messages)
        List<Map<String, Object>> promptMessages = new ArrayList<>();
        promptMessages.add(Map.of("role", "system", "content", buildSystemPrompt(actor)));

        List<AgentMessage> history = messageRepository.findByConversationIdOrderByCreatedAtAscIdAsc(conv.getId());
        int startIdx = Math.max(0, history.size() - 12);
        for (int i = startIdx; i < history.size(); i++) {
            AgentMessage m = history.get(i);
            if (m.getRole() == AgentMessageRole.USER) {
                promptMessages.add(Map.of("role", "user", "content", m.getContent()));
            } else if (m.getRole() == AgentMessageRole.ASSISTANT) {
                promptMessages.add(Map.of("role", "assistant", "content", m.getContent()));
            }
        }

        List<Map<String, Object>> tools = toolRegistry.getOpenAiToolDefinitions();
        List<String> toolsUsed = new ArrayList<>();
        List<AgentPendingAction> createdActions = new ArrayList<>();
        long totalLatencyMs = 0L;
        String modelUsed = localAiService.getConfig().agentModel();
        String finalText = "";

        for (int round = 0; round < MAX_TOOL_ROUNDS; round++) {
            LocalAiService.AgentTurnResult turn = localAiService.chatWithTools(
                    promptMessages, tools, req.modelOverride());
            totalLatencyMs += turn.latencyMs();
            modelUsed = turn.modelUsed();

            if (turn.toolCalls().isEmpty()) {
                finalText = turn.content();
                break;
            }

            // Record assistant message requesting tool calls
            List<Map<String, Object>> tcPayload = turn.toolCalls().stream()
                    .map(tc -> Map.<String, Object>of(
                            "id", tc.id(),
                            "type", "function",
                            "function", Map.of("name", tc.name(), "arguments", tc.argumentsJson())
                    ))
                    .toList();

            Map<String, Object> assistantToolMsg = new LinkedHashMap<>();
            assistantToolMsg.put("role", "assistant");
            assistantToolMsg.put("content", turn.content().isBlank() ? "" : turn.content());
            assistantToolMsg.put("tool_calls", tcPayload);
            promptMessages.add(assistantToolMsg);

            // Execute each tool call against real PostgreSQL / PendingAction table
            for (LocalAiService.AgentToolCall tc : turn.toolCalls()) {
                if (!toolsUsed.contains(tc.name())) {
                    toolsUsed.add(tc.name());
                }
                var exec = toolRegistry.executeTool(tc.name(), tc.argumentsJson(), conv.getId(), actorUserId);
                if (exec.createdAction() != null) {
                    createdActions.add(exec.createdAction());
                }
                Map<String, Object> toolResultMsg = new LinkedHashMap<>();
                toolResultMsg.put("role", "tool");
                toolResultMsg.put("tool_call_id", tc.id());
                toolResultMsg.put("name", tc.name());
                toolResultMsg.put("content", exec.jsonOutput());
                promptMessages.add(toolResultMsg);
            }
        }

        if (finalText == null || finalText.isBlank()) {
            if (!createdActions.isEmpty()) {
                finalText = "Preparé la propuesta abajo. Revísala y confirma cuando estés listo.";
            } else {
                finalText = "Listo, consulté los datos de CasaHub pero el modelo no devolvió texto. Intenta reformular tu pregunta.";
            }
        }

        AgentMessage assistantMsg = new AgentMessage();
        assistantMsg.setConversationId(conv.getId());
        assistantMsg.setRole(AgentMessageRole.ASSISTANT);
        assistantMsg.setContent(finalText);
        assistantMsg.setModelUsed(modelUsed);
        assistantMsg.setToolsUsed(toolsUsed.isEmpty() ? null : String.join(",", toolsUsed));
        assistantMsg.setLatencyMs(totalLatencyMs);
        assistantMsg = messageRepository.save(assistantMsg);

        conv.setUpdatedAt(OffsetDateTime.now());
        conversationRepository.save(conv);

        return new AgentDtos.ChatResponse(
                conv.getId(),
                conv.getTitle(),
                toMessageResponse(assistantMsg),
                createdActions.stream().map(this::toActionResponse).toList()
        );
    }

    @Transactional
    public AgentDtos.PendingActionResponse confirmAction(Long actionId, Long actorUserId) {
        AgentPendingAction action = actionRepository.findById(actionId)
                .orElseThrow(() -> new BusinessRuleException("ACTION_NOT_FOUND", "Acción no encontrada.", HttpStatus.NOT_FOUND));
        if (!action.getUserId().equals(actorUserId)) {
            throw new BusinessRuleException("FORBIDDEN_ACTION", "Solo quien solicitó la acción puede confirmarla.", HttpStatus.FORBIDDEN);
        }
        if (action.getStatus() == AgentActionStatus.BLOCKED_PHOTO) {
            throw new BusinessRuleException(
                    "PHOTO_REQUIRED",
                    "Esta tarea requiere foto obligatoria antes de marcarse como Hecho.",
                    HttpStatus.BAD_REQUEST
            );
        }
        if (action.getStatus() != AgentActionStatus.PENDING) {
            throw new BusinessRuleException("ACTION_ALREADY_RESOLVED", "Esta acción ya fue resuelta.", HttpStatus.CONFLICT);
        }

        String resultMsg = toolRegistry.executeConfirmedAction(action, actorUserId);
        action.setStatus(AgentActionStatus.CONFIRMED);
        action.setResultMessage(resultMsg);
        action.setResolvedAt(OffsetDateTime.now());
        action = actionRepository.save(action);
        return toActionResponse(action);
    }

    @Transactional
    public AgentDtos.PendingActionResponse cancelAction(Long actionId, Long actorUserId) {
        AgentPendingAction action = actionRepository.findById(actionId)
                .orElseThrow(() -> new BusinessRuleException("ACTION_NOT_FOUND", "Acción no encontrada.", HttpStatus.NOT_FOUND));
        if (!action.getUserId().equals(actorUserId)) {
            throw new BusinessRuleException("FORBIDDEN_ACTION", "Solo quien solicitó la acción puede cancelarla.", HttpStatus.FORBIDDEN);
        }
        if (action.getStatus() != AgentActionStatus.PENDING) {
            throw new BusinessRuleException("ACTION_ALREADY_RESOLVED", "Esta acción ya fue resuelta.", HttpStatus.CONFLICT);
        }
        action.setStatus(AgentActionStatus.CANCELLED);
        action.setResultMessage("Acción cancelada por el usuario.");
        action.setResolvedAt(OffsetDateTime.now());
        action = actionRepository.save(action);
        return toActionResponse(action);
    }

    // ---- Internal Helpers ----

    private AgentConversation requireOwnedConversation(Long id, Long userId) {
        AgentConversation conv = conversationRepository.findById(id)
                .orElseThrow(() -> new BusinessRuleException("CONVERSATION_NOT_FOUND", "Conversación no encontrada.", HttpStatus.NOT_FOUND));
        if (!conv.getUserId().equals(userId)) {
            throw new BusinessRuleException("FORBIDDEN", "No tienes acceso a esta conversación.", HttpStatus.FORBIDDEN);
        }
        return conv;
    }

    private String buildSystemPrompt(User actor) {
        ZonedDateTime nowMerida = ZonedDateTime.now(MERIDA);
        String todayStr = LocalDate.now(MERIDA).toString();
        String timeStr = nowMerida.format(DateTimeFormatter.ofPattern("HH:mm"));
        return """
                Eres el Agente IA Familiar de CasaHub (una familia de 7 personas en Mérida, Yucatán, México).
                Usuario actual: %s (ID %d). Fecha actual: %s, hora local: %s (America/Merida).
                Reglas estrictas:
                1. Responde siempre en español claro, amable y conciso.
                2. NUNCA inventes cifras, fechas, teléfonos, precios ni stock. Usa SIEMPRE las herramientas disponibles para consultar PostgreSQL antes de responder.
                3. Para cualquier cambio (ajustar inventario, agregar a lista de compras, cambiar estado de tarea o agendar evento), usa la herramienta propose_* correspondiente y avisa al usuario que confirme en la tarjeta de abajo.
                4. Si propose_task_status_change responde BLOCKED_PHOTO, explica con claridad que la tarea exige evidencia fotográfica obligatoria y que debe usar el botón de cámara.
                5. Formatea montos en pesos mexicanos (MXN) y horas en formato 24h.
                """.formatted(actor.getName(), actor.getId(), todayStr, timeStr);
    }

    private AgentDtos.MessageResponse toMessageResponse(AgentMessage m) {
        List<String> tools = (m.getToolsUsed() == null || m.getToolsUsed().isBlank())
                ? List.of()
                : Arrays.asList(m.getToolsUsed().split(","));
        return new AgentDtos.MessageResponse(
                m.getId(),
                m.getRole(),
                m.getContent(),
                m.getModelUsed(),
                tools,
                m.getLatencyMs(),
                m.getCreatedAt()
        );
    }

    private AgentDtos.PendingActionResponse toActionResponse(AgentPendingAction a) {
        return new AgentDtos.PendingActionResponse(
                a.getId(),
                a.getConversationId(),
                a.getActionType(),
                a.getStatus(),
                a.getSummary(),
                a.getPayloadJson(),
                a.getResultMessage(),
                a.getBlockedTaskId(),
                a.getCreatedAt(),
                a.getResolvedAt()
        );
    }
}

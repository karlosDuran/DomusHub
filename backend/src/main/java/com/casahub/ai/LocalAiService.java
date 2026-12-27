package com.casahub.ai;

import com.casahub.CasaHubApplication;
import com.casahub.common.AppSettingService;
import com.casahub.common.BusinessRuleException;
import com.casahub.config.CasaHubProperties;
import com.casahub.receipt.ReceiptMode;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientResponseException;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Duration;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.*;
import java.util.concurrent.Semaphore;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicReference;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Model-agnostic local AI adapter speaking OpenAI-compatible /v1 API
 * (llama-server router mode on RTX 3060 12 GB, Ollama /v1, or any OpenAI-compatible server)
 * guarded by a fair FIFO Semaphore(1, true) so GPU VRAM never overflows.
 */
@Service
public class LocalAiService {

    private static final Logger log = LoggerFactory.getLogger(LocalAiService.class);
    private static final ZoneId MERIDA_ZONE = ZoneId.of(CasaHubApplication.APP_TIMEZONE);
    private static final Pattern THINK_BLOCK = Pattern.compile("<think>[\\s\\S]*?</think>", Pattern.CASE_INSENSITIVE);
    private static final Set<String> VALID_UNITS = Set.of("pzas", "kg", "g", "L", "ml", "paq");

    private final CasaHubProperties properties;
    private final AppSettingService settingService;
    private final ObjectMapper objectMapper;

    private final Semaphore gpuSemaphore = new Semaphore(1, true);
    private final AtomicInteger queueDepth = new AtomicInteger(0);
    private final AtomicReference<String> activeModel = new AtomicReference<>(null);
    private final AtomicReference<String> currentJob = new AtomicReference<>(null);

    public LocalAiService(
            CasaHubProperties properties,
            AppSettingService settingService,
            ObjectMapper objectMapper
    ) {
        this.properties = properties;
        this.settingService = settingService;
        this.objectMapper = objectMapper;
    }

    public AiDtos.AiQueueStatusResponse getQueueStatus() {
        int depth = queueDepth.get();
        boolean busy = depth > 0 || gpuSemaphore.availablePermits() == 0;
        return new AiDtos.AiQueueStatusResponse(
                busy,
                depth,
                activeModel.get(),
                currentJob.get()
        );
    }

    public AiDtos.AiConfigDto getConfig() {
        return new AiDtos.AiConfigDto(
                settingService.getString("ai_vision_model", "gemma-4-12b"),
                settingService.getString("ai_agent_model", "qwen3.5-9b"),
                settingService.getDouble("ai_vision_temperature", 0.1),
                settingService.getInt("ai_vision_timeout_sec", 120),
                normalizedBaseUrl()
        );
    }

    public AiDtos.AiConfigDto updateConfig(AiDtos.UpdateAiConfigRequest req, Long actorUserId) {
        Map<String, Object> updates = new LinkedHashMap<>();
        if (req.visionModel() != null && !req.visionModel().isBlank()) {
            updates.put("ai_vision_model", req.visionModel().trim());
        }
        if (req.agentModel() != null && !req.agentModel().isBlank()) {
            updates.put("ai_agent_model", req.agentModel().trim());
        }
        if (req.visionTemperature() != null) {
            updates.put("ai_vision_temperature", req.visionTemperature());
        }
        if (req.visionTimeoutSec() != null) {
            updates.put("ai_vision_timeout_sec", req.visionTimeoutSec());
        }
        if (!updates.isEmpty()) {
            settingService.updateSettings(updates, actorUserId);
        }
        return getConfig();
    }

    public AiDtos.AiModelsResponse listModels() {
        AiDtos.AiConfigDto config = getConfig();
        String baseUrl = normalizedBaseUrl();
        try {
            RestClient client = buildClient(8);
            String body = client.get()
                    .uri(baseUrl + "/models")
                    .retrieve()
                    .body(String.class);

            JsonNode root = objectMapper.readTree(body == null ? "{}" : body);
            List<AiDtos.AiModelInfo> models = new ArrayList<>();
            JsonNode data = root.path("data");
            if (data.isArray()) {
                for (JsonNode m : data) {
                    String id = m.path("id").asText("");
                    if (id.isBlank()) continue;
                    String ownedBy = m.path("owned_by").asText("local");
                    String status = m.path("status").path("value").asText(
                            m.path("status").isTextual() ? m.path("status").asText() : "available"
                    );
                    boolean loaded = "loaded".equalsIgnoreCase(status);
                    models.add(new AiDtos.AiModelInfo(id, ownedBy, status, loaded));
                }
            }
            return new AiDtos.AiModelsResponse(true, baseUrl, null, models, config);
        } catch (Exception e) {
            log.warn("No se pudo consultar modelos locales en {}: {}", baseUrl, e.getMessage());
            return new AiDtos.AiModelsResponse(
                    false,
                    baseUrl,
                    "No se pudo conectar con el motor IA local (" + baseUrl + ").",
                    List.of(),
                    config
            );
        }
    }

    public AiDtos.ExtractedReceipt extractReceipt(byte[] imageBytes, ReceiptMode mode, String modelOverride) {
        AiDtos.AiConfigDto config = getConfig();
        String model = (modelOverride != null && !modelOverride.isBlank())
                ? modelOverride.trim()
                : config.visionModel();

        String mime = detectMime(imageBytes);
        String dataUri = "data:" + mime + ";base64," + Base64.getEncoder().encodeToString(imageBytes);
        String systemPrompt = buildReceiptSystemPrompt(mode);
        String userPrompt = mode == ReceiptMode.DIRECT_EXPENSE
                ? "Extrae tienda, fecha (YYYY-MM-DD), categoría y total de este recibo/comprobante mexicano. Si hay conceptos visibles, inclúyelos en items. Responde SOLO con JSON válido."
                : "Extrae tienda, fecha (YYYY-MM-DD), categoría, total y TODOS los artículos comprados de este ticket mexicano (Chedraui, Walmart, Aurrera, Costco, OXXO, Dunosusa, farmacia, etc.). Responde SOLO con JSON válido.";

        queueDepth.incrementAndGet();
        try {
            gpuSemaphore.acquire();
            activeModel.set(model);
            currentJob.set("Escaneando recibo (" + model + ")");

            long startNs = System.nanoTime();
            CompletionResult first = invokeVisionCompletion(
                    model, systemPrompt, userPrompt, dataUri, config.visionTemperature(), config.visionTimeoutSec(), true
            );

            JsonNode parsed = tryParseJsonObject(first.content);
            CompletionResult finalResult = first;

            // Dual strategy fallback: if model wrapped non-JSON or failed schema, do 1 guided retry without response_format
            if (parsed == null) {
                log.info("Modelo {} devolvió respuesta no JSON estricta, ejecutando reintento guiado.", model);
                CompletionResult retry = invokeVisionCompletion(
                        model,
                        systemPrompt + "\nIMPORTANTE: Tu respuesta anterior no fue JSON válido. Devuelve EXCLUSIVAMENTE el objeto JSON sin texto adicional ni etiquetas markdown.",
                        userPrompt,
                        dataUri,
                        0.05,
                        config.visionTimeoutSec(),
                        false
                );
                finalResult = retry;
                parsed = tryParseJsonObject(retry.content);
            }

            long latencyMs = Math.max(1L, (System.nanoTime() - startNs) / 1_000_000L);
            double tokPerSec = finalResult.completionTokens > 0
                    ? Math.round((finalResult.completionTokens * 1000.0 / latencyMs) * 10.0) / 10.0
                    : 0.0;

            if (parsed == null) {
                throw new BusinessRuleException(
                        "AI_PARSE_ERROR",
                        "El modelo " + model + " no devolvió un JSON interpretable. Prueba otro modelo o captura una foto más nítida.",
                        HttpStatus.BAD_GATEWAY
                );
            }

            return mapExtractedReceipt(parsed, model, latencyMs, finalResult.promptTokens, finalResult.completionTokens, tokPerSec, finalResult.content);
        } catch (InterruptedException ie) {
            Thread.currentThread().interrupt();
            throw new BusinessRuleException("AI_INTERRUPTED", "Se interrumpió la espera en la cola de IA.", HttpStatus.SERVICE_UNAVAILABLE);
        } finally {
            activeModel.set(null);
            currentJob.set(null);
            if (gpuSemaphore.availablePermits() == 0) {
                gpuSemaphore.release();
            }
            queueDepth.decrementAndGet();
        }
    }

    private CompletionResult invokeVisionCompletion(
            String model,
            String systemPrompt,
            String userText,
            String imageDataUri,
            double temperature,
            int timeoutSec,
            boolean useJsonResponseFormat
    ) {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("model", model);
        body.put("temperature", temperature);
        body.put("max_tokens", 4096);
        if (useJsonResponseFormat) {
            body.put("response_format", Map.of("type", "json_object"));
        }

        List<Map<String, Object>> userContent = List.of(
                Map.of("type", "text", "text", userText),
                Map.of("type", "image_url", "image_url", Map.of("url", imageDataUri))
        );

        body.put("messages", List.of(
                Map.of("role", "system", "content", systemPrompt),
                Map.of("role", "user", "content", userContent)
        ));

        String url = normalizedBaseUrl() + "/chat/completions";
        RestClient client = buildClient(timeoutSec);

        try {
            String resp = client.post()
                    .uri(url)
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(body)
                    .retrieve()
                    .body(String.class);

            return parseCompletionResponse(resp);
        } catch (RestClientResponseException ex) {
            // If server rejected response_format with 400/422, retry transparently without response_format
            if (useJsonResponseFormat && ex.getStatusCode().is4xxClientError()) {
                log.info("Motor IA rechazó response_format ({}), reintentando en modo texto JSON.", ex.getStatusCode());
                return invokeVisionCompletion(model, systemPrompt, userText, imageDataUri, temperature, timeoutSec, false);
            }
            throw new BusinessRuleException(
                    "AI_ENGINE_ERROR",
                    "Error del motor IA local (HTTP " + ex.getStatusCode().value() + "): " + safeSnippet(ex.getResponseBodyAsString()),
                    HttpStatus.BAD_GATEWAY
            );
        } catch (Exception ex) {
            throw new BusinessRuleException(
                    "AI_UNAVAILABLE",
                    "No se pudo conectar con el servidor de IA local (" + normalizedBaseUrl() + "). Verifica que llama-server esté encendido.",
                    HttpStatus.SERVICE_UNAVAILABLE
            );
        }
    }

    private CompletionResult parseCompletionResponse(String rawBody) throws Exception {
        JsonNode root = objectMapper.readTree(rawBody == null ? "{}" : rawBody);
        JsonNode message = root.path("choices").path(0).path("message");
        String content = message.path("content").asText("");
        if (content.isBlank() && message.has("reasoning_content")) {
            content = message.path("reasoning_content").asText("");
        }
        int promptTokens = root.path("usage").path("prompt_tokens").asInt(0);
        int completionTokens = root.path("usage").path("completion_tokens").asInt(0);
        return new CompletionResult(content, promptTokens, completionTokens);
    }

    JsonNode tryParseJsonObject(String raw) {
        if (raw == null || raw.isBlank()) return null;
        String cleaned = THINK_BLOCK.matcher(raw).replaceAll("").trim();

        // Strip markdown ```json ... ``` fences if present
        if (cleaned.startsWith("```")) {
            int firstNewline = cleaned.indexOf('\n');
            if (firstNewline > 0) {
                cleaned = cleaned.substring(firstNewline + 1);
            }
            int lastFence = cleaned.lastIndexOf("```");
            if (lastFence >= 0) {
                cleaned = cleaned.substring(0, lastFence);
            }
            cleaned = cleaned.trim();
        }

        // Direct parse first
        try {
            JsonNode direct = objectMapper.readTree(cleaned);
            if (direct.isObject()) return direct;
        } catch (Exception ignored) {
            // Fall through to balanced-braces extraction
        }

        // Extract first balanced JSON object from prose
        int start = cleaned.indexOf('{');
        int end = cleaned.lastIndexOf('}');
        if (start >= 0 && end > start) {
            String candidate = cleaned.substring(start, end + 1);
            try {
                JsonNode node = objectMapper.readTree(candidate);
                if (node.isObject()) return node;
            } catch (Exception ignored) {
                // Unable to parse
            }
        }
        return null;
    }

    private AiDtos.ExtractedReceipt mapExtractedReceipt(
            JsonNode json,
            String model,
            long latencyMs,
            int promptTokens,
            int completionTokens,
            double tokPerSec,
            String rawText
    ) {
        String storeName = firstNonBlank(
                json.path("store_name").asText(null),
                json.path("storeName").asText(null),
                json.path("tienda").asText(null),
                "Tienda"
        );
        LocalDate purchaseDate = parseDate(
                firstNonBlank(
                        json.path("purchase_date").asText(null),
                        json.path("purchaseDate").asText(null),
                        json.path("fecha").asText(null),
                        null
                )
        );
        String category = firstNonBlank(
                json.path("category").asText(null),
                json.path("categoria").asText(null),
                "Despensa"
        );
        BigDecimal totalAmount = parseDecimal(json.path("total_amount"), parseDecimal(json.path("total"), BigDecimal.ZERO));

        List<AiDtos.ExtractedItem> items = new ArrayList<>();
        JsonNode itemsNode = json.has("items") ? json.path("items") : json.path("articulos");
        BigDecimal computedSum = BigDecimal.ZERO;

        if (itemsNode.isArray()) {
            for (JsonNode it : itemsNode) {
                String rawName = firstNonBlank(
                        it.path("raw_name").asText(null),
                        it.path("raw_ticket_name").asText(null),
                        it.path("name").asText(null),
                        it.path("nombre").asText(null),
                        null
                );
                if (rawName == null) continue;
                String cleanName = firstNonBlank(
                        it.path("clean_name").asText(null),
                        it.path("normalized_name").asText(null),
                        rawName
                );
                BigDecimal qty = parseDecimal(it.path("quantity"), BigDecimal.ONE);
                if (qty.compareTo(BigDecimal.ZERO) <= 0) qty = BigDecimal.ONE;

                BigDecimal subtotal = parseDecimal(it.path("subtotal"), BigDecimal.ZERO);
                BigDecimal unitPrice = parseDecimal(it.path("unit_price"), BigDecimal.ZERO);
                if (subtotal.compareTo(BigDecimal.ZERO) <= 0 && unitPrice.compareTo(BigDecimal.ZERO) > 0) {
                    subtotal = unitPrice.multiply(qty).setScale(2, RoundingMode.HALF_UP);
                } else if (unitPrice.compareTo(BigDecimal.ZERO) <= 0 && subtotal.compareTo(BigDecimal.ZERO) > 0) {
                    unitPrice = subtotal.divide(qty, 2, RoundingMode.HALF_UP);
                }

                String unit = it.path("unit").asText("pzas").trim();
                if (!VALID_UNITS.contains(unit)) {
                    unit = "pzas";
                }
                String itemCat = it.path("category").asText("DESPENSA").trim().toUpperCase(Locale.ROOT);
                computedSum = computedSum.add(subtotal);

                items.add(new AiDtos.ExtractedItem(
                        rawName.trim(),
                        cleanName.trim(),
                        qty.setScale(2, RoundingMode.HALF_UP),
                        unitPrice.setScale(2, RoundingMode.HALF_UP),
                        subtotal.setScale(2, RoundingMode.HALF_UP),
                        unit,
                        itemCat
                ));
            }
        }

        if (totalAmount.compareTo(BigDecimal.ZERO) <= 0 && computedSum.compareTo(BigDecimal.ZERO) > 0) {
            totalAmount = computedSum.setScale(2, RoundingMode.HALF_UP);
        }

        return new AiDtos.ExtractedReceipt(
                storeName,
                purchaseDate,
                category,
                totalAmount.setScale(2, RoundingMode.HALF_UP),
                items,
                model,
                latencyMs,
                promptTokens,
                completionTokens,
                tokPerSec,
                rawText,
                json
        );
    }

    private String buildReceiptSystemPrompt(ReceiptMode mode) {
        return """
                Eres un extractor experto de tickets y recibos mexicanos (Chedraui, Walmart, Bodega Aurrera, Costco, Sam's, OXXO, Dunosusa, farmacias, gasolineras, ferreterías y restaurantes en México).
                Devuelve EXCLUSIVAMENTE un objeto JSON válido con esta estructura exacta (sin markdown ni texto fuera del JSON):
                {
                  "store_name": "Nombre limpio de la tienda (ej. Chedraui, Walmart, OXXO)",
                  "purchase_date": "YYYY-MM-DD (si no se lee, usa la fecha de hoy)",
                  "category": "Despensa | Limpieza | Higiene | Casa | Servicios | Farmacia | Restaurantes | Transporte | Otros",
                  "total_amount": 0.00,
                  "items": [
                    {
                      "raw_name": "texto exacto abreviado del ticket (ej. LECH LALA ENT 1L)",
                      "clean_name": "nombre entendible en español (ej. Leche Lala Entera 1L)",
                      "quantity": 1,
                      "unit_price": 0.00,
                      "subtotal": 0.00,
                      "unit": "pzas | kg | g | L | ml | paq",
                      "category": "DESPENSA | LIMPIEZA | HIGIENE | CASA | OTROS"
                    }
                  ]
                }
                Reglas:
                - Todos los montos en pesos mexicanos (MXN) como números decimales positivos.
                - Ignora líneas de pago (EFECTIVO, TARJETA, CAMBIO, IVA, SUBTOTAL, AHORRO, PUNTOS).
                - Si un producto se vende por peso (ej. 0.850 KG), pon quantity=0.85 y unit="kg".
                - Modo actual: """ + mode.name();
    }

    private RestClient buildClient(int timeoutSeconds) {
        SimpleClientHttpRequestFactory factory = new SimpleClientHttpRequestFactory();
        factory.setConnectTimeout(Duration.ofSeconds(Math.min(10, timeoutSeconds)));
        factory.setReadTimeout(Duration.ofSeconds(Math.max(5, timeoutSeconds)));

        RestClient.Builder builder = RestClient.builder().requestFactory(factory);
        String apiKey = properties.ai() != null ? properties.ai().apiKey() : null;
        if (apiKey != null && !apiKey.isBlank()) {
            builder.defaultHeader(HttpHeaders.AUTHORIZATION, "Bearer " + apiKey);
        }
        return builder.build();
    }

    private String normalizedBaseUrl() {
        String raw = (properties.ai() != null && properties.ai().baseUrl() != null)
                ? properties.ai().baseUrl().trim()
                : "http://host.docker.internal:8080/v1";
        return raw.endsWith("/") ? raw.substring(0, raw.length() - 1) : raw;
    }

    private String detectMime(byte[] b) {
        if (b != null && b.length >= 12) {
            if ((b[0] & 0xFF) == 0x89 && b[1] == 0x50) return "image/png";
            if (b[0] == 'R' && b[1] == 'I' && b[8] == 'W' && b[9] == 'E') return "image/webp";
        }
        return "image/jpeg";
    }

    private LocalDate parseDate(String raw) {
        if (raw != null && !raw.isBlank()) {
            try {
                Matcher m = Pattern.compile("(\\d{4}-\\d{2}-\\d{2})").matcher(raw);
                if (m.find()) {
                    return LocalDate.parse(m.group(1));
                }
            } catch (Exception ignored) {
                // fallback to today
            }
        }
        return LocalDate.now(MERIDA_ZONE);
    }

    private BigDecimal parseDecimal(JsonNode node, BigDecimal fallback) {
        if (node == null || node.isMissingNode() || node.isNull()) return fallback;
        if (node.isNumber()) return node.decimalValue().abs();
        if (node.isTextual()) {
            String cleaned = node.asText().replaceAll("[^0-9.,-]", "").replace(",", "");
            if (!cleaned.isBlank()) {
                try {
                    return new BigDecimal(cleaned).abs();
                } catch (NumberFormatException ignored) {
                    return fallback;
                }
            }
        }
        return fallback;
    }

    private String firstNonBlank(String... values) {
        for (String v : values) {
            if (v != null && !v.isBlank() && !"null".equalsIgnoreCase(v.trim())) {
                return v.trim();
            }
        }
        return null;
    }

    private String safeSnippet(String s) {
        if (s == null) return "";
        String t = s.trim();
        return t.length() > 160 ? t.substring(0, 160) + "..." : t;
    }

    public record AgentToolCall(String id, String name, String argumentsJson) {}

    public record AgentTurnResult(
            String content,
            List<AgentToolCall> toolCalls,
            String modelUsed,
            long latencyMs
    ) {}

    public AgentTurnResult chatWithTools(
            List<Map<String, Object>> messages,
            List<Map<String, Object>> tools,
            String modelOverride
    ) {
        AiDtos.AiConfigDto config = getConfig();
        String model = (modelOverride != null && !modelOverride.isBlank())
                ? modelOverride.trim()
                : config.agentModel();

        queueDepth.incrementAndGet();
        try {
            gpuSemaphore.acquire();
            activeModel.set(model);
            currentJob.set("Agente IA (" + model + ")");

            long startNs = System.nanoTime();
            JsonNode root = invokeAgentCompletion(model, messages, tools, config.visionTimeoutSec(), true);
            long latencyMs = Math.max(1L, (System.nanoTime() - startNs) / 1_000_000L);

            JsonNode msg = root.path("choices").path(0).path("message");
            String rawContent = msg.path("content").asText("");
            String cleanContent = THINK_BLOCK.matcher(rawContent).replaceAll("").trim();

            List<AgentToolCall> calls = new ArrayList<>();
            JsonNode tcNode = msg.path("tool_calls");
            if (tcNode.isArray()) {
                int idx = 0;
                for (JsonNode tc : tcNode) {
                    String callId = tc.path("id").asText("call_" + (++idx));
                    JsonNode fn = tc.path("function");
                    String fnName = fn.path("name").asText("");
                    if (fnName.isBlank()) continue;
                    String argsJson = fn.path("arguments").isTextual()
                            ? fn.path("arguments").asText("{}")
                            : fn.path("arguments").toString();
                    calls.add(new AgentToolCall(callId, fnName, argsJson));
                }
            }

            return new AgentTurnResult(cleanContent, calls, model, latencyMs);
        } catch (InterruptedException ie) {
            Thread.currentThread().interrupt();
            throw new BusinessRuleException("AI_INTERRUPTED", "Se interrumpió la espera en la cola de IA.", HttpStatus.SERVICE_UNAVAILABLE);
        } finally {
            activeModel.set(null);
            currentJob.set(null);
            if (gpuSemaphore.availablePermits() == 0) {
                gpuSemaphore.release();
            }
            queueDepth.decrementAndGet();
        }
    }

    private JsonNode invokeAgentCompletion(
            String model,
            List<Map<String, Object>> messages,
            List<Map<String, Object>> tools,
            int timeoutSec,
            boolean includeTools
    ) {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("model", model);
        body.put("temperature", 0.2);
        body.put("max_tokens", 4096);
        body.put("messages", messages);
        if (includeTools && tools != null && !tools.isEmpty()) {
            body.put("tools", tools);
            body.put("tool_choice", "auto");
        }

        String url = normalizedBaseUrl() + "/chat/completions";
        RestClient client = buildClient(timeoutSec);

        try {
            String resp = client.post()
                    .uri(url)
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(body)
                    .retrieve()
                    .body(String.class);
            return objectMapper.readTree(resp == null ? "{}" : resp);
        } catch (RestClientResponseException ex) {
            if (includeTools && ex.getStatusCode().is4xxClientError()) {
                log.info("Motor IA rechazó tool calling ({}), reintentando sin herramientas.", ex.getStatusCode());
                return invokeAgentCompletion(model, messages, tools, timeoutSec, false);
            }
            throw new BusinessRuleException(
                    "AI_ENGINE_ERROR",
                    "Error del motor IA local (HTTP " + ex.getStatusCode().value() + "): " + safeSnippet(ex.getResponseBodyAsString()),
                    HttpStatus.BAD_GATEWAY
            );
        } catch (Exception ex) {
            throw new BusinessRuleException(
                    "AI_UNAVAILABLE",
                    "No se pudo conectar con el servidor de IA local (" + normalizedBaseUrl() + "). Verifica que llama-server esté encendido.",
                    HttpStatus.SERVICE_UNAVAILABLE
            );
        }
    }

    private record CompletionResult(String content, int promptTokens, int completionTokens) {}
}

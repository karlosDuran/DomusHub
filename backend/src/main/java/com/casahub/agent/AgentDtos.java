package com.casahub.agent;

import com.fasterxml.jackson.databind.JsonNode;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

import java.time.OffsetDateTime;
import java.util.List;

public final class AgentDtos {
    private AgentDtos() {}

    public record ChatRequest(
            Long conversationId,
            @NotBlank @Size(max = 2000) String message,
            String modelOverride
    ) {}

    public record PendingActionResponse(
            Long id,
            Long conversationId,
            AgentActionType actionType,
            AgentActionStatus status,
            String summary,
            JsonNode payload,
            String resultMessage,
            Long blockedTaskId,
            OffsetDateTime createdAt,
            OffsetDateTime resolvedAt
    ) {}

    public record MessageResponse(
            Long id,
            AgentMessageRole role,
            String content,
            String modelUsed,
            List<String> toolsUsed,
            Long latencyMs,
            OffsetDateTime createdAt
    ) {}

    public record ConversationSummary(
            Long id,
            String title,
            OffsetDateTime createdAt,
            OffsetDateTime updatedAt
    ) {}

    public record ConversationDetail(
            Long id,
            String title,
            String activeAgentModel,
            List<MessageResponse> messages,
            List<PendingActionResponse> actions
    ) {}

    public record ChatResponse(
            Long conversationId,
            String conversationTitle,
            MessageResponse assistantMessage,
            List<PendingActionResponse> createdActions
    ) {}
}

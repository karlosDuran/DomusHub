package com.casahub.agent;

import com.casahub.security.UserPrincipal;
import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/agent")
public class AgentController {

    private final AgentService agentService;

    public AgentController(AgentService agentService) {
        this.agentService = agentService;
    }

    @GetMapping("/conversations")
    public List<AgentDtos.ConversationSummary> listConversations(
            @AuthenticationPrincipal UserPrincipal principal
    ) {
        return agentService.listConversations(principal.getId());
    }

    @GetMapping("/conversations/{id}")
    public AgentDtos.ConversationDetail getConversation(
            @PathVariable Long id,
            @AuthenticationPrincipal UserPrincipal principal
    ) {
        return agentService.getConversation(id, principal.getId());
    }

    @DeleteMapping("/conversations/{id}")
    public ResponseEntity<Void> deleteConversation(
            @PathVariable Long id,
            @AuthenticationPrincipal UserPrincipal principal
    ) {
        agentService.deleteConversation(id, principal.getId());
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/chat")
    public AgentDtos.ChatResponse chat(
            @Valid @RequestBody AgentDtos.ChatRequest req,
            @AuthenticationPrincipal UserPrincipal principal
    ) {
        return agentService.chat(req, principal.getId());
    }

    @PostMapping("/actions/{id}/confirm")
    public AgentDtos.PendingActionResponse confirmAction(
            @PathVariable Long id,
            @AuthenticationPrincipal UserPrincipal principal
    ) {
        return agentService.confirmAction(id, principal.getId());
    }

    @PostMapping("/actions/{id}/cancel")
    public AgentDtos.PendingActionResponse cancelAction(
            @PathVariable Long id,
            @AuthenticationPrincipal UserPrincipal principal
    ) {
        return agentService.cancelAction(id, principal.getId());
    }
}

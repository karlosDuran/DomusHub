package com.casahub.agent;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface AgentPendingActionRepository extends JpaRepository<AgentPendingAction, Long> {
    List<AgentPendingAction> findByConversationIdOrderByCreatedAtAscIdAsc(Long conversationId);
}

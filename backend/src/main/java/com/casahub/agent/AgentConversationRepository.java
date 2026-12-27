package com.casahub.agent;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface AgentConversationRepository extends JpaRepository<AgentConversation, Long> {
    List<AgentConversation> findByUserIdOrderByUpdatedAtDesc(Long userId);
}

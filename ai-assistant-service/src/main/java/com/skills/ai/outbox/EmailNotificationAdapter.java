package com.skills.ai.outbox;

import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;

import java.util.Map;

/**
 * Email dispatch adapter (non-blocking audit log simulation for multi-channel parity).
 */
@Slf4j
@Component
public class EmailNotificationAdapter implements NotificationChannelAdapter {

    @Override
    public String getChannelName() {
        return "EMAIL";
    }

    @Override
    public void dispatch(OutboxEvent event, Map<String, Object> payload) {
        log.debug("No email provider is connected; no email sent for user={} event={} ref={}",
                event.userId(), event.eventType(), event.aggregateId());
    }
}

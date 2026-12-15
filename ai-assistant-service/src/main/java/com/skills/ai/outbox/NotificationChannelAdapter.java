package com.skills.ai.outbox;

import java.util.Map;

/**
 * Strategy interface for multi-channel notification dispatch (OCP + DIP compliant).
 */
public interface NotificationChannelAdapter {

    String getChannelName();

    void dispatch(OutboxEvent event, Map<String, Object> payload);
}

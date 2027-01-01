package com.skills.ai.outbox;

import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

import java.time.Instant;
import java.util.Map;

/**
 * In-App notification channel persisting user alerts to PostgreSQL and publishing via SSE.
 */
@Component
@RequiredArgsConstructor
public class InAppNotificationAdapter implements NotificationChannelAdapter {

    private final OutboxService outboxService;

    @Override
    public String getChannelName() {
        return "IN_APP";
    }

    @Override
    public void dispatch(OutboxEvent event, Map<String, Object> payload) {
        String title = switch (event.eventType()) {
            case "TICKET_ISSUED" -> "Digital Pass Issued (" + event.aggregateId() + ")";
            case "TICKET_CANCELLED" -> "Reservation Cancelled (" + event.aggregateId() + ")";
            case "SAGA_COMPENSATED" -> "Checkout Rollback Compensated";
            case "WALLET_DEBITED" -> "CineCash Wallet Charged";
            default -> "CineMind Event: " + event.eventType();
        };

        String detail = String.valueOf(payload.getOrDefault("summary",
                "Event " + event.eventType() + " processed for " + event.aggregateId()));

        NotificationMessage msg = new NotificationMessage(
                "NTF-" + event.eventId().substring(4),
                event.userId(),
                getChannelName(),
                title,
                detail,
                event.eventType(),
                event.aggregateId(),
                false,
                Instant.now()
        );
        outboxService.saveNotification(msg);
    }
}

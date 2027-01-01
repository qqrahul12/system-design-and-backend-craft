package com.booking.entity;

import jakarta.persistence.*;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;
import java.time.Instant;

@Entity
@Table(name = "show_seats", uniqueConstraints = {
    @UniqueConstraint(columnNames = {"show_id", "seat_number"})
})
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class ShowSeatEntity {

    @Id
    @Column(name = "id")
    private String id; // e.g. "SHOW101:A1"

    @Column(name = "show_id", nullable = false)
    private String showId;

    @Column(name = "seat_number", nullable = false)
    private String seatNumber; // e.g. "A1"

    @Column(name = "seat_category")
    private String seatCategory; // "VIP", "REGULAR"

    @Enumerated(EnumType.STRING)
    @Column(name = "status", nullable = false)
    private SeatStatus status;

    @Column(name = "price", nullable = false, precision = 19, scale = 2)
    private BigDecimal price;

    /** Owner of the hold, and later of the booking. */
    @Column(name = "reserved_by")
    private String reservedBy;

    @Column(name = "hold_expires_at")
    private Instant holdExpiresAt;

    /** Identifies the checkout; also the idempotency key of its charge. */
    @Column(name = "booking_id")
    private String bookingId;

    @Column(name = "payment_started_at")
    private Instant paymentStartedAt;

    /** Where to send the confirmation once the payment is settled. */
    @Column(name = "contact_email")
    private String contactEmail;

    @Version
    @Column(name = "version")
    private Long version; // Optimistic Locking Version

    /** Available, or held by someone whose hold has run out. */
    public boolean isReservableAt(Instant now) {
        return status == SeatStatus.AVAILABLE || (status == SeatStatus.RESERVED && !holdExpiresAt.isAfter(now));
    }

    public void hold(String userId, Instant expiresAt) {
        status = SeatStatus.RESERVED;
        reservedBy = userId;
        holdExpiresAt = expiresAt;
    }

    public void release() {
        status = SeatStatus.AVAILABLE;
        reservedBy = null;
        holdExpiresAt = null;
        bookingId = null;
        paymentStartedAt = null;
        contactEmail = null;
    }
}

package com.booking.repository;

import com.booking.entity.SeatStatus;
import com.booking.entity.ShowSeatEntity;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.time.Instant;
import java.util.List;
import java.util.Optional;

@Repository
public interface ShowSeatRepository extends JpaRepository<ShowSeatEntity, String> {

    List<ShowSeatEntity> findByShowId(String showId);

    Optional<ShowSeatEntity> findByShowIdAndSeatNumber(String showId, String seatNumber);

    List<ShowSeatEntity> findByStatusAndPaymentStartedAtBefore(SeatStatus status, Instant startedBefore);

    /**
     * Pessimistic Write Lock for a specific show seat (SELECT ... FOR UPDATE)
     */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT s FROM ShowSeatEntity s WHERE s.showId = :showId AND s.seatNumber = :seatNumber")
    Optional<ShowSeatEntity> findByShowIdAndSeatNumberPessimistic(@Param("showId") String showId, @Param("seatNumber") String seatNumber);

    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("""
            UPDATE ShowSeatEntity s
            SET s.status = com.booking.entity.SeatStatus.AVAILABLE, s.reservedBy = NULL, s.holdExpiresAt = NULL,
                s.version = s.version + 1
            WHERE s.status = com.booking.entity.SeatStatus.RESERVED AND s.holdExpiresAt <= :now""")
    int releaseExpiredHolds(@Param("now") Instant now);
}

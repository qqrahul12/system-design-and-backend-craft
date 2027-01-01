package com.skills.ai.ticket;

import java.time.LocalDate;

/** One showing of one film. Values are canonical: produced by {@link ScreeningService}, never straight from a client. */
public record Screening(String movieTitle, LocalDate showDate, String showTime, String format, String cinemaId,
                        String auditoriumId, String auditorium) {}

package com.skills.ai.agent;

import com.skills.ai.movie.Movie;
import com.skills.ai.patterns.adapter.PaymentMethod;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.stream.Stream;

/**
 * What a sentence such as "Book 2 IMAX seats for Dune tomorrow at 7:30 PM with my wallet" asks for.
 * Plain rules, not a model: money moves on this, so the same words must always mean the same thing.
 * The format is a word to look for in an auditorium's format, or null when none was named.
 */
record BookingIntent(boolean buy, Movie movie, int seatCount, List<String> seats, LocalDate date, String time, String format,
                     String promoCode, PaymentMethod method, BigDecimal budget, boolean food) {

    private static final Pattern BUY = Pattern.compile("\\b(book|buy|purchase|reserve|get me)\\b");
    private static final Pattern DONT = Pattern.compile("\\b(don't|do not|dont|without) (book|buy|purchas|reserv|pay)");
    private static final Pattern COUNT = Pattern.compile(
            "\\b(\\d{1,2}|one|two|three|four|five|six)\\b(?:\\s+[\\w-]+){0,3}?\\s+(?:seats?|tickets?|people|friends)\\b");
    private static final Pattern SEAT = Pattern.compile("\\b([A-Z]{1,2}\\d{1,2})\\b");
    private static final Pattern TIME = Pattern.compile("\\b(\\d{1,2}):(\\d{2})\\s*([ap])\\.?m\\b");
    private static final Pattern DATE = Pattern.compile("\\b(\\d{4}-\\d{2}-\\d{2})\\b");
    private static final Pattern PROMO = Pattern.compile("\\b(?:promo(?:\\s*code)?|code|voucher|coupon)\\s+([A-Za-z]+[A-Za-z0-9]*\\d)\\b"
            + "|\\b([A-Z]{4,}\\d{1,3})\\b", Pattern.CASE_INSENSITIVE);
    private static final Pattern BUDGET = Pattern.compile("\\b(?:under|below|max(?:imum)?|at most|up to|budget(?: of)?)\\s*\\$\\s*(\\d+(?:\\.\\d{1,2})?)");
    private static final List<String> WORDS = List.of("zero", "one", "two", "three", "four", "five", "six");

    private static final Pattern QUESTION = Pattern.compile("^\\s*(how|what|when|where|which|who|why|is|are|do|does|did|can i|could i|should i|may i)\\b|\\?\\s*$");
    private static final Pattern POLITE_ORDER = Pattern.compile("\\b(can|could|would|will) you (please )?(book|buy|purchase|reserve|get me)\\b");

    static BookingIntent parse(String request, List<Movie> catalog, LocalDate today, Set<String> existingSeats) {
        Movie movie = findMovie(request.toLowerCase(Locale.ROOT), catalog);
        // A title may contain "book", a seat number or something like a promo code.
        String objective = movie == null ? request
                : Pattern.compile(Pattern.quote(movie.getTitle()), Pattern.CASE_INSENSITIVE | Pattern.UNICODE_CASE).matcher(request).replaceAll("the film");
        String lower = objective.toLowerCase(Locale.ROOT);
        boolean buy = BUY.matcher(lower).find() && !DONT.matcher(lower).find()
                && (!QUESTION.matcher(lower).find() || POLITE_ORDER.matcher(lower).find());

        List<String> seats = new ArrayList<>();
        Matcher seat = SEAT.matcher(objective.toUpperCase(Locale.ROOT));
        while (seat.find()) {
            String id = seat.group(1);
            if (existingSeats.contains(id) && !seats.contains(id)) seats.add(id);
        }

        Matcher count = COUNT.matcher(lower);
        int seatCount = !seats.isEmpty() ? seats.size() : !count.find() ? 1
                : Character.isDigit(count.group(1).charAt(0)) ? Integer.parseInt(count.group(1)) : WORDS.indexOf(count.group(1));

        Matcher date = DATE.matcher(lower);
        LocalDate day = date.find() ? LocalDate.parse(date.group(1)) : lower.contains("tomorrow") ? today.plusDays(1)
                : lower.contains("tonight") || lower.contains("today") ? today : null;
        Matcher time = TIME.matcher(lower);
        Matcher promo = PROMO.matcher(objective);
        Matcher budget = BUDGET.matcher(lower);

        return new BookingIntent(buy, movie, seatCount, seats, day,
                time.find() ? Integer.parseInt(time.group(1)) + ":" + time.group(2) + " " + time.group(3).toUpperCase(Locale.ROOT) + "M" : null,
                Stream.of("IMAX", "DOLBY", "SCREENX").filter(f -> lower.contains(f.toLowerCase(Locale.ROOT))).findFirst().orElse(null),
                promo.find() ? (promo.group(1) != null ? promo.group(1) : promo.group(2)).toUpperCase(Locale.ROOT) : null,
                lower.contains("wallet") || lower.contains("cinecash") ? PaymentMethod.WALLET : PaymentMethod.CARD,
                budget.find() ? new BigDecimal(budget.group(1)) : null,
                Pattern.compile("\\b(order|add|with|and)\\b[^.]*\\b(popcorn|snacks?|food|drinks?)\\b").matcher(lower).find()
                        && !lower.contains("rule") && !lower.contains("polic"));
    }

    /** The film whose title is in the text, or the only one that shares a distinctive title word. Null when unclear. */
    private static Movie findMovie(String lower, List<Movie> catalog) {
        List<Movie> byTitle = catalog.stream().filter(m -> lower.contains(m.getTitle().toLowerCase(Locale.ROOT)))
                .sorted((a, b) -> b.getTitle().length() - a.getTitle().length()).toList();
        if (!byTitle.isEmpty()) return byTitle.get(0);
        List<String> words = Arrays.asList(lower.split("[^\\p{L}\\p{N}]+"));
        List<Movie> byWord = catalog.stream().filter(m -> Arrays.stream(m.getTitle().toLowerCase(Locale.ROOT).split("[^\\p{L}\\p{N}]+"))
                .filter(w -> w.length() >= 4 && !List.of("part", "film", "movie", "with", "from", "book", "night", "seats", "test").contains(w))
                .anyMatch(words::contains)).toList();
        return byWord.size() == 1 ? byWord.get(0) : null;
    }
}

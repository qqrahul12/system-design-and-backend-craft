package com.skills.ai.mcp;

import com.skills.ai.admin.CinemaInsightsService;
import com.skills.ai.auth.AuthService.UserProfile;
import com.skills.ai.concessions.ConcessionCombo;
import com.skills.ai.concessions.ConcessionItem;
import com.skills.ai.concessions.ConcessionsService;
import com.skills.ai.mcp.McpToolDefinition.CallResult;
import com.skills.ai.movie.Movie;
import com.skills.ai.movie.MovieCatalogService;
import com.skills.ai.patterns.adapter.PaymentMethod;
import com.skills.ai.rag.RagService;
import com.skills.ai.split.SplitExpense;
import com.skills.ai.split.SplitMoneyService;
import com.skills.ai.ticket.DigitalTicket;
import com.skills.ai.ticket.Screening;
import com.skills.ai.ticket.ScreeningService;
import com.skills.ai.ticket.SeatPlan;
import com.skills.ai.ticket.TicketService;
import com.skills.ai.wallet.WalletService;
import com.skills.ai.web.ApiException;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.format.DateTimeParseException;
import java.util.Arrays;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.stream.Collectors;

/**
 * Tools that assistants can call. Every tool acts as the signed-in caller and goes through the same
 * services as the website, so prices, seats, payments and permissions follow the same rules.
 */
@Slf4j
@Service
public class McpToolRegistry {

    private interface Handler {
        String run(UserProfile caller, Map<String, Object> args);
    }

    private record Tool(McpToolDefinition definition, String permission, Handler handler) {}

    private static final Map<String, Object> SHOWING = Map.of(
            "movieTitle", text("Title of the film"),
            "showDate", text("Date, YYYY-MM-DD"),
            "showTime", text("Showtime, e.g. 7:30 PM"),
            "format", text("Format, e.g. IMAX 70mm"),
            "cinemaId", text("Cinema id, e.g. flagship-lincoln"));
    private static final List<String> SHOWING_REQUIRED = List.of("movieTitle", "showDate", "showTime", "format", "cinemaId");

    private final Map<String, Tool> tools = new LinkedHashMap<>();
    private final MovieCatalogService movies;
    private final ScreeningService screenings;
    private final TicketService tickets;
    private final SeatPlan seatPlan;
    private final ConcessionsService concessions;
    private final WalletService wallets;
    private final SplitMoneyService splits;
    private final RagService rag;
    private final CinemaInsightsService insights;

    public McpToolRegistry(MovieCatalogService movies, ScreeningService screenings, TicketService tickets, SeatPlan seatPlan,
                           ConcessionsService concessions, WalletService wallets, SplitMoneyService splits, RagService rag,
                           CinemaInsightsService insights) {
        this.movies = movies;
        this.screenings = screenings;
        this.tickets = tickets;
        this.seatPlan = seatPlan;
        this.concessions = concessions;
        this.wallets = wallets;
        this.splits = splits;
        this.rag = rag;
        this.insights = insights;
        registerCatalogTools();
        registerBookingTools();
        registerOtherTools();
    }

    public List<McpToolDefinition> listTools() {
        return tools.values().stream().map(Tool::definition).toList();
    }

    public CallResult executeTool(UserProfile caller, String name, Map<String, Object> args) {
        Tool tool = tools.get(name);
        if (tool == null) return CallResult.error("Unknown tool.");
        if (tool.permission() != null && !caller.permissions().contains(tool.permission())) {
            return CallResult.error("You do not have permission to use this tool.");
        }
        try {
            return CallResult.text(tool.handler().run(caller, args == null ? Map.of() : args));
        } catch (ApiException e) {
            return CallResult.error(e.getReason());
        } catch (ClassCastException | IllegalArgumentException e) {
            return CallResult.error("The tool arguments are not valid.");
        } catch (Exception e) {
            log.error("Tool {} failed", name, e);
            return CallResult.error("The tool failed. Please try again.");
        }
    }

    // ------------------------------------------------------------------ catalog

    private void registerCatalogTools() {
        register("search_movies", "Searches and sorts the films in the catalog.", null,
                Map.of("query", text("Words in the title or synopsis"), "genre", text("Genre"),
                        "sortBy", text("rating (default), year or title"), "minRating", number("Minimum rating, 0 to 5")),
                List.of(), (caller, args) -> {
                    double min = args.get("minRating") instanceof Number n ? n.doubleValue() : 0;
                    Comparator<Movie> order = switch (string(args, "sortBy", "rating")) {
                        case "year" -> Comparator.comparing(Movie::getYear, Comparator.nullsFirst(Comparator.naturalOrder())).reversed();
                        case "title" -> Comparator.comparing(Movie::getTitle, String.CASE_INSENSITIVE_ORDER);
                        default -> Comparator.comparing(Movie::getRating, Comparator.nullsFirst(Comparator.naturalOrder())).reversed();
                    };
                    List<Movie> found = movies.getAllMovies(string(args, "genre", null), null, string(args, "query", null)).stream()
                            .filter(m -> min == 0 || (m.getRating() != null && m.getRating() >= min)).sorted(order).toList();
                    if (found.isEmpty()) return "No films match.";
                    return found.size() + " film(s):\n" + found.stream().limit(5).map(m -> "- " + m.getTitle() + " (" + m.getGenre()
                            + ", " + m.getYear() + ", rated " + m.getRating() + "/5), showtimes: " + m.getShowtimes())
                            .collect(Collectors.joining("\n"));
                });

        register("get_movie_reviews", "Returns the critic scores stored in the catalog for a film.", null,
                Map.of("movieTitle", text("Title of the film")), List.of("movieTitle"), (caller, args) -> {
                    Movie m = movies.getAllMovies(null, null, required(args, "movieTitle")).stream().findFirst()
                            .orElseThrow(() -> ApiException.notFound("This film is not in the catalog."));
                    StringBuilder sb = new StringBuilder("Reviews of ").append(m.getTitle()).append(':');
                    int before = sb.length();
                    line(sb, "Rotten Tomatoes", m.getRottenTomatoes(), "%");
                    line(sb, "Metacritic", m.getMetacritic(), "/100");
                    line(sb, "IMDb", m.getImdbRating(), "/10");
                    line(sb, "Consensus", m.getCriticConsensus(), "");
                    line(sb, "Critic quote", m.getTopCriticQuote(), "");
                    return sb.length() == before ? "The catalog has no reviews of " + m.getTitle() + "." : sb.toString();
                });

        register("ingest_current_year_movies", "Lists the catalog's films released in a year (catalog staff only).", "CATALOG_MUTATE",
                Map.of("year", number("Release year")), List.of(), (caller, args) -> {
                    int year = args.get("year") instanceof Number n ? n.intValue() : LocalDate.now().getYear();
                    List<Movie> found = movies.ingestCurrentYearMovies(year);
                    return found.size() + " film(s) from " + year + ": " + found.stream().map(Movie::getTitle).collect(Collectors.joining(", "));
                });

        register("rag_knowledge_search", "Answers a question from CineMind's indexed documents.", null,
                Map.of("question", text("The question")), List.of("question"), (caller, args) -> {
                    RagService.RagResponse r = rag.query(required(args, "question"), 2);
                    return r.answer() + " (" + r.citations().size() + " source(s))";
                });
    }

    // ------------------------------------------------------------------ booking

    private void registerBookingTools() {
        register("check_seats", "Lists the free seats of a showing.", null, SHOWING, SHOWING_REQUIRED, (caller, args) -> {
            Screening screening = screening(args);
            List<String> free = freeSeats(screening);
            return free.size() + " of " + seatPlan.seats(screening.auditoriumId()).size() + " seats are free: " + String.join(", ", free);
        });

        register("apply_promocode", "Prices seats with a promo code, without buying.", null, withSeats("code", text("Promo code")),
                plus(SHOWING_REQUIRED, "seats", "code"), (caller, args) -> {
                    TicketService.Quote q = tickets.quote(caller, screening(args), seats(args), required(args, "code"));
                    if (!q.rejectedReasons().isEmpty()) {
                        throw ApiException.conflict("The code does not apply: " + String.join("; ", q.rejectedReasons()));
                    }
                    return "Subtotal $" + q.subtotal() + ", discount $" + q.discount() + ", total $" + q.total() + ".";
                });

        register("reserve_seats", "Holds seats for the caller for ten minutes.", "BOOK_SEATS", withSeats("seats", text("Seats, e.g. B3,B4")),
                plus(SHOWING_REQUIRED, "seats"), (caller, args) -> {
                    TicketService.SeatLock lock = tickets.hold(caller, screening(args), seats(args), null);
                    return "Seats " + String.join(", ", lock.seats()) + " are held until " + lock.expiresAt() + ".";
                });

        register("process_payment", "Buys tickets for the caller: charges the server's price and issues the ticket.", "BOOK_SEATS",
                withSeats("paymentMethod", text("WALLET or CARD")), plus(SHOWING_REQUIRED, "seats", "paymentMethod"), (caller, args) -> {
                    DigitalTicket t = tickets.purchase(caller, screening(args), seats(args), string(args, "promoCode", null),
                            PaymentMethod.valueOf(required(args, "paymentMethod")));
                    return "Ticket " + t.ticketId() + " issued: " + t.movieTitle() + ", " + t.showDate() + " " + t.showTime() + ", seats "
                            + String.join(", ", t.seats()) + ". Paid $" + t.totalPaid() + " by " + t.paymentMethod() + ".";
                });

        register("audit_compliance", "Checks one of the caller's tickets against what is recorded.", null,
                Map.of("ticketId", text("Ticket id")), List.of("ticketId"), (caller, args) -> {
                    DigitalTicket t = tickets.get(caller, required(args, "ticketId"));
                    Movie m = movies.getAllMovies(null, null, t.movieTitle()).stream().findFirst().orElse(null);
                    return "Ticket " + t.ticketId() + " is " + t.status() + " for " + t.seats().size() + " seat(s), $" + t.totalPaid()
                            + " paid by " + t.paymentMethod() + "." + (m == null || m.getAgeRating() == null ? "" : " The film is rated " + m.getAgeRating() + ".");
                });
    }

    private void registerOtherTools() {
        register("get_concessions_menu", "Lists food and drinks with prices.", null, Map.of(), List.of(), (caller, args) ->
                concessions.getMenu().stream().filter(ConcessionItem::isInStock).map(i -> "- " + i.name() + ": $" + i.price())
                        .collect(Collectors.joining("\n", "Menu:\n", "")));

        register("recommend_concessions", "Suggests food and drinks for a genre and group size.", null,
                Map.of("genre", text("Film genre"), "partySize", number("Number of people")), List.of(), (caller, args) -> {
                    int party = args.get("partySize") instanceof Number n ? n.intValue() : 2;
                    List<ConcessionCombo> combos = concessions.recommendCombos(string(args, "genre", null), party);
                    return combos.isEmpty() ? "Nothing is in stock." : combos.get(0).name() + ": " + combos.get(0).aiRationale()
                            + " $" + combos.get(0).comboPrice();
                });

        register("check_wallet_balance", "Shows the caller's CineCash balance.", null, Map.of(), List.of(),
                (caller, args) -> "Your CineCash balance is $" + wallets.summary(caller.userId()).balance() + ".");

        register("split_movie_bill", "Splits a bill the caller paid with other people.", null,
                Map.of("billName", text("Name of the bill"), "totalAmount", number("Total in dollars"),
                        "memberUserIds", Map.of("type", "array", "items", Map.of("type", "string"), "description", "Who shares it")),
                List.of("billName", "totalAmount", "memberUserIds"), (caller, args) -> {
                    List<String> members = ((List<?>) args.getOrDefault("memberUserIds", List.of())).stream().map(Objects::toString).toList();
                    SplitExpense e = splits.splitBill(caller, required(args, "billName"), new BigDecimal(required(args, "totalAmount")),
                            members, "MCP_SPLIT", null);
                    return "Bill " + e.id() + " for $" + e.totalAmount() + " is split between " + e.shares().size() + " people.";
                });

        register("get_public_cinema_insights", "Shows CineMind's own sales figures (managers only).", "VIEW_BOX_OFFICE",
                Map.of(), List.of(), (caller, args) -> insights.formatInsightsAsText(insights.calculateMarketInsights()));
    }

    // ------------------------------------------------------------------ helpers

    public List<String> freeSeats(Screening screening) {
        Map<String, Object> map = tickets.seatMap(screening);
        List<?> sold = (List<?>) map.get("occupiedSeats");
        List<?> held = (List<?>) map.get("lockedSeats");
        return seatPlan.seats(screening.auditoriumId()).stream().map(SeatPlan.Seat::id)
                .filter(s -> !sold.contains(s) && !held.contains(s)).toList();
    }

    private Screening screening(Map<String, Object> args) {
        LocalDate date;
        try {
            date = LocalDate.parse(required(args, "showDate"));
        } catch (DateTimeParseException e) {
            throw ApiException.badRequest("showDate looks like 2027-01-31.");
        }
        return screenings.resolve(required(args, "movieTitle"), date, required(args, "showTime"), required(args, "format"),
                required(args, "cinemaId"));
    }

    private static List<String> seats(Map<String, Object> args) {
        return Arrays.stream(required(args, "seats").split(",")).map(String::trim).toList();
    }

    private void register(String name, String description, String permission, Map<String, Object> properties, List<String> required,
                          Handler handler) {
        tools.put(name, new Tool(McpToolDefinition.builder().name(name).description(description).inputSchema(
                Map.of("type", "object", "properties", properties, "required", required)).build(), permission, handler));
    }

    private static Map<String, Object> withSeats(String extra, Object schema) {
        Map<String, Object> all = new LinkedHashMap<>(SHOWING);
        all.put("seats", text("Seats, e.g. B3,B4"));
        all.put(extra, schema);
        return all;
    }

    private static List<String> plus(List<String> base, String... more) {
        return java.util.stream.Stream.concat(base.stream(), Arrays.stream(more)).toList();
    }

    private static Map<String, Object> text(String description) {
        return Map.of("type", "string", "description", description);
    }

    private static Map<String, Object> number(String description) {
        return Map.of("type", "number", "description", description);
    }

    private static String required(Map<String, Object> args, String name) {
        String value = string(args, name, null);
        if (value == null) throw ApiException.badRequest(name + " is required.");
        return value;
    }

    private static String string(Map<String, Object> args, String name, String fallback) {
        Object value = args.get(name);
        return value == null || value.toString().isBlank() ? fallback : value.toString().trim();
    }

    private static void line(StringBuilder sb, String label, Object value, String unit) {
        boolean missing = value == null || (value instanceof Number n && n.doubleValue() == 0) || value.toString().isBlank();
        if (!missing) sb.append("\n- ").append(label).append(": ").append(value).append(unit);
    }
}

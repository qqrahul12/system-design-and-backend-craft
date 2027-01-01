package com.skills.ai.service;

import com.skills.ai.concessions.ConcessionItem;
import com.skills.ai.concessions.ConcessionsService;
import com.skills.ai.llmops.LlmOpsCacheManager;
import com.skills.ai.llmops.PromptGuardService;
import com.skills.ai.model.ChatRequest;
import com.skills.ai.model.ChatResponse;
import com.skills.ai.movie.Movie;
import com.skills.ai.movie.MovieCatalogService;
import com.skills.ai.ticket.SeatPlan;
import lombok.extern.slf4j.Slf4j;
import org.springframework.ai.chat.client.ChatClient;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.stereotype.Service;
import reactor.core.publisher.Flux;

import java.time.Instant;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicBoolean;

/** The cinema concierge: answers from the live schedule, with a second provider when the first one fails. */
@Slf4j
@Service
public class ChatService {

    private static final String UNAVAILABLE =
            "The AI concierge is unavailable right now. Please try again in a few minutes; booking and tickets still work.";
    private static final String BLOCKED = "This message was blocked by our safety filter. Please rephrase it.";

    private record Provider(String key, String model, ChatClient client) {}

    private final Provider gemini;
    private final Provider groq;
    private final PromptGuardService guard;
    private final MovieCatalogService movies;
    private final ConcessionsService concessions;
    private final SeatPlan seatPlan;
    private final LlmOpsCacheManager cache;

    public ChatService(@Qualifier("geminiChatClient") ChatClient geminiClient, @Qualifier("groqChatClient") ChatClient groqClient,
                       PromptGuardService guard, MovieCatalogService movies, ConcessionsService concessions, SeatPlan seatPlan,
                       LlmOpsCacheManager cache) {
        this.gemini = new Provider("gemini", "gemini-3.8-flash", geminiClient);
        this.groq = new Provider("groq", "qwen/qwen3.8-27b (Groq LPU)", groqClient);
        this.guard = guard;
        this.movies = movies;
        this.concessions = concessions;
        this.seatPlan = seatPlan;
        this.cache = cache;
    }

    public ChatResponse chat(ChatRequest request, String providerName) {
        long start = System.currentTimeMillis();
        String conversationId = request.conversationId() != null ? request.conversationId() : UUID.randomUUID().toString();
        PromptGuardService.GuardResult checked = guard.inspect(request.message());
        if (!checked.isSafe()) return reply(BLOCKED, "prompt-guard", conversationId, start, false);

        List<Provider> providers = inOrder(providerName);
        String systemPrompt = systemPrompt();
        String key = cache.key(providers.get(0).key(), systemPrompt, checked.prompt());
        var cached = cache.get(key);
        if (cached.isPresent()) return reply(cached.get().response(), cached.get().model() + " (Cached)", conversationId, start, true);

        for (Provider provider : providers) {
            try {
                String content = provider.client().prompt().system(systemPrompt).user(checked.prompt()).call().content();
                if (content == null || content.isBlank()) throw new IllegalStateException("empty answer");
                cache.put(key, content, provider.model(), System.currentTimeMillis() - start);
                return reply(content, provider.model(), conversationId, start, false);
            } catch (Exception e) {
                log.warn("Chat provider {} failed: {}", provider.key(), e.getMessage());
            }
        }
        return reply(UNAVAILABLE, "none", conversationId, start, false);
    }

    public Flux<String> streamChat(String message, String providerName) {
        PromptGuardService.GuardResult checked = guard.inspect(message);
        if (!checked.isSafe()) return Flux.just(BLOCKED);
        List<Provider> providers = inOrder(providerName);
        String systemPrompt = systemPrompt();
        AtomicBoolean started = new AtomicBoolean();
        return stream(providers.get(0), systemPrompt, checked.prompt()).doOnNext(t -> started.set(true))
                // Switching provider halfway would repeat the beginning of the answer.
                .onErrorResume(e -> started.get() ? Flux.just("\n\n(The answer was cut off. Please ask again.)")
                        : stream(providers.get(1), systemPrompt, checked.prompt()).onErrorResume(e2 -> Flux.just(UNAVAILABLE)));
    }

    private Flux<String> stream(Provider provider, String systemPrompt, String message) {
        return Flux.defer(() -> provider.client().prompt().system(systemPrompt).user(message).stream().content())
                .doOnError(e -> log.warn("Chat stream from {} failed: {}", provider.key(), e.getMessage()));
    }

    private List<Provider> inOrder(String preferred) {
        return "groq".equalsIgnoreCase(preferred) ? List.of(groq, gemini) : List.of(gemini, groq);
    }

    private static ChatResponse reply(String content, String model, String conversationId, long start, boolean cached) {
        return new ChatResponse(content, model, conversationId, System.currentTimeMillis() - start, cached, Instant.now());
    }

    private String systemPrompt() {
        StringBuilder sb = new StringBuilder("You are CineMind AI, the concierge of CineMind Cinemas.\n\nFILMS:\n");
        for (Movie m : movies.getAllMovies(null, null, null)) {
            sb.append("- **").append(m.getTitle()).append("** | ").append(m.getGenre()).append(" | ").append(m.getDuration())
                    .append(" | ").append(m.getAgeRating()).append(" | ").append(m.getStatus())
                    .append(" | showtimes: ").append(m.getShowtimes()).append("\n  ").append(m.getSynopsis()).append('\n');
        }
        sb.append("\nSCREENS:\n");
        movies.getAuditoriums().forEach(a -> sb.append("- ").append(a.name()).append(" (").append(a.format()).append(")\n"));
        sb.append("\nSEAT PRICES before the premium-format surcharge:\n");
        seatPlan.tiers().forEach(t -> sb.append("- ").append(t.name()).append(": $").append(t.basePrice()).append('\n'));
        sb.append("\nFOOD AND DRINKS:\n");
        concessions.getMenu().stream().filter(ConcessionItem::isInStock)
                .forEach(i -> sb.append("- ").append(i.name()).append(": $").append(i.price()).append('\n'));
        return sb.append("""

                INSTRUCTIONS:
                1. Use only the facts above. If something is not listed, say that you do not know.
                2. Use bold film titles, short lists and short paragraphs.
                3. You cannot book anything yourself. Send guests to '[Reserve Seats](/booking)'.
                """).toString();
    }
}

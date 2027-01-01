package com.skills.ai.movie;

import com.skills.ai.auth.AuthService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * REST Controller exposing live movie catalog management.
 */
@Slf4j
@RestController
@RequestMapping("/api/v1/movies")
@RequiredArgsConstructor
public class MovieController {

    private final MovieCatalogService movieCatalogService;
    private final AuthService auth;

    @GetMapping
    public ResponseEntity<List<Movie>> getAllMovies(
            @RequestParam(required = false) String genre,
            @RequestParam(required = false) String status,
            @RequestParam(required = false) String search
    ) {
        return ResponseEntity.ok(movieCatalogService.getAllMovies(genre, status, search));
    }

    @GetMapping("/{id}")
    public ResponseEntity<Movie> getMovieById(@PathVariable Long id) {
        return movieCatalogService.getMovieById(id)
                .map(ResponseEntity::ok)
                .orElse(ResponseEntity.notFound().build());
    }

    /** Scores and quotes that are missing from the catalog are null: they are never made up. */
    @GetMapping("/{id}/reviews")
    public ResponseEntity<Map<String, Object>> getMovieReviews(@PathVariable Long id) {
        return movieCatalogService.getMovieById(id).map(m -> {
            Map<String, Object> reviews = new LinkedHashMap<>();
            reviews.put("movieId", m.getId());
            reviews.put("title", m.getTitle());
            reviews.put("rottenTomatoes", known(m.getRottenTomatoes()));
            reviews.put("metacritic", known(m.getMetacritic()));
            reviews.put("imdbRating", known(m.getImdbRating()));
            reviews.put("criticConsensus", known(m.getCriticConsensus()));
            reviews.put("topCriticQuote", known(m.getTopCriticQuote()));
            reviews.put("reviewsCount", known(m.getReviewsCount()));
            return ResponseEntity.ok(reviews);
        }).orElse(ResponseEntity.notFound().build());
    }

    private static Object known(Object value) {
        boolean missing = value == null || (value instanceof Number n && n.doubleValue() == 0) || (value instanceof String t && t.isBlank());
        return missing ? null : value;
    }

    @PostMapping
    public ResponseEntity<Movie> createMovie(@RequestBody Movie movie) {
        auth.requirePermission("CATALOG_MUTATE");
        Movie created = movieCatalogService.createMovie(movie);
        return ResponseEntity.status(HttpStatus.CREATED).body(created);
    }

    @PutMapping("/{id}")
    public ResponseEntity<Movie> updateMovie(@PathVariable Long id, @RequestBody Movie movie) {
        auth.requirePermission("CATALOG_MUTATE");
        return movieCatalogService.updateMovie(id, movie)
                .map(ResponseEntity::ok)
                .orElse(ResponseEntity.notFound().build());
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Map<String, Object>> deleteMovie(@PathVariable Long id) {
        auth.requirePermission("CATALOG_MUTATE");
        boolean deleted = movieCatalogService.deleteMovie(id);
        if (deleted) {
            return ResponseEntity.ok(Map.of("success", true, "message", "Movie removed from catalog", "id", id));
        }
        return ResponseEntity.status(HttpStatus.NOT_FOUND).body(Map.of("success", false, "error", "Movie not found"));
    }

    @PostMapping("/ai-draft")
    public ResponseEntity<Movie> aiDraftMovie(@RequestBody Map<String, String> request) {
        auth.requirePermission("CATALOG_MUTATE");
        String title = request.getOrDefault("title", "Untitled Blockbuster");
        String genreHint = request.get("genre");
        Movie drafted = movieCatalogService.aiDraftMovie(title, genreHint);
        return ResponseEntity.ok(drafted);
    }

    @PostMapping("/ingest-current-year")
    public ResponseEntity<List<Movie>> ingestCurrentYear(@RequestBody(required = false) Map<String, Object> req) {
        auth.requirePermission("CATALOG_MUTATE");
        int year = (req != null && req.containsKey("year")) ? ((Number) req.get("year")).intValue() : 2026;
        List<Movie> ingested = movieCatalogService.ingestCurrentYearMovies(year);
        return ResponseEntity.ok(ingested);
    }

    @GetMapping("/auditoriums")
    public ResponseEntity<List<Auditorium>> getAuditoriums() {
        return ResponseEntity.ok(movieCatalogService.getAuditoriums());
    }

    @GetMapping("/cinemas")
    public ResponseEntity<List<CinemaVenue>> getCinemas() {
        return ResponseEntity.ok(movieCatalogService.getCinemas());
    }
}

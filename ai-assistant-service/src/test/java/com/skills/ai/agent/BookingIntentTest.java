package com.skills.ai.agent;

import com.skills.ai.movie.Movie;
import com.skills.ai.patterns.adapter.PaymentMethod;
import org.junit.jupiter.api.Test;

import java.time.LocalDate;
import java.util.Arrays;
import java.util.List;
import java.util.Set;

import static org.assertj.core.api.Assertions.assertThat;

class BookingIntentTest {

    private static final LocalDate TODAY = LocalDate.of(2027, 1, 10);

    private static BookingIntent parse(String text, String... titles) {
        List<Movie> catalog = Arrays.stream(titles).map(t -> Movie.builder().title(t).build()).toList();
        return BookingIntent.parse(text, catalog, TODAY, Set.of("A1", "B2", "F12"));
    }

    @Test
    void readsACompleteRequest() {
        BookingIntent i = parse("Book two Dolby seats for Dune: Part Two tomorrow at 7:30 pm with my wallet, promo SQUAD3, under $50",
                "Dune: Part Two", "Inception");
        assertThat(i.buy()).isTrue();
        assertThat(i.movie().getTitle()).isEqualTo("Dune: Part Two");
        assertThat(i.seatCount()).isEqualTo(2);
        assertThat(i.date()).isEqualTo(TODAY.plusDays(1));
        assertThat(i.time()).isEqualTo("7:30 PM");
        assertThat(i.format()).isEqualTo("Dolby Cinema");
        assertThat(i.promoCode()).isEqualTo("SQUAD3");
        assertThat(i.method()).isEqualTo(PaymentMethod.WALLET);
        assertThat(i.budget()).isEqualByComparingTo("50");
    }

    @Test
    void wordsInsideTheTitleAreNotInstructions() {
        BookingIntent i = parse("Book 2 seats for Apollo13", "Apollo13");
        assertThat(i.promoCode()).isNull();
        BookingIntent b = parse("Book 3 tickets for Level B2", "Level B2");
        assertThat(b.seats()).isEmpty();
        assertThat(b.seatCount()).isEqualTo(3);
        assertThat(parse("What is The Book of Eli about?", "The Book of Eli").buy()).isFalse();
    }

    @Test
    void onlySeatsThatExistAreSeats() {
        assertThat(parse("Book F12 and a1 for Inception on level Z9", "Inception").seats()).containsExactly("F12", "A1");
    }

    @Test
    void askingOrDecliningIsNotBuying() {
        assertThat(parse("When does Inception play?", "Inception").buy()).isFalse();
        assertThat(parse("Check Inception but don't buy anything", "Inception").buy()).isFalse();
        assertThat(parse("How do I book Inception?", "Inception").buy()).isFalse();
        assertThat(parse("Can I cancel tickets I already bought or reserve later for Inception?", "Inception").buy()).isFalse();
    }

    @Test
    void anAmbiguousTitleMatchesNothing() {
        assertThat(parse("Book 1 seat for Avatar", "Avatar: Fire", "Avatar: Water").movie()).isNull();
    }
}

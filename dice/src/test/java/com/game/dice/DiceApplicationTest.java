package com.game.dice;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.PrintStream;

import static org.junit.jupiter.api.Assertions.assertEquals;

class DiceApplicationTest {

    @ParameterizedTest
    @ValueSource(ints = {1, 2, 3, 4, 5, 6})
    void faceShowsAsManyPipsAsItsValue(int value) {
        assertEquals(value, pips(DiceApplication.displayDiceValue(value)));
    }

    @ParameterizedTest
    @ValueSource(ints = {0, 7, -1})
    void rejectsValuesThatAreNotOnADie(int value) {
        assertEquals("Invalid dice value", DiceApplication.displayDiceValue(value));
    }

    @Test
    void rollsTheRequestedNumberOfDice() {
        InputStream in = System.in;
        PrintStream out = System.out;
        ByteArrayOutputStream captured = new ByteArrayOutputStream();
        try {
            System.setIn(new ByteArrayInputStream("3\n".getBytes()));
            System.setOut(new PrintStream(captured));
            DiceApplication.rollDice();
        } finally {
            System.setIn(in);
            System.setOut(out);
        }
        // Every face has a top and a bottom border.
        assertEquals(6, captured.toString().lines().filter("---------"::equals).count());
    }

    private static long pips(String face) {
        return face.chars().filter(c -> c == 'o').count();
    }
}

package com.skills.learn;

import com.skills.learn.model.Difficulty;
import com.skills.learn.model.Region;
import com.skills.learn.service.SudokuService;
import com.skills.learn.service.TourPackageService;
import com.skills.learn.service.TourService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;

import java.util.Arrays;

import static org.junit.jupiter.api.Assertions.*;

@SpringBootTest
class LearnApplicationTest {

    @Autowired TourPackageService packages;
    @Autowired TourService tours;
    @Autowired SudokuService sudoku;

    @Test
    void createsATourInsideAnExistingPackage() {
        packages.createTourPackage("CC", "California Calm");
        var tour = tours.createTour("California Calm", "Big Sur", "d", "b", 750, "3 days", "x", "y",
                Difficulty.Medium, Region.Central_Coast);

        assertNotNull(tour.getId());
        assertEquals("CC", tour.getTourPackage().getCode());
        assertThrows(RuntimeException.class, () -> tours.createTour("No such package", "t", "d", "b", 1, "1", "x", "y",
                Difficulty.Easy, Region.Varies));
    }

    @Test
    void creatingAnExistingPackageAgainDoesNotOverwriteIt() {
        packages.createTourPackage("KC", "Kids California");
        packages.createTourPackage("KC", "Renamed");

        assertTrue(packages.lookupAll().stream().anyMatch(p -> p.getName().equals("Kids California")));
    }

    @Test
    void sudokuHasTwentyBlanksAndNoRepeatedNumberInARow() {
        int[][] board = sudoku.generateSudoku();
        assertEquals(20, Arrays.stream(board).flatMapToInt(Arrays::stream).filter(n -> n == 0).count());
        for (int[] row : board) {
            int[] filled = Arrays.stream(row).filter(n -> n != 0).toArray();
            assertEquals(filled.length, Arrays.stream(filled).distinct().count());
        }
    }
}

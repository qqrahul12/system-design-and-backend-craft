package com.rahul.files;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.PrintStream;
import java.nio.file.Files;
import java.nio.file.Path;

import static org.junit.jupiter.api.Assertions.*;

class FileManagerTest {

    @TempDir
    Path dir;

    private final FileManager fileManager = new FileManager();
    private final ByteArrayOutputStream captured = new ByteArrayOutputStream();
    private final PrintStream out = System.out;
    private final InputStream in = System.in;

    @BeforeEach
    void captureOutput() {
        System.setOut(new PrintStream(captured));
    }

    @AfterEach
    void restoreStreams() {
        System.setOut(out);
        System.setIn(in);
    }

    @Test
    void listsTheNamesOfFilesAsWellAsDirectories() throws IOException {
        Files.createFile(dir.resolve("notes.txt"));
        Files.createDirectory(dir.resolve("photos"));

        fileManager.listFiles(dir.toString());

        assertEquals(java.util.Set.of("File - notes.txt", "Directory - photos"),
                captured.toString().lines().collect(java.util.stream.Collectors.toSet()));
    }

    @Test
    void createsAndDeletesADirectory() {
        Path target = dir.resolve("new");
        fileManager.createDirectory(target.toString());
        assertTrue(Files.isDirectory(target));

        fileManager.deleteDirectory(target.toString());
        assertFalse(Files.exists(target));
    }

    @Test
    void doesNotDeleteADirectoryThatHasContent() throws IOException {
        Path target = Files.createDirectory(dir.resolve("full"));
        Files.createFile(target.resolve("keep.txt"));

        fileManager.deleteDirectory(target.toString());

        assertTrue(Files.exists(target.resolve("keep.txt")));
        assertTrue(captured.toString().contains("Failed to delete directory"));
    }

    @Test
    void stopsWhenInputEndsInsteadOfPromptingForever() {
        System.setIn(new ByteArrayInputStream(new byte[0]));
        UserInterface ui = new TextBasedInterface();
        ui.subscribe(new FileApp());
        assertDoesNotThrow(ui::start);
    }
}

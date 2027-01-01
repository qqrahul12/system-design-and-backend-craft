package com.rahul.weather;

import com.rahul.weather.client.OpenWeatherClient;
import com.rahul.weather.util.util;
import com.sun.net.httpserver.HttpServer;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.PrintStream;
import java.net.InetAddress;
import java.net.InetSocketAddress;

import static org.junit.jupiter.api.Assertions.*;

/** Runs against a local stub, never against the real OpenWeather API. */
@SpringBootTest
class WeatherApplicationTest {

    private static HttpServer stub;
    private static volatile int status;
    private static volatile String query;

    @DynamicPropertySource
    static void properties(DynamicPropertyRegistry registry) throws IOException {
        stub = HttpServer.create(new InetSocketAddress(InetAddress.getLoopbackAddress(), 0), 0);
        stub.createContext("/forecast", exchange -> {
            query = exchange.getRequestURI().getRawQuery();
            byte[] body = "{\"cod\":200}".getBytes();
            exchange.sendResponseHeaders(status, body.length);
            exchange.getResponseBody().write(body);
            exchange.close();
        });
        stub.start();
        registry.add("open-weather.url", () -> "http://127.0.0.1:" + stub.getAddress().getPort() + "/forecast");
        registry.add("open-weather.api-key", () -> "test-key");
    }

    @AfterAll
    static void stop() {
        stub.stop(0);
    }

    @BeforeEach
    void healthy() {
        status = 200;
    }

    @Autowired WeatherApplication application;
    @Autowired OpenWeatherClient client;

    @Test
    void resolvesTheApplicationNamePlaceholder() {
        assertEquals("weather-service", application.getName());
    }

    @Test
    void requestsTheForecastForAnEncodedCity() throws IOException {
        assertEquals("{\"cod\":200}", client.getForecast("New Delhi"));
        assertTrue(query.contains("q=New+Delhi"));
        assertTrue(query.contains("units=metric"), "temperatures are printed as Celsius");
    }

    @Test
    void upstreamErrorDoesNotLeakTheApiKey() {
        status = 404;
        IOException e = assertThrows(IOException.class, () -> client.getForecast("Nowhere"));
        assertFalse(String.valueOf(e.getMessage()).contains("test-key"));
        assertTrue(e.getMessage().contains("404"));
    }

    @Test
    void printsOneLinePerForecast() {
        PrintStream out = System.out;
        ByteArrayOutputStream captured = new ByteArrayOutputStream();
        System.setOut(new PrintStream(captured));
        try {
            util.parseAndPrintResponse("""
                    {"cod":"200","list":[{"dt":0,"main":{"temp":21.5,"humidity":40},"weather":[{"description":"clear sky"}]}]}""");
        } finally {
            System.setOut(out);
        }
        assertEquals("1970-01-01: 21.5C, 40.0%, clear sky", captured.toString().trim());
    }
}

package com.rahul.weather.client;

import com.rahul.weather.OpenWeatherConfiguration;
import org.springframework.stereotype.Component;

import java.io.IOException;
import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;

@Component
public class OpenWeatherClient {

    private final OpenWeatherConfiguration configuration;
    private final HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(5)).build();

    public OpenWeatherClient(OpenWeatherConfiguration configuration) {
        this.configuration = configuration;
    }

    public String getForecast(String city) throws IOException {
        // The URL carries the API key, so it must never end up in an error message or a log.
        URI uri = URI.create(configuration.getUrl()
                + "?q=" + URLEncoder.encode(city, StandardCharsets.UTF_8)
                + "&appid=" + URLEncoder.encode(configuration.getApiKey(), StandardCharsets.UTF_8)
                + "&units=metric");
        HttpRequest request = HttpRequest.newBuilder(uri).timeout(Duration.ofSeconds(10)).build();
        try {
            HttpResponse<String> response = http.send(request, HttpResponse.BodyHandlers.ofString());
            if (response.statusCode() != 200) {
                throw new IOException("OpenWeather returned HTTP " + response.statusCode());
            }
            return response.body();
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new IOException("Interrupted while calling OpenWeather", e);
        }
    }
}

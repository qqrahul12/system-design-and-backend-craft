package com.rahul.weather;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;

@SpringBootApplication
public class WeatherApplication
{
    @Value("${spring.application.name}")
    private String appName;

    public String getName() {
        return appName;
    }

    public static void main( String[] args )
    {
        SpringApplication.run(WeatherApplication.class, args);
    }
}

package com.casahub;

import jakarta.annotation.PostConstruct;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.context.properties.ConfigurationPropertiesScan;
import org.springframework.scheduling.annotation.EnableScheduling;

import java.util.TimeZone;

@SpringBootApplication
@EnableScheduling
@ConfigurationPropertiesScan
public class CasaHubApplication {

    public static final String APP_TIMEZONE = "America/Merida";

    public static void main(String[] args) {
        TimeZone.setDefault(TimeZone.getTimeZone(APP_TIMEZONE));
        SpringApplication.run(CasaHubApplication.class, args);
    }

    @PostConstruct
    void initTimeZone() {
        TimeZone.setDefault(TimeZone.getTimeZone(APP_TIMEZONE));
    }
}

package com.ledgerflow.finance.config;

import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.validation.annotation.Validated;

import java.math.BigDecimal;
import java.util.List;

/**
 * Strongly-typed, validated external configuration bound from config/application.properties.
 */
@Validated
@ConfigurationProperties(prefix = "app")
public record AppProperties(
        @Min(1) @Max(500_000) int datasetSize,
        @Min(8) @Max(256) int queryMaxLength,
        @Min(8) @Max(128) int categoryMaxLength,
        @Min(16) @Max(500) int descriptionMaxLength,
        @Min(8) @Max(128) int accountMaxLength,
        @Min(1) @Max(200) int pageDefaultSize,
        @Min(1) @Max(500) int pageMaxSize,
        @Min(1) @Max(100_000) int maxPageIndex,
        @NotNull @DecimalMin("0.01") BigDecimal maxAmount,
        long seedRandomSeed,
        @NotNull @Valid Timing timing,
        @NotNull @Valid Cors cors
) {

    public AppProperties {
        if (pageDefaultSize > pageMaxSize) {
            throw new IllegalArgumentException("app.page-default-size must not exceed app.page-max-size");
        }
    }

    public record Timing(
            @Positive @Max(60_000) long seedBudgetMs,
            @Positive @Max(10_000) long queryBudgetMs
    ) {
    }

    public record Cors(
            @NotEmpty List<String> allowedOrigins,
            @NotEmpty List<String> allowedMethods,
            @NotEmpty List<String> allowedHeaders,
            @NotNull List<String> exposedHeaders,
            boolean allowCredentials,
            @Min(0) @Max(86_400) long maxAgeSeconds
    ) {
        public Cors {
            allowedOrigins = allowedOrigins.stream()
                    .map(String::trim)
                    .filter(s -> !s.isEmpty())
                    .toList();
            allowedMethods = allowedMethods.stream()
                    .map(s -> s.trim().toUpperCase(java.util.Locale.ROOT))
                    .filter(s -> !s.isEmpty())
                    .toList();
            allowedHeaders = allowedHeaders.stream()
                    .map(String::trim)
                    .filter(s -> !s.isEmpty())
                    .toList();
            exposedHeaders = exposedHeaders.stream()
                    .map(String::trim)
                    .filter(s -> !s.isEmpty())
                    .toList();

            if (allowedOrigins.isEmpty()) {
                throw new IllegalArgumentException("app.cors.allowed-origins must contain at least one explicit origin");
            }
            if (allowedOrigins.stream().anyMatch(origin -> origin.contains("*"))) {
                throw new IllegalArgumentException("Wildcard CORS origins are disallowed; specify explicit origins");
            }
        }
    }
}

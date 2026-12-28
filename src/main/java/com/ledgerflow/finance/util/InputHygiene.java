package com.ledgerflow.finance.util;

import com.ledgerflow.finance.exception.InvalidInputException;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.Locale;

/**
 * Pure input-hygiene helpers shared across DTO parsing, services, and error handlers.
 * Strips ISO control characters and Unicode bidi overrides, collapses whitespace,
 * clamps text by Unicode code points, validates finite bounded monetary amounts,
 * and ensures safe path reflection.
 */
public final class InputHygiene {

    private static final int MAX_PATH_LENGTH = 200;

    private InputHygiene() {
    }

    /**
     * Strips control and bidi-override characters, trims, collapses internal whitespace,
     * and clamps to {@code maxLength} Unicode code points.
     */
    public static String cleanText(String raw, int maxLength) {
        if (raw == null || raw.isEmpty() || maxLength <= 0) {
            return "";
        }

        StringBuilder cleaned = new StringBuilder(Math.min(raw.length(), maxLength));
        boolean previousWasSpace = true;
        int codePointsWritten = 0;

        for (int i = 0; i < raw.length() && codePointsWritten < maxLength; ) {
            int cp = raw.codePointAt(i);
            i += Character.charCount(cp);

            if (isUnsafeControlOrBidi(cp)) {
                continue;
            }

            if (Character.isWhitespace(cp)) {
                if (!previousWasSpace) {
                    cleaned.append(' ');
                    previousWasSpace = true;
                    codePointsWritten++;
                }
                continue;
            }

            cleaned.appendCodePoint(cp);
            previousWasSpace = false;
            codePointsWritten++;
        }

        int len = cleaned.length();
        if (len > 0 && cleaned.charAt(len - 1) == ' ') {
            cleaned.setLength(len - 1);
        }
        return cleaned.toString();
    }

    /**
     * Cleans text like {@link #cleanText(String, int)} and rejects empty results.
     */
    public static String requireCleanText(String raw, int maxLength, String fieldName) {
        String cleaned = cleanText(raw, maxLength);
        if (cleaned.isEmpty()) {
            throw new InvalidInputException(fieldName + " must not be blank.");
        }
        return cleaned;
    }

    /**
     * Validates a query parameter without silently truncating values that exceed the max bound
     * after control-character stripping and trimming.
     */
    public static String cleanQueryOrReject(String raw, int maxLength, String fieldName) {
        if (raw == null || raw.isEmpty()) {
            return "";
        }

        String stripped = stripUnsafeAndCollapse(raw);
        int cpCount = stripped.codePointCount(0, stripped.length());
        if (cpCount > maxLength) {
            throw new InvalidInputException(
                    fieldName + " exceeds maximum length of " + maxLength + " characters."
            );
        }
        return stripped;
    }

    /**
     * Normalizes cleaned text for case-insensitive matching.
     */
    public static String normalizeForSearch(String cleaned) {
        return cleaned == null ? "" : cleaned.toLowerCase(Locale.ROOT);
    }

    /**
     * Validates that a monetary amount is non-null, finite, strictly positive, has at most 2
     * decimal places, and does not exceed {@code maxAmount}.
     */
    public static BigDecimal requireFinitePositiveAmount(BigDecimal rawAmount, BigDecimal maxAmount, String fieldName) {
        if (rawAmount == null) {
            throw new InvalidInputException(fieldName + " is required.");
        }

        if (rawAmount.signum() <= 0) {
            throw new InvalidInputException(fieldName + " must be greater than zero.");
        }

        // Guard against extreme exponents (e.g., 1e999999) in O(1) before scale normalization.
        long integerDigits = (long) rawAmount.precision() - rawAmount.scale();
        if (integerDigits > 12 || rawAmount.scale() < -12) {
            throw new InvalidInputException(
                    fieldName + " exceeds maximum allowed value of " + maxAmount.toPlainString() + "."
            );
        }

        double asDouble = rawAmount.doubleValue();
        if (!Double.isFinite(asDouble)) {
            throw new InvalidInputException(fieldName + " must be a finite number.");
        }

        BigDecimal normalized = rawAmount.stripTrailingZeros();
        if (normalized.scale() > 2) {
            throw new InvalidInputException(fieldName + " must have at most 2 decimal places.");
        }

        BigDecimal scaled = normalized.setScale(2, RoundingMode.UNNECESSARY);

        if (scaled.compareTo(maxAmount) > 0) {
            throw new InvalidInputException(
                    fieldName + " exceeds maximum allowed value of " + maxAmount.toPlainString() + "."
            );
        }
        return scaled;
    }

    /**
     * Sanitizes request URIs before returning them in error responses to avoid reflecting
     * control characters, traversal tokens, or oversized payloads.
     */
    public static String sanitizePathForResponse(String rawPath) {
        if (rawPath == null || rawPath.isEmpty()) {
            return "/";
        }
        String cleaned = cleanText(rawPath, MAX_PATH_LENGTH);
        if (cleaned.isEmpty() || !cleaned.startsWith("/")) {
            return "/";
        }
        return cleaned.replace("\\", "/").replaceAll("/{2,}", "/");
    }

    private static String stripUnsafeAndCollapse(String raw) {
        StringBuilder out = new StringBuilder(raw.length());
        boolean previousWasSpace = true;

        for (int i = 0; i < raw.length(); ) {
            int cp = raw.codePointAt(i);
            i += Character.charCount(cp);
            if (isUnsafeControlOrBidi(cp)) {
                continue;
            }
            if (Character.isWhitespace(cp)) {
                if (!previousWasSpace) {
                    out.append(' ');
                    previousWasSpace = true;
                }
                continue;
            }
            out.appendCodePoint(cp);
            previousWasSpace = false;
        }

        int len = out.length();
        if (len > 0 && out.charAt(len - 1) == ' ') {
            out.setLength(len - 1);
        }
        return out.toString();
    }

    private static boolean isUnsafeControlOrBidi(int codePoint) {
        if (Character.isISOControl(codePoint)) {
            return true;
        }
        // Zero-width chars and Unicode bidirectional override/isolate controls
        return codePoint == 0x200B || codePoint == 0x200C || codePoint == 0x200D
                || codePoint == 0xFEFF
                || (codePoint >= 0x202A && codePoint <= 0x202E)
                || (codePoint >= 0x2066 && codePoint <= 0x2069);
    }
}

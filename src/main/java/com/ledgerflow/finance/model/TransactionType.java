package com.ledgerflow.finance.model;

import com.ledgerflow.finance.exception.InvalidInputException;
import com.ledgerflow.finance.util.InputHygiene;

import java.util.Locale;

public enum TransactionType {
    INCOME,
    EXPENSE;

    public static TransactionType parseStrict(String raw) {
        String cleaned = InputHygiene.cleanText(raw, 16);
        if (cleaned.isEmpty()) {
            return null;
        }
        String normalized = cleaned.toUpperCase(Locale.ROOT);
        return switch (normalized) {
            case "INCOME" -> INCOME;
            case "EXPENSE" -> EXPENSE;
            default -> throw new InvalidInputException(
                    "Invalid transaction type '" + cleaned + "'. Allowed values: INCOME, EXPENSE."
            );
        };
    }
}

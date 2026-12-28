package com.ledgerflow.finance.dto;

import com.ledgerflow.finance.model.TransactionType;
import com.ledgerflow.finance.util.InputHygiene;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.PastOrPresent;
import jakarta.validation.constraints.Size;

import java.math.BigDecimal;
import java.time.LocalDate;

/**
 * Validated request payload for creating a ledger entry.
 * Text fields undergo control-character stripping, trimming, and length clamping in the
 * compact constructor before reaching the service layer.
 */
public record CreateLedgerEntryRequest(
        @NotNull(message = "occurredOn is required")
        @PastOrPresent(message = "occurredOn cannot be in the future")
        LocalDate occurredOn,

        @NotBlank(message = "category must not be blank")
        @Size(max = 48, message = "category must be at most 48 characters")
        String category,

        @NotNull(message = "type is required (INCOME or EXPENSE)")
        TransactionType type,

        @NotNull(message = "amount is required")
        @DecimalMin(value = "0.01", message = "amount must be at least 0.01")
        @Digits(integer = 9, fraction = 2, message = "amount must have at most 9 integer digits and 2 decimals")
        BigDecimal amount,

        @NotBlank(message = "description must not be blank")
        @Size(max = 140, message = "description must be at most 140 characters")
        String description,

        @Size(max = 48, message = "account must be at most 48 characters")
        String account
) {
    public CreateLedgerEntryRequest {
        category = InputHygiene.cleanText(category, 48);
        description = InputHygiene.cleanText(description, 140);
        String cleanedAccount = InputHygiene.cleanText(account, 48);
        account = cleanedAccount.isEmpty() ? "Primary Checking" : cleanedAccount;
    }
}

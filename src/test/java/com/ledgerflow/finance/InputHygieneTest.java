package com.ledgerflow.finance;

import com.ledgerflow.finance.exception.InvalidInputException;
import com.ledgerflow.finance.util.InputHygiene;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class InputHygieneTest {

    @Test
    void cleanTextStripsControlAndBidiCharsAndClamps() {
        String raw = "  Hello\u0000\u0007\u202E   World\t\nAgain  ";
        assertThat(InputHygiene.cleanText(raw, 40)).isEqualTo("Hello World Again");
        assertThat(InputHygiene.cleanText(raw, 11)).isEqualTo("Hello World");
    }

    @Test
    void cleanQueryOrRejectThrowsWhenExceeded() {
        assertThat(InputHygiene.cleanQueryOrReject("  rent\u0000  ", 10, "q")).isEqualTo("rent");
        assertThatThrownBy(() -> InputHygiene.cleanQueryOrReject("12345678901", 10, "q"))
                .isInstanceOf(InvalidInputException.class)
                .hasMessageContaining("maximum length");
    }

    @Test
    void requireFinitePositiveAmountEnforcesBoundsAndScale() {
        BigDecimal max = new BigDecimal("1000.00");
        assertThat(InputHygiene.requireFinitePositiveAmount(new BigDecimal("42.5"), max, "amount"))
                .isEqualByComparingTo("42.50");

        assertThatThrownBy(() -> InputHygiene.requireFinitePositiveAmount(BigDecimal.ZERO, max, "amount"))
                .isInstanceOf(InvalidInputException.class);
        assertThatThrownBy(() -> InputHygiene.requireFinitePositiveAmount(new BigDecimal("-1.00"), max, "amount"))
                .isInstanceOf(InvalidInputException.class);
        assertThatThrownBy(() -> InputHygiene.requireFinitePositiveAmount(new BigDecimal("1.234"), max, "amount"))
                .isInstanceOf(InvalidInputException.class);
        assertThatThrownBy(() -> InputHygiene.requireFinitePositiveAmount(new BigDecimal("1000.01"), max, "amount"))
                .isInstanceOf(InvalidInputException.class);
    }

    @Test
    void sanitizePathRemovesControlCharsAndNormalizesSlashes() {
        assertThat(InputHygiene.sanitizePathForResponse("//api//v1/ledger\r\n/entries")).isEqualTo("/api/v1/ledger/entries");
        assertThat(InputHygiene.sanitizePathForResponse("not-a-path")).isEqualTo("/");
    }
}

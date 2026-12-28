package com.ledgerflow.finance;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.ledgerflow.finance.config.AppProperties;
import com.ledgerflow.finance.service.LedgerService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import java.math.BigDecimal;
import java.time.LocalDate;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.hasSize;
import static org.hamcrest.Matchers.not;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.options;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
class LedgerControllerTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private AppProperties appProperties;

    @Autowired
    private LedgerService ledgerService;

    @Test
    void seedSizeAndSeedTimingBudgetAreSatisfied() {
        assertThat(appProperties.datasetSize()).isEqualTo(70_000);
        assertThat(ledgerService.size()).isGreaterThanOrEqualTo(70_000);
        assertThat(ledgerService.getSeedMs())
                .as("seedMs must stay within app.timing.seed-budget-ms")
                .isLessThanOrEqualTo(appProperties.timing().seedBudgetMs());
    }

    @Test
    void listEntriesReturnsPaginatedResultsWithinQueryBudget() throws Exception {
        mockMvc.perform(get("/api/v1/ledger/entries")
                        .param("page", "0")
                        .param("size", "25"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items", hasSize(25)))
                .andExpect(jsonPath("$.page").value(0))
                .andExpect(jsonPath("$.size").value(25))
                .andExpect(jsonPath("$.totalItems").isNumber())
                .andExpect(jsonPath("$.hasNext").value(true))
                .andExpect(jsonPath("$.hasPrevious").value(false))
                .andExpect(jsonPath("$.withinBudget").value(true));
    }

    @Test
    void filterByCategoryTypeAndSanitizedQueryWorks() throws Exception {
        mockMvc.perform(get("/api/v1/ledger/entries")
                        .param("category", "  Groceries\u0007  ")
                        .param("type", "expense")
                        .param("q", "  pantry\u0000 ")
                        .param("page", "0")
                        .param("size", "10"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.appliedFilters.category").value("Groceries"))
                .andExpect(jsonPath("$.appliedFilters.type").value("EXPENSE"))
                .andExpect(jsonPath("$.appliedFilters.q").value("pantry"))
                .andExpect(jsonPath("$.items[0].category").value("Groceries"))
                .andExpect(jsonPath("$.items[0].type").value("EXPENSE"))
                .andExpect(jsonPath("$.withinBudget").value(true));
    }

    @Test
    void summaryComputesExactIncomeExpenseAndNetWithinBudget() throws Exception {
        MvcResult result = mockMvc.perform(get("/api/v1/ledger/summary"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.entryCount").isNumber())
                .andExpect(jsonPath("$.categoryBreakdown").isArray())
                .andExpect(jsonPath("$.withinBudget").value(true))
                .andReturn();

        String body = result.getResponse().getContentAsString();
        JsonNode root = new ObjectMapper().readTree(body);
        BigDecimal income = root.get("totalIncome").decimalValue();
        BigDecimal expense = root.get("totalExpense").decimalValue();
        BigDecimal net = root.get("netBalance").decimalValue();
        assertThat(net).isEqualByComparingTo(income.subtract(expense));
    }

    @Test
    void createEntrySanitizesInputAndIsRetrievable() throws Exception {
        String today = LocalDate.now().toString();
        String payload = """
                {
                  "occurredOn": "%s",
                  "category": "  Software\\u0007  ",
                  "type": "EXPENSE",
                  "amount": 49.99,
                  "description": "  CI runner\\u0000 storage pack  ",
                  "account": "  Rewards   Credit "
                }
                """.formatted(today);

        MvcResult created = mockMvc.perform(post("/api/v1/ledger/entries")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(payload))
                .andExpect(status().isCreated())
                .andExpect(header().exists("Location"))
                .andExpect(jsonPath("$.category").value("Software"))
                .andExpect(jsonPath("$.description").value("CI runner storage pack"))
                .andExpect(jsonPath("$.account").value("Rewards Credit"))
                .andExpect(jsonPath("$.amount").value(49.99))
                .andReturn();

        String location = created.getResponse().getHeader("Location");
        assertThat(location).isNotBlank();

        mockMvc.perform(get(location))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.category").value("Software"))
                .andExpect(jsonPath("$.description").value("CI runner storage pack"));
    }

    @Test
    void rejectsOversizedQueryAndPageSizeAndInvalidType() throws Exception {
        String tooLongQuery = "a".repeat(appProperties.queryMaxLength() + 1);

        mockMvc.perform(get("/api/v1/ledger/entries").param("q", tooLongQuery))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.status").value(400))
                .andExpect(jsonPath("$.message", containsString("maximum length")));

        mockMvc.perform(get("/api/v1/ledger/entries").param("size", String.valueOf(appProperties.pageMaxSize() + 1)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.status").value(400));

        mockMvc.perform(get("/api/v1/ledger/entries").param("page", "-1"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.status").value(400));

        mockMvc.perform(get("/api/v1/ledger/entries").param("type", "TRANSFER"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message", containsString("INCOME, EXPENSE")));
    }

    @Test
    void rejectsMalformedJsonUnknownPropertiesAndBlankControlOnlyFields() throws Exception {
        mockMvc.perform(post("/api/v1/ledger/entries")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{broken-json"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message", containsString("Malformed JSON")));

        String unknownFieldPayload = """
                {
                  "occurredOn": "%s",
                  "category": "Groceries",
                  "type": "EXPENSE",
                  "amount": 12.50,
                  "description": "Test item",
                  "unexpectedField": true
                }
                """.formatted(LocalDate.now());

        mockMvc.perform(post("/api/v1/ledger/entries")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(unknownFieldPayload))
                .andExpect(status().isBadRequest());

        String controlOnlyPayload = """
                {
                  "occurredOn": "%s",
                  "category": "\\u0000\\u0007   ",
                  "type": "EXPENSE",
                  "amount": -5.00,
                  "description": "Bad amount"
                }
                """.formatted(LocalDate.now());

        mockMvc.perform(post("/api/v1/ledger/entries")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(controlOnlyPayload))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors.category").exists())
                .andExpect(jsonPath("$.fieldErrors.amount").exists());
    }

    @Test
    void returns404ForMissingEntryAndRespectsExplicitCors() throws Exception {
        mockMvc.perform(get("/api/v1/ledger/entries/999999999"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.status").value(404))
                .andExpect(jsonPath("$.error").value("Not Found"));

        String allowedOrigin = appProperties.cors().allowedOrigins().getFirst();
        mockMvc.perform(options("/api/v1/ledger/entries")
                        .header("Origin", allowedOrigin)
                        .header("Access-Control-Request-Method", "GET"))
                .andExpect(status().isOk())
                .andExpect(header().string("Access-Control-Allow-Origin", allowedOrigin))
                .andExpect(header().string("Access-Control-Allow-Origin", not("*")));

        mockMvc.perform(options("/api/v1/ledger/entries")
                        .header("Origin", "https://evil.example")
                        .header("Access-Control-Request-Method", "GET"))
                .andExpect(status().isForbidden());
    }
}

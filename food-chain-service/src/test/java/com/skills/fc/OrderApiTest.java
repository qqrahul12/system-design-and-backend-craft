package com.skills.fc;

import com.skills.fc.model.MenuItem;
import com.skills.fc.repository.MenuRepository;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;

import java.math.BigDecimal;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

/** POST /orders against the embedded H2 database. */
@SpringBootTest(classes = com.skills.App.class)
@AutoConfigureMockMvc
class OrderApiTest {

    private static final UUID CUSTOMER = UUID.randomUUID();

    @Autowired MockMvc mvc;
    @Autowired MenuRepository menu;
    @Autowired JdbcTemplate jdbc;

    @Test
    void createsAnOrderPricesItAndReducesStock() throws Exception {
        UUID pizza = item("Pizza", "9.99", 10);
        UUID cola = item("Cola", "1.50", 5);

        order(line(pizza, 2) + "," + line(cola, 1))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.orderId").isNotEmpty())
                .andExpect(jsonPath("$.orderAmount").value(21.48))
                .andExpect(jsonPath("$.items.length()").value(2));

        assertEquals(8, stock(pizza));
        assertEquals(4, stock(cola));
    }

    @Test
    void theSameMenuItemCanBeOrderedTwice() throws Exception {
        UUID item = item("Soup", "4.00", 10);
        order(line(item, 1)).andExpect(status().isCreated());
        order(line(item, 1)).andExpect(status().isCreated());
        assertEquals(8, stock(item));
    }

    @Test
    void outOfStockRollsBackTheWholeOrder() throws Exception {
        UUID plenty = item("Bread", "1.00", 10);
        UUID scarce = item("Truffle", "50.00", 1);

        order(line(plenty, 1) + "," + line(scarce, 2)).andExpect(status().isConflict());

        assertEquals(10, stock(plenty));
        assertEquals(1, stock(scarce));
    }

    @Test
    void rejectsInvalidRequests() throws Exception {
        UUID item = item("Tea", "2.00", 10);
        order("").andExpect(status().isBadRequest());
        order(line(item, -5)).andExpect(status().isBadRequest());
        order("{\"id\":\"not-a-uuid\",\"qty\":1}").andExpect(status().isBadRequest());
        order(line(UUID.randomUUID(), 1)).andExpect(status().isNotFound());
        assertEquals(10, stock(item));
    }

    private ResultActions order(String lines) throws Exception {
        return mvc.perform(post("/orders").contentType(MediaType.APPLICATION_JSON)
                .content("{\"customerId\":\"" + CUSTOMER + "\",\"orderItemList\":[" + lines + "]}"));
    }

    private static String line(UUID id, int qty) {
        return "{\"id\":\"" + id + "\",\"qty\":" + qty + "}";
    }

    private UUID item(String name, String price, int stock) {
        MenuItem item = new MenuItem(name, new BigDecimal(price));
        item.setAvailableQuantity(stock);
        return menu.save(item).getMenuItemId();
    }

    private int stock(UUID id) {
        return jdbc.queryForObject("select available_quantity from menu_item where menu_item_id = ?", Integer.class, id);
    }
}

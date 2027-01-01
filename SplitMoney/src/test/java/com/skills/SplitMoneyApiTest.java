package com.skills;

import com.jayway.jsonpath.JsonPath;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;

import static org.hamcrest.Matchers.*;
import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.options;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.request;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest(properties = {
        "spring.datasource.url=jdbc:h2:mem:splitmoney;NON_KEYWORDS=GROUPS",
        "spring.datasource.username=sa",
        "spring.datasource.password=",
        "spring.jpa.hibernate.ddl-auto=create-drop"
})
@AutoConfigureMockMvc
class SplitMoneyApiTest {

    /** Generated per run; no real credential. */
    private static final String PASSWORD = UUID.randomUUID().toString();

    @Autowired MockMvc mvc;
    @Autowired JdbcTemplate jdbc;

    private record Account(String id, String email, MockHttpSession session) {}

    // ---- accounts

    @Test
    void passwordIsStoredAsABcryptHashAndNeverReturned() throws Exception {
        String email = UUID.randomUUID() + "@example.com";
        String created = register(email).andExpect(status().isCreated()).andReturn().getResponse().getContentAsString();
        assertFalse(created.contains(PASSWORD));
        assertFalse(created.toLowerCase().contains("password"));
        assertTrue(jdbc.queryForObject("select password from users where email = ?", String.class, email).startsWith("$2"));

        login(email, PASSWORD).andExpect(status().isOk())
                .andExpect(jsonPath("$.user.email").value(email))
                .andExpect(jsonPath("$.user.password").doesNotExist());
        login(email, "wrong").andExpect(status().isUnauthorized());
    }

    @Test
    void registrationIsValidatedAndEmailIsUnique() throws Exception {
        String email = UUID.randomUUID() + "@example.com";
        register(email).andExpect(status().isCreated());
        register(email).andExpect(status().isConflict());
        register("not-an-email").andExpect(status().isBadRequest());
        send(HttpMethod.POST, "/user", "{\"firstName\":\"T\",\"email\":\"long@example.com\",\"password\":\"" + "x".repeat(73) + "\"}", null)
                .andExpect(status().isBadRequest());
        send(HttpMethod.POST, "/user", "{\"email\":\"a@example.com\"}", null).andExpect(status().isBadRequest());
    }

    @Test
    void usersCanOnlySeeChangeAndDeleteThemselves() throws Exception {
        Account alice = account(), bob = account();
        send(HttpMethod.GET, "/user/" + alice.id, null, bob).andExpect(status().isForbidden());
        send(HttpMethod.DELETE, "/user/" + alice.id, null, bob).andExpect(status().isForbidden());

        send(HttpMethod.PUT, "/user", "{\"id\":\"" + alice.id + "\",\"firstName\":\"Robert\",\"lastName\":\"B\"}", bob)
                .andExpect(status().is2xxSuccessful());
        send(HttpMethod.GET, "/user/" + bob.id, null, bob).andExpect(jsonPath("$.firstName").value("Robert"));
        send(HttpMethod.GET, "/user/" + alice.id, null, alice).andExpect(jsonPath("$.firstName").value("Test"));
        login(bob.email, PASSWORD).andExpect(status().isOk());

        send(HttpMethod.DELETE, "/user/" + bob.id, null, bob).andExpect(status().isNoContent());
        login(bob.email, PASSWORD).andExpect(status().isUnauthorized());
    }

    @Test
    void everythingElseNeedsASession() throws Exception {
        for (String path : List.of("/groups", "/groups/x", "/expenses?id=x", "/expenses/groups/x", "/user/x")) {
            send(HttpMethod.GET, path, null, null).andExpect(status().isUnauthorized());
        }
        send(HttpMethod.POST, "/expenses", "{}", null).andExpect(status().isUnauthorized());
        send(HttpMethod.DELETE, "/groups/x", null, null).andExpect(status().isUnauthorized());
    }

    @Test
    void frontendMaySendCredentialsToEveryEndpoint() throws Exception {
        for (String path : List.of("/groups", "/expenses", "/user")) {
            mvc.perform(options(path).header("Origin", "http://localhost:3000").header("Access-Control-Request-Method", "POST"))
                    .andExpect(status().isOk())
                    .andExpect(header().string("Access-Control-Allow-Credentials", "true"));
        }
    }

    // ---- groups

    @Test
    void onlyMembersSeeTheMembersAndTheJoinCode() throws Exception {
        Account alice = account(), bob = account();
        String group = group(alice);

        String mine = "$[?(@.id == '" + group + "')]";
        send(HttpMethod.GET, "/groups", null, alice)
                .andExpect(jsonPath(mine + ".isMember").value(true))
                .andExpect(jsonPath(mine + ".groupCode").value(hasItem(notNullValue())));
        send(HttpMethod.GET, "/groups", null, bob)
                .andExpect(jsonPath(mine + ".isMember").value(false))
                .andExpect(jsonPath(mine + ".groupCode").value(everyItem(nullValue())))
                .andExpect(jsonPath(mine + ".users[*]").isEmpty());
        send(HttpMethod.GET, "/groups/" + group, null, bob).andExpect(status().isForbidden());
        send(HttpMethod.GET, "/groups/missing", null, bob).andExpect(status().isNotFound());
    }

    @Test
    void joiningNeedsAValidCode() throws Exception {
        Account alice = account(), bob = account();
        String group = group(alice);
        send(HttpMethod.PUT, "/groups/joinGroup", "{\"groupCode\":\"no-such-code\"}", bob).andExpect(status().isNotFound());

        join(alice, group, bob);
        send(HttpMethod.GET, "/groups/" + group, null, bob).andExpect(status().isOk()).andExpect(jsonPath("$.users.length()").value(2));
    }

    @Test
    void onlyTheCreatorChangesOrDeletesAGroup() throws Exception {
        Account alice = account(), bob = account();
        String group = group(alice);
        join(alice, group, bob);

        send(HttpMethod.PUT, "/groups/" + group, "{\"name\":\"Hijacked\"}", bob).andExpect(status().isForbidden());
        send(HttpMethod.DELETE, "/groups/" + group, null, bob).andExpect(status().isForbidden());

        send(HttpMethod.PUT, "/groups/" + group, "{\"name\":\"Goa trip\"}", alice).andExpect(status().isOk());
        send(HttpMethod.GET, "/groups/" + group, null, alice).andExpect(jsonPath("$.name").value("Goa trip"));
        send(HttpMethod.DELETE, "/groups/" + group, null, alice).andExpect(status().isNoContent());
        send(HttpMethod.GET, "/groups/" + group, null, alice).andExpect(status().isNotFound());
    }

    // ---- expenses

    @Test
    void sharesAddUpToTheAmount() throws Exception {
        Account alice = account(), bob = account(), carol = account();
        String group = group(alice);
        join(alice, group, bob);
        join(alice, group, carol);

        expense(alice, "10.00", alice.id, group, alice.id, bob.id, carol.id).andExpect(status().isCreated());

        List<BigDecimal> shares = jdbc.queryForList("""
                select m.share_amount from user_expense_mapping m join expenses e on e.id = m.expense_id
                where e.group_id = ? order by m.share_amount desc""", BigDecimal.class, group);
        assertEquals(List.of(new BigDecimal("3.34"), new BigDecimal("3.33"), new BigDecimal("3.33")), shares);
    }

    @Test
    void onlyGroupMembersReadOrAddGroupExpenses() throws Exception {
        Account alice = account(), bob = account();
        String group = group(alice);
        expense(alice, "10.00", alice.id, group, alice.id).andExpect(status().isCreated());

        send(HttpMethod.GET, "/expenses/groups/" + group, null, bob).andExpect(status().isForbidden());
        expense(bob, "99.00", alice.id, group, alice.id).andExpect(status().isForbidden());

        String listed = send(HttpMethod.GET, "/expenses/groups/" + group, null, alice)
                .andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].amount").value(10.0))
                .andReturn().getResponse().getContentAsString();
        String id = JsonPath.read(listed, "$[0].expenseId");
        send(HttpMethod.GET, "/expenses?id=" + id, null, alice).andExpect(status().isOk()).andExpect(jsonPath("$.name").value("Dinner"));
        send(HttpMethod.GET, "/expenses?id=" + id, null, bob).andExpect(status().isForbidden());
        send(HttpMethod.GET, "/expenses?id=missing", null, alice).andExpect(status().isNotFound());
    }

    @Test
    void invalidExpensesAreRejectedAndLeaveNothingBehind() throws Exception {
        Account alice = account(), outsider = account();
        String group = group(alice);

        expense(alice, "0", alice.id, group, alice.id).andExpect(status().isBadRequest());
        expense(alice, "1.001", alice.id, group, alice.id).andExpect(status().isBadRequest());
        expense(alice, "10.00", alice.id, group).andExpect(status().isBadRequest());
        expense(alice, "10.00", alice.id, group, alice.id, alice.id).andExpect(status().isBadRequest());
        expense(alice, "10.00", alice.id, group, alice.id, outsider.id).andExpect(status().isBadRequest());
        send(HttpMethod.POST, "/expenses", "{\"name\":\"x\",\"amount\":1,\"paidBy\":\"" + alice.id + "\",\"userIds\":[\"" + alice.id + "\"]}", alice)
                .andExpect(status().isBadRequest()); // expenseType is missing

        assertEquals(0, jdbc.queryForObject("select count(*) from expenses where group_id = ?", Integer.class, group));
    }

    @Test
    void aPersonalExpenseMustInvolveTheCaller() throws Exception {
        Account alice = account(), bob = account(), mallory = account();
        expense(mallory, "500.00", alice.id, null, alice.id, bob.id).andExpect(status().isForbidden());
        expense(alice, "20.00", alice.id, null, alice.id, bob.id).andExpect(status().isCreated());
    }

    // ---- helpers

    private Account account() throws Exception {
        String email = UUID.randomUUID() + "@example.com";
        register(email);
        var result = login(email, PASSWORD).andReturn();
        return new Account(JsonPath.read(result.getResponse().getContentAsString(), "$.user.id"), email,
                (MockHttpSession) result.getRequest().getSession());
    }

    private ResultActions register(String email) throws Exception {
        return send(HttpMethod.POST, "/user", """
                {"firstName":"Test","lastName":"User","email":"%s","phoneNumber":"123","password":"%s"}""".formatted(email, PASSWORD), null);
    }

    private ResultActions login(String email, String password) throws Exception {
        return send(HttpMethod.POST, "/user/login", "{\"email\":\"" + email + "\",\"password\":\"" + password + "\"}", null);
    }

    private String group(Account creator) throws Exception {
        String name = UUID.randomUUID().toString();
        send(HttpMethod.POST, "/groups", "{\"name\":\"" + name + "\"}", creator).andExpect(status().isCreated());
        return jdbc.queryForObject("select id from groups where name = ?", String.class, name);
    }

    private void join(Account member, String group, Account joiner) throws Exception {
        String code = JsonPath.read(send(HttpMethod.GET, "/groups/" + group, null, member)
                .andReturn().getResponse().getContentAsString(), "$.groupCode");
        send(HttpMethod.PUT, "/groups/joinGroup", "{\"groupCode\":\"" + code + "\"}", joiner).andExpect(status().is2xxSuccessful());
    }

    private ResultActions expense(Account caller, String amount, String paidBy, String group, String... userIds) throws Exception {
        return send(HttpMethod.POST, "/expenses", """
                {"expenseType":"%s","name":"Dinner","amount":%s,"paidBy":"%s","groupId":%s,"userIds":[%s]}""".formatted(
                group == null ? "NON_GROUP" : "GROUP", amount, paidBy, group == null ? "null" : "\"" + group + "\"",
                String.join(",", java.util.Arrays.stream(userIds).map(id -> "\"" + id + "\"").toList())), caller);
    }

    private ResultActions send(HttpMethod method, String path, String json, Account as) throws Exception {
        MockHttpServletRequestBuilder builder = request(method, path);
        if (json != null) builder.contentType(MediaType.APPLICATION_JSON).content(json);
        if (as != null) builder.session(as.session);
        return mvc.perform(builder);
    }
}

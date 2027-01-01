package com.skills.ai.patterns.chain;

import org.springframework.stereotype.Component;

import java.util.regex.Pattern;

/** Replaces payment card numbers, with or without spaces or dashes, before the text goes to a model. */
@Component
public class PiiRedactionSecurityFilter extends PromptSecurityFilter {

    private static final Pattern CARD_LIKE = Pattern.compile("\\b\\d(?:[ -]?\\d){12,18}\\b");

    @Override
    public FilterResult process(String prompt) {
        return checkNext(prompt == null ? "" : CARD_LIKE.matcher(prompt).replaceAll(
                m -> passesLuhn(m.group()) ? "[REDACTED_CARD_NUMBER]" : m.group()));
    }

    private static boolean passesLuhn(String text) {
        String digits = text.replaceAll("\\D", "");
        int sum = 0;
        for (int i = 0; i < digits.length(); i++) {
            int d = digits.charAt(digits.length() - 1 - i) - '0';
            if (i % 2 == 1 && (d *= 2) > 9) d -= 9;
            sum += d;
        }
        return sum % 10 == 0;
    }
}

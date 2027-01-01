package com.skills.ai.ticket;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.MessageDigest;
import java.util.HexFormat;

/** Signs ticket QR codes with HMAC-SHA256. The key comes from the environment; the service will not start without it. */
@Service
public class HmacTicketSignatureService implements TicketSignatureService {

    private static final String ALGORITHM = "HmacSHA256";
    private final SecretKeySpec key;

    public HmacTicketSignatureService(@Value("${cinemind.ticket.hmac-secret:}") String secret) {
        if (secret.length() < 32) {
            throw new IllegalStateException("Set TICKET_HMAC_SECRET to at least 32 characters (openssl rand -hex 32).");
        }
        this.key = new SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8), ALGORITHM);
    }

    @Override
    public String sign(String payload) {
        try {
            Mac mac = Mac.getInstance(ALGORITHM);
            mac.init(key);
            return HexFormat.of().formatHex(mac.doFinal(payload.getBytes(StandardCharsets.UTF_8)));
        } catch (GeneralSecurityException e) {
            throw new IllegalStateException("Cannot sign tickets", e);
        }
    }

    @Override
    public boolean verify(String payload, String signature) {
        return payload != null && signature != null && MessageDigest.isEqual(
                sign(payload).getBytes(StandardCharsets.UTF_8), signature.getBytes(StandardCharsets.UTF_8));
    }
}

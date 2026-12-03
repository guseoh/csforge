package com.guseoh.csforge.security.api;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;

import org.junit.jupiter.api.Test;

/** 허용되지 않은 계정의 세션 응답이 원문 이메일 없이 마스킹된 계정만 알려 주는지 검증한다. */
class AuthSessionResponseTest {

    @Test
    void deniedSessionShowsOnlyTheFirstCharacterAndDomain() {
        AuthSessionResponse response = AuthSessionResponse.denied("someone@gmail.com");

        assertFalse(response.authenticated());
        assertNull(response.email());
        assertEquals("s••••@gmail.com", response.deniedAccount());
    }

    @Test
    void masksUnusualAddressesWithoutThrowing() {
        assertEquals("알 수 없는 계정", AuthSessionResponse.maskEmail(null));
        assertEquals("x••••", AuthSessionResponse.maskEmail("xyz"));
        assertEquals("@••••", AuthSessionResponse.maskEmail("@host"));
    }

    @Test
    void ownerAndAnonymousSessionsHaveNoDeniedAccount() {
        assertNull(AuthSessionResponse.owner("owner@example.com").deniedAccount());
        assertNull(AuthSessionResponse.anonymous().deniedAccount());
        assertNull(AuthSessionResponse.local().deniedAccount());
    }
}

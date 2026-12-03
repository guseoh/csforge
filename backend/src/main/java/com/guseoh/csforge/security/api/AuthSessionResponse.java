package com.guseoh.csforge.security.api;

/**
 * 현재 인증 모드와 세션의 최소 표시 정보를 담는 응답이다.
 *
 * @param deniedAccount 로그인은 했지만 허용 계정이 아닐 때 어떤 계정이 거부됐는지 알려 주는 마스킹된 이메일, 그 외에는 null
 */
public record AuthSessionResponse(boolean authenticated, String mode, String email, String deniedAccount) {

    static AuthSessionResponse local() {
        return new AuthSessionResponse(true, "LOCAL", null, null);
    }

    static AuthSessionResponse owner(String email) {
        return new AuthSessionResponse(true, "CLOUD", email, null);
    }

    static AuthSessionResponse anonymous() {
        return new AuthSessionResponse(false, "CLOUD", null, null);
    }

    static AuthSessionResponse denied(String email) {
        return new AuthSessionResponse(false, "CLOUD", null, maskEmail(email));
    }

    /** 본인 확인에 충분한 첫 글자와 도메인만 남긴다. 원문 이메일은 허용 계정이 아닌 세션에 다시 내려보내지 않는다. */
    static String maskEmail(String email) {
        if (email == null || email.isBlank()) {
            return "알 수 없는 계정";
        }
        int at = email.indexOf('@');
        if (at <= 0) {
            return email.charAt(0) + "••••";
        }
        return email.charAt(0) + "••••" + email.substring(at);
    }
}

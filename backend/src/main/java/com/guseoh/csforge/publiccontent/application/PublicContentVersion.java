package com.guseoh.csforge.publiccontent.application;

import java.util.UUID;

/** 한 PostgreSQL 스냅샷에서 관측한 공개 콘텐츠 버전이다. */
public record PublicContentVersion(UUID generation, long revision) {
}

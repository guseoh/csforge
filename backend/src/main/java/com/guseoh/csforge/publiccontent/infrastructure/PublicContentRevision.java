package com.guseoh.csforge.publiccontent.infrastructure;

import java.util.UUID;

import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import lombok.AccessLevel;
import lombok.NoArgsConstructor;
import org.hibernate.annotations.Immutable;

/** PostgreSQL이 공개 콘텐츠와 함께 갱신하는 단일 Revision을 조회한다. */
@Entity
@Immutable
@Table(name = "public_content_revision")
@NoArgsConstructor(access = AccessLevel.PROTECTED)
class PublicContentRevision {

    @Id
    private Short id;
    private UUID generation;
    private long revision;
}

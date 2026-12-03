package com.guseoh.csforge.importcontent.application;

/** 파서가 정규화한 서술형·시나리오 채점 기준 항목이다. */
public record NormalizedRubricItem(String key, String point, boolean required, int displayOrder) { }

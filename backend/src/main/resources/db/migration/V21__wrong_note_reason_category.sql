ALTER TABLE wrong_note
    ADD COLUMN IF NOT EXISTS reason_category VARCHAR(32);

ALTER TABLE wrong_note
    DROP CONSTRAINT IF EXISTS wrong_note_reason_category_ck;

ALTER TABLE wrong_note
    ADD CONSTRAINT wrong_note_reason_category_ck CHECK (
        reason_category IS NULL OR reason_category IN (
            'CONCEPT_GAP', 'TERM_CONFUSION', 'MISSED_CONDITION', 'MISTAKE'
        )
    );

CREATE INDEX IF NOT EXISTS wrong_note_reason_category_idx
    ON wrong_note (reason_category)
    WHERE reason_category IS NOT NULL;

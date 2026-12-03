ALTER TABLE question DROP CONSTRAINT IF EXISTS question_difficulty_ck;

UPDATE question
SET difficulty = CASE difficulty
    WHEN 'EASY' THEN 'LEVEL_2'
    WHEN 'MEDIUM' THEN 'LEVEL_3'
    WHEN 'HARD' THEN 'LEVEL_5'
    ELSE difficulty
END
WHERE difficulty IN ('EASY', 'MEDIUM', 'HARD');

ALTER TABLE question
    ADD CONSTRAINT question_difficulty_ck CHECK (difficulty IN (
        'LEVEL_1', 'LEVEL_2', 'LEVEL_3', 'LEVEL_4', 'LEVEL_5'
    ));

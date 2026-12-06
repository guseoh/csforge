CREATE TABLE public_content_revision (
    id SMALLINT PRIMARY KEY CHECK (id = 1),
    generation UUID NOT NULL DEFAULT gen_random_uuid(),
    revision BIGINT NOT NULL DEFAULT 0 CHECK (revision >= 0)
);

INSERT INTO public_content_revision (id) VALUES (1);

CREATE FUNCTION advance_public_content_revision() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
BEGIN
    UPDATE public.public_content_revision SET revision = revision + 1 WHERE id = 1;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'The public content revision singleton is missing';
    END IF;
    RETURN NULL;
END;
$$;

-- Canonical DML and the revision commit together, including writes outside Hibernate.
-- Unprojected timestamps and Topic content keys do not invalidate the three cacheable representations.
CREATE TRIGGER learning_area_public_revision
AFTER INSERT OR DELETE ON learning_area FOR EACH ROW EXECUTE FUNCTION advance_public_content_revision();
CREATE TRIGGER learning_area_public_revision_update
AFTER UPDATE ON learning_area FOR EACH ROW
WHEN (ROW(OLD.id, OLD.slug, OLD.name, OLD.description, OLD.display_order, OLD.active)
    IS DISTINCT FROM ROW(NEW.id, NEW.slug, NEW.name, NEW.description, NEW.display_order, NEW.active))
EXECUTE FUNCTION advance_public_content_revision();

CREATE TRIGGER topic_public_revision
AFTER INSERT OR DELETE ON topic FOR EACH ROW EXECUTE FUNCTION advance_public_content_revision();
CREATE TRIGGER topic_public_revision_update
AFTER UPDATE ON topic FOR EACH ROW
WHEN (ROW(OLD.id, OLD.learning_area_id, OLD.slug, OLD.title, OLD.description, OLD.display_order, OLD.active)
    IS DISTINCT FROM ROW(NEW.id, NEW.learning_area_id, NEW.slug, NEW.title, NEW.description, NEW.display_order, NEW.active))
EXECUTE FUNCTION advance_public_content_revision();

CREATE TRIGGER concept_public_revision
AFTER INSERT OR DELETE ON concept FOR EACH ROW EXECUTE FUNCTION advance_public_content_revision();
CREATE TRIGGER concept_public_revision_update
AFTER UPDATE ON concept FOR EACH ROW
WHEN (ROW(OLD.id, OLD.topic_id, OLD.content_key, OLD.slug, OLD.title, OLD.summary, OLD.content_markdown,
        OLD.level, OLD.status, OLD.display_order)
    IS DISTINCT FROM ROW(NEW.id, NEW.topic_id, NEW.content_key, NEW.slug, NEW.title, NEW.summary, NEW.content_markdown,
        NEW.level, NEW.status, NEW.display_order))
EXECUTE FUNCTION advance_public_content_revision();

CREATE TRIGGER reference_public_revision
AFTER INSERT OR DELETE ON reference FOR EACH ROW EXECUTE FUNCTION advance_public_content_revision();
CREATE TRIGGER reference_public_revision_update
AFTER UPDATE ON reference FOR EACH ROW
WHEN (ROW(OLD.id, OLD.url, OLD.title, OLD.reference_type, OLD.language_code, OLD.depth, OLD.recommendation)
    IS DISTINCT FROM ROW(NEW.id, NEW.url, NEW.title, NEW.reference_type, NEW.language_code, NEW.depth, NEW.recommendation))
EXECUTE FUNCTION advance_public_content_revision();

CREATE TRIGGER concept_reference_public_revision
AFTER INSERT OR DELETE ON concept_reference FOR EACH ROW EXECUTE FUNCTION advance_public_content_revision();
CREATE TRIGGER concept_reference_public_revision_update
AFTER UPDATE ON concept_reference FOR EACH ROW
WHEN (OLD.* IS DISTINCT FROM NEW.*)
EXECUTE FUNCTION advance_public_content_revision();

CREATE TRIGGER learning_area_public_revision_truncate
AFTER TRUNCATE ON learning_area EXECUTE FUNCTION advance_public_content_revision();
CREATE TRIGGER topic_public_revision_truncate
AFTER TRUNCATE ON topic EXECUTE FUNCTION advance_public_content_revision();
CREATE TRIGGER concept_public_revision_truncate
AFTER TRUNCATE ON concept EXECUTE FUNCTION advance_public_content_revision();
CREATE TRIGGER reference_public_revision_truncate
AFTER TRUNCATE ON reference EXECUTE FUNCTION advance_public_content_revision();
CREATE TRIGGER concept_reference_public_revision_truncate
AFTER TRUNCATE ON concept_reference EXECUTE FUNCTION advance_public_content_revision();

-- The restricted Content Sync role can fire installed triggers without direct revision or function access.
REVOKE EXECUTE ON FUNCTION advance_public_content_revision() FROM PUBLIC;

ALTER TABLE "operator_role_events" ADD CONSTRAINT "operator_role_actor_label_length" CHECK (char_length(trim("operator_role_events"."actor_label")) BETWEEN 1 AND 200);
--> statement-breakpoint
CREATE FUNCTION audit_operator_role_assignment() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  actor_id text;
  actor_label text;
BEGIN
  IF TG_OP = 'UPDATE' THEN
    RAISE EXCEPTION 'operator roles must be changed through audited grant/revoke operations' USING ERRCODE = '42501';
  END IF;
  actor_id := nullif(current_setting('tradeloop.operator_actor_id', true), '');
  actor_label := nullif(trim(current_setting('tradeloop.operator_actor_label', true)), '');
  IF actor_label IS NULL OR char_length(actor_label) > 200 THEN
    RAISE EXCEPTION 'operator role changes require an audit actor label' USING ERRCODE = '42501';
  END IF;

  IF TG_OP = 'INSERT' THEN
    IF actor_id IS NULL THEN
      IF (SELECT count(*) FROM "user_roles" r WHERE r."role" = 'operator') <> 1 THEN
        RAISE EXCEPTION 'unattributed operator grants are allowed only for initial bootstrap' USING ERRCODE = '42501';
      END IF;
    ELSIF NOT EXISTS (
      SELECT 1 FROM "user_roles" r WHERE r."user_id" = actor_id AND r."role" = 'operator'
    ) THEN
      RAISE EXCEPTION 'operator role grants require an active operator actor' USING ERRCODE = '42501';
    END IF;
    INSERT INTO "operator_role_events" ("target_user_id", "actor_user_id", "actor_label", "action")
    VALUES (NEW."user_id", actor_id, actor_label, 'granted');
    RETURN NEW;
  END IF;

  IF actor_id IS NULL OR actor_id = OLD."user_id" THEN
    RAISE EXCEPTION 'another active operator must revoke this role' USING ERRCODE = '42501';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM "user_roles" r WHERE r."user_id" = actor_id AND r."role" = 'operator'
  ) THEN
    RAISE EXCEPTION 'operator role revocations require an active operator actor' USING ERRCODE = '42501';
  END IF;
  IF (SELECT count(*) FROM "user_roles" r WHERE r."role" = 'operator') < 1 THEN
    RAISE EXCEPTION 'the last operator role cannot be revoked' USING ERRCODE = '23514';
  END IF;
  INSERT INTO "operator_role_events" ("target_user_id", "actor_user_id", "actor_label", "action")
  VALUES (OLD."user_id", actor_id, actor_label, 'revoked');
  RETURN OLD;
END;
$$;--> statement-breakpoint
CREATE TRIGGER user_roles_audit_insert_delete AFTER INSERT OR DELETE ON "user_roles" FOR EACH ROW EXECUTE FUNCTION audit_operator_role_assignment();--> statement-breakpoint
CREATE TRIGGER user_roles_protect_update BEFORE UPDATE ON "user_roles" FOR EACH ROW EXECUTE FUNCTION audit_operator_role_assignment();

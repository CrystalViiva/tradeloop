CREATE TYPE "public"."operator_role_action" AS ENUM('granted', 'revoked');--> statement-breakpoint
CREATE TABLE "operator_role_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"target_user_id" text NOT NULL,
	"actor_user_id" text,
	"actor_label" text NOT NULL,
	"action" "operator_role_action" NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "user_roles" DROP CONSTRAINT "user_roles_granted_by_user_id_fk";
--> statement-breakpoint
ALTER TABLE "verification_events" DROP CONSTRAINT "verification_events_business_id_businesses_id_fk";
--> statement-breakpoint
DELETE FROM "user_roles" WHERE "role" IN ('buyer', 'supplier');
--> statement-breakpoint
ALTER TABLE "user_roles" ALTER COLUMN "role" SET DATA TYPE text;--> statement-breakpoint
DROP TYPE "public"."platform_role";--> statement-breakpoint
CREATE TYPE "public"."platform_role" AS ENUM('operator');--> statement-breakpoint
ALTER TABLE "user_roles" ALTER COLUMN "role" SET DATA TYPE "public"."platform_role" USING "role"::"public"."platform_role";--> statement-breakpoint
ALTER TABLE "operator_role_events" ADD CONSTRAINT "operator_role_events_target_user_id_user_id_fk" FOREIGN KEY ("target_user_id") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "operator_role_events" ADD CONSTRAINT "operator_role_events_actor_user_id_user_id_fk" FOREIGN KEY ("actor_user_id") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "operator_role_events_target_user_id_idx" ON "operator_role_events" USING btree ("target_user_id");--> statement-breakpoint
ALTER TABLE "verification_events" ADD CONSTRAINT "verification_events_business_id_businesses_id_fk" FOREIGN KEY ("business_id") REFERENCES "public"."businesses"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
INSERT INTO "operator_role_events" ("target_user_id", "actor_user_id", "actor_label", "action")
SELECT "user_id", "granted_by",
  CASE WHEN "granted_by" IS NULL THEN 'legacy operator grant; actor unavailable' ELSE 'legacy operator grant; actor referenced by granted_by' END,
  'granted'
FROM "user_roles" WHERE "role" = 'operator';--> statement-breakpoint
ALTER TABLE "user_roles" DROP COLUMN "granted_by";--> statement-breakpoint
ALTER TABLE "verification_events" ADD CONSTRAINT "verification_event_transition_valid" CHECK ((
    ("verification_events"."from_status" IN ('unsubmitted', 'rejected') AND "verification_events"."to_status" = 'pending') OR
    ("verification_events"."from_status" = 'pending' AND "verification_events"."to_status" IN ('verified', 'rejected'))
  ));--> statement-breakpoint
ALTER TABLE "verification_events" ADD CONSTRAINT "verification_rejection_note_required" CHECK ("verification_events"."to_status" <> 'rejected' OR ("verification_events"."note" IS NOT NULL AND char_length(trim("verification_events"."note")) >= 5));
--> statement-breakpoint
CREATE FUNCTION prevent_audit_event_mutation() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION '% is immutable', TG_TABLE_NAME USING ERRCODE = '55000';
END;
$$;--> statement-breakpoint
CREATE FUNCTION enforce_verification_event() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM "businesses" b
    WHERE b."id" = NEW."business_id" AND b."verification_status" = NEW."to_status"
  ) THEN
    RAISE EXCEPTION 'verification event must match the current business status' USING ERRCODE = '23514';
  END IF;
  IF NEW."to_status" = 'pending' AND NOT EXISTS (
    SELECT 1 FROM "business_memberships" m
    WHERE m."business_id" = NEW."business_id" AND m."user_id" = NEW."actor_id" AND m."role" IN ('owner', 'admin')
  ) THEN
    RAISE EXCEPTION 'verification submission actor must own or administer the business' USING ERRCODE = '42501';
  END IF;
  IF NEW."from_status" = 'pending' AND NOT EXISTS (
    SELECT 1 FROM "user_roles" r WHERE r."user_id" = NEW."actor_id" AND r."role" = 'operator'
  ) THEN
    RAISE EXCEPTION 'verification decision actor must be an operator' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE FUNCTION enforce_operator_role_event() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW."action" = 'granted' AND NOT EXISTS (
    SELECT 1 FROM "user_roles" r WHERE r."user_id" = NEW."target_user_id" AND r."role" = 'operator'
  ) THEN
    RAISE EXCEPTION 'operator grant event requires the role to exist' USING ERRCODE = '23514';
  END IF;
  IF NEW."action" = 'revoked' AND EXISTS (
    SELECT 1 FROM "user_roles" r WHERE r."user_id" = NEW."target_user_id" AND r."role" = 'operator'
  ) THEN
    RAISE EXCEPTION 'operator revocation event requires the role to be absent' USING ERRCODE = '23514';
  END IF;
  IF NEW."actor_user_id" IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM "user_roles" r WHERE r."user_id" = NEW."actor_user_id" AND r."role" = 'operator'
  ) THEN
    RAISE EXCEPTION 'operator role changes require an active operator actor' USING ERRCODE = '42501';
  END IF;
  IF NEW."actor_user_id" IS NULL AND (
    NEW."action" <> 'granted' OR (SELECT count(*) FROM "user_roles" r WHERE r."role" = 'operator') <> 1
  ) THEN
    RAISE EXCEPTION 'unattributed operator events are allowed only for initial bootstrap' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER verification_events_immutable BEFORE UPDATE OR DELETE ON "verification_events" FOR EACH ROW EXECUTE FUNCTION prevent_audit_event_mutation();--> statement-breakpoint
CREATE TRIGGER operator_role_events_immutable BEFORE UPDATE OR DELETE ON "operator_role_events" FOR EACH ROW EXECUTE FUNCTION prevent_audit_event_mutation();--> statement-breakpoint
CREATE TRIGGER verification_events_validate_insert BEFORE INSERT ON "verification_events" FOR EACH ROW EXECUTE FUNCTION enforce_verification_event();--> statement-breakpoint
CREATE TRIGGER operator_role_events_validate_insert BEFORE INSERT ON "operator_role_events" FOR EACH ROW EXECUTE FUNCTION enforce_operator_role_event();

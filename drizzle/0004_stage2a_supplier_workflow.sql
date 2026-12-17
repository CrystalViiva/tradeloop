CREATE TYPE "public"."supplier_application_event_type" AS ENUM('submitted', 'resubmitted', 'information_requested', 'approved', 'rejected', 'profile_updated');--> statement-breakpoint
CREATE TYPE "public"."supplier_application_status" AS ENUM('pending', 'action_required', 'approved', 'rejected');--> statement-breakpoint
CREATE TABLE "supplier_application_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"application_id" uuid NOT NULL,
	"business_id" uuid NOT NULL,
	"actor_id" text NOT NULL,
	"event_type" "supplier_application_event_type" NOT NULL,
	"from_status" "supplier_application_status",
	"to_status" "supplier_application_status" NOT NULL,
	"reason" text,
	"details" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "supplier_application_rejection_reason_required" CHECK ("supplier_application_events"."event_type" NOT IN ('rejected', 'information_requested') OR ("supplier_application_events"."reason" IS NOT NULL AND char_length(trim("supplier_application_events"."reason")) >= 5))
);
--> statement-breakpoint
CREATE TABLE "supplier_applications" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"business_id" uuid NOT NULL,
	"revision" integer NOT NULL,
	"previous_application_id" uuid,
	"submitted_by" text NOT NULL,
	"status" "supplier_application_status" DEFAULT 'pending' NOT NULL,
	"description" text NOT NULL,
	"service_coverage" jsonb NOT NULL,
	"requested_categories" text[] NOT NULL,
	"fulfilment_capabilities" text[] NOT NULL,
	"evidence_declarations" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"submitted_at" timestamp with time zone DEFAULT now() NOT NULL,
	"reviewed_at" timestamp with time zone,
	"reviewed_by" text,
	"rejection_reason" text,
	CONSTRAINT "supplier_application_revision_positive" CHECK ("supplier_applications"."revision" > 0),
  CONSTRAINT "supplier_application_fields_consistent" CHECK ((
    "supplier_applications"."status" = 'pending' AND "supplier_applications"."reviewed_at" IS NULL AND "supplier_applications"."reviewed_by" IS NULL AND "supplier_applications"."rejection_reason" IS NULL
  ) OR (
    "supplier_applications"."status"::text = 'action_required' AND "supplier_applications"."reviewed_at" IS NOT NULL AND "supplier_applications"."reviewed_by" IS NOT NULL AND "supplier_applications"."rejection_reason" IS NULL
  ) OR (
    "supplier_applications"."status" = 'approved' AND "supplier_applications"."reviewed_at" IS NOT NULL AND "supplier_applications"."reviewed_by" IS NOT NULL AND "supplier_applications"."rejection_reason" IS NULL
  ) OR (
    "supplier_applications"."status" = 'rejected' AND "supplier_applications"."reviewed_at" IS NOT NULL AND "supplier_applications"."reviewed_by" IS NOT NULL AND "supplier_applications"."rejection_reason" IS NOT NULL AND char_length(trim("supplier_applications"."rejection_reason")) >= 5
  ))
);
--> statement-breakpoint
CREATE TABLE "supplier_profiles" (
	"business_id" uuid PRIMARY KEY NOT NULL,
	"application_id" uuid NOT NULL,
	"description" text NOT NULL,
	"service_coverage" jsonb NOT NULL,
	"fulfilment_capabilities" text[] NOT NULL,
	"activated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"activated_by" text NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "supplier_profiles_application_id_unique" UNIQUE("application_id")
);
--> statement-breakpoint
ALTER TABLE "supplier_application_events" ADD CONSTRAINT "supplier_application_events_application_id_supplier_applications_id_fk" FOREIGN KEY ("application_id") REFERENCES "public"."supplier_applications"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "supplier_application_events" ADD CONSTRAINT "supplier_application_events_business_id_businesses_id_fk" FOREIGN KEY ("business_id") REFERENCES "public"."businesses"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "supplier_application_events" ADD CONSTRAINT "supplier_application_events_actor_id_user_id_fk" FOREIGN KEY ("actor_id") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "supplier_applications" ADD CONSTRAINT "supplier_applications_business_id_businesses_id_fk" FOREIGN KEY ("business_id") REFERENCES "public"."businesses"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "supplier_applications" ADD CONSTRAINT "supplier_applications_previous_application_id_supplier_applications_id_fk" FOREIGN KEY ("previous_application_id") REFERENCES "public"."supplier_applications"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "supplier_applications" ADD CONSTRAINT "supplier_applications_submitted_by_user_id_fk" FOREIGN KEY ("submitted_by") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "supplier_applications" ADD CONSTRAINT "supplier_applications_reviewed_by_user_id_fk" FOREIGN KEY ("reviewed_by") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "supplier_profiles" ADD CONSTRAINT "supplier_profiles_business_id_businesses_id_fk" FOREIGN KEY ("business_id") REFERENCES "public"."businesses"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "supplier_profiles" ADD CONSTRAINT "supplier_profiles_application_id_supplier_applications_id_fk" FOREIGN KEY ("application_id") REFERENCES "public"."supplier_applications"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "supplier_profiles" ADD CONSTRAINT "supplier_profiles_activated_by_user_id_fk" FOREIGN KEY ("activated_by") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "supplier_application_events_application_created_idx" ON "supplier_application_events" USING btree ("application_id","created_at");--> statement-breakpoint
CREATE INDEX "supplier_application_events_business_created_idx" ON "supplier_application_events" USING btree ("business_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "supplier_applications_business_revision_uidx" ON "supplier_applications" USING btree ("business_id","revision");--> statement-breakpoint
CREATE UNIQUE INDEX "supplier_applications_previous_uidx" ON "supplier_applications" USING btree ("previous_application_id");--> statement-breakpoint
CREATE UNIQUE INDEX "supplier_applications_one_pending_per_business_uidx" ON "supplier_applications" USING btree ("business_id") WHERE "supplier_applications"."status" = 'pending';--> statement-breakpoint
CREATE INDEX "supplier_applications_status_submitted_idx" ON "supplier_applications" USING btree ("status","submitted_at");
--> statement-breakpoint
CREATE FUNCTION protect_supplier_application_snapshot() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW."status" <> 'pending' THEN
      RAISE EXCEPTION 'supplier applications must begin in pending review' USING ERRCODE = '55000';
    END IF;
    IF NOT EXISTS (
      SELECT 1 FROM "businesses" b
      JOIN "business_memberships" m ON m."business_id" = b."id"
      WHERE b."id" = NEW."business_id"
        AND b."verification_status" = 'verified'
        AND b."business_role" IN ('supplier', 'both')
        AND m."user_id" = NEW."submitted_by"
        AND m."role" IN ('owner', 'admin')
    ) THEN
      RAISE EXCEPTION 'supplier applications require a verified supplier business and owner/admin applicant' USING ERRCODE = '42501';
    END IF;
    RETURN NEW;
  END IF;
  IF NEW."business_id" IS DISTINCT FROM OLD."business_id"
    OR NEW."revision" IS DISTINCT FROM OLD."revision"
    OR NEW."previous_application_id" IS DISTINCT FROM OLD."previous_application_id"
    OR NEW."submitted_by" IS DISTINCT FROM OLD."submitted_by"
    OR NEW."description" IS DISTINCT FROM OLD."description"
    OR NEW."service_coverage" IS DISTINCT FROM OLD."service_coverage"
    OR NEW."requested_categories" IS DISTINCT FROM OLD."requested_categories"
    OR NEW."fulfilment_capabilities" IS DISTINCT FROM OLD."fulfilment_capabilities"
    OR NEW."evidence_declarations" IS DISTINCT FROM OLD."evidence_declarations"
    OR NEW."submitted_at" IS DISTINCT FROM OLD."submitted_at" THEN
    RAISE EXCEPTION 'supplier application submissions are immutable; create a new revision' USING ERRCODE = '55000';
  END IF;
  IF OLD."status" <> 'pending' OR NEW."status"::text NOT IN ('action_required', 'approved', 'rejected') THEN
    RAISE EXCEPTION 'supplier applications can only transition once from pending to a review decision or information request' USING ERRCODE = '55000';
  END IF;
  IF NEW."reviewed_by" IS NULL OR NEW."reviewed_by" = NEW."submitted_by" OR NOT EXISTS (
    SELECT 1 FROM "user_roles" r WHERE r."user_id" = NEW."reviewed_by" AND r."role" = 'operator'
  ) THEN
    RAISE EXCEPTION 'supplier application review requires a different active operator' USING ERRCODE = '42501';
  END IF;
  IF NEW."status" = 'approved' AND NOT EXISTS (
    SELECT 1 FROM "businesses" b
    WHERE b."id" = NEW."business_id" AND b."verification_status" = 'verified' AND b."business_role" IN ('supplier', 'both')
  ) THEN
    RAISE EXCEPTION 'only verified supplier-capable businesses may be activated' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER supplier_application_snapshot_protection BEFORE INSERT OR UPDATE ON "supplier_applications" FOR EACH ROW EXECUTE FUNCTION protect_supplier_application_snapshot();--> statement-breakpoint
CREATE FUNCTION protect_supplier_application_events() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'supplier application events are immutable' USING ERRCODE = '55000';
END;
$$;--> statement-breakpoint
CREATE TRIGGER supplier_application_events_immutable BEFORE UPDATE OR DELETE ON "supplier_application_events" FOR EACH ROW EXECUTE FUNCTION protect_supplier_application_events();--> statement-breakpoint
CREATE FUNCTION validate_supplier_application_event() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  app "supplier_applications"%ROWTYPE;
BEGIN
  SELECT * INTO app FROM "supplier_applications" WHERE "id" = NEW."application_id";
  IF NOT FOUND OR app."business_id" <> NEW."business_id" OR app."status" <> NEW."to_status" THEN
    RAISE EXCEPTION 'supplier application event does not match its application state' USING ERRCODE = '23514';
  END IF;
  IF NEW."event_type" IN ('submitted', 'resubmitted') THEN
    IF app."submitted_by" <> NEW."actor_id" OR NEW."to_status" <> 'pending' THEN
      RAISE EXCEPTION 'supplier submission history must identify its applicant' USING ERRCODE = '42501';
    END IF;
    IF NEW."event_type" = 'resubmitted' AND NOT EXISTS (
      SELECT 1 FROM "supplier_applications" previous
      WHERE previous."id" = app."previous_application_id"
        AND previous."business_id" = app."business_id"
        AND previous."status" = NEW."from_status"
        AND previous."status" IN ('action_required', 'rejected')
        AND (previous."status" <> 'action_required' OR char_length(trim(coalesce(NEW."details" ->> 'responseToRequest', ''))) >= 5)
    ) THEN
      RAISE EXCEPTION 'supplier resubmissions must follow an action request or rejection for the same business' USING ERRCODE = '23514';
    END IF;
  ELSIF NEW."event_type"::text = 'information_requested' THEN
    IF app."status"::text <> 'action_required' OR app."reviewed_by" <> NEW."actor_id"
      OR NEW."from_status" <> 'pending' OR NEW."reason" IS NULL OR char_length(trim(NEW."reason")) < 5
      OR NOT EXISTS (SELECT 1 FROM "user_roles" r WHERE r."user_id" = NEW."actor_id" AND r."role" = 'operator') THEN
      RAISE EXCEPTION 'information requests require a meaningful note from the reviewing operator' USING ERRCODE = '42501';
    END IF;
  ELSIF NEW."event_type" IN ('approved', 'rejected') THEN
    IF app."reviewed_by" <> NEW."actor_id" OR app."status"::text <> NEW."event_type"::text
      OR NEW."from_status" <> 'pending' OR app."submitted_by" = NEW."actor_id" THEN
      RAISE EXCEPTION 'supplier decision history must identify its operator' USING ERRCODE = '42501';
    END IF;
  ELSIF NEW."event_type" = 'profile_updated' THEN
    IF app."status" <> 'approved' OR NOT EXISTS (
      SELECT 1 FROM "business_memberships" m WHERE m."business_id" = NEW."business_id"
        AND m."user_id" = NEW."actor_id" AND m."role" IN ('owner', 'admin')
    ) THEN
      RAISE EXCEPTION 'supplier profile changes require an owner/admin on an approved supplier' USING ERRCODE = '42501';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER supplier_application_event_validation BEFORE INSERT ON "supplier_application_events" FOR EACH ROW EXECUTE FUNCTION validate_supplier_application_event();--> statement-breakpoint
CREATE FUNCTION validate_supplier_profile_activation() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM "supplier_applications" a
    JOIN "businesses" b ON b."id" = a."business_id"
    JOIN "user_roles" r ON r."user_id" = NEW."activated_by" AND r."role" = 'operator'
    WHERE a."id" = NEW."application_id" AND a."business_id" = NEW."business_id"
      AND a."status" = 'approved' AND a."reviewed_by" = NEW."activated_by" AND a."submitted_by" <> NEW."activated_by"
        AND b."verification_status" = 'verified' AND b."business_role" IN ('supplier', 'both')
  ) THEN
    RAISE EXCEPTION 'supplier profiles require an approved application for the same business' USING ERRCODE = '42501';
  END IF;
  IF TG_OP = 'UPDATE' AND (NEW."business_id" IS DISTINCT FROM OLD."business_id"
    OR NEW."application_id" IS DISTINCT FROM OLD."application_id"
    OR NEW."activated_at" IS DISTINCT FROM OLD."activated_at"
    OR NEW."activated_by" IS DISTINCT FROM OLD."activated_by") THEN
    RAISE EXCEPTION 'supplier activation identity is immutable' USING ERRCODE = '55000';
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER supplier_profile_validation BEFORE INSERT OR UPDATE ON "supplier_profiles" FOR EACH ROW EXECUTE FUNCTION validate_supplier_profile_activation();--> statement-breakpoint

CREATE TYPE "public"."supplier_catalog_term_event_type" AS ENUM('created', 'deactivated', 'reactivated');--> statement-breakpoint
CREATE TYPE "public"."supplier_catalog_term_kind" AS ENUM('category', 'unit', 'currency', 'pricing_basis');--> statement-breakpoint
CREATE TYPE "public"."supplier_product_event_type" AS ENUM('created', 'updated', 'published', 'archived');--> statement-breakpoint
CREATE TYPE "public"."supplier_product_status" AS ENUM('draft', 'published', 'archived');--> statement-breakpoint
CREATE TABLE "supplier_catalog_term_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"term_id" uuid NOT NULL,
	"actor_id" text NOT NULL,
	"event_type" "supplier_catalog_term_event_type" NOT NULL,
	"snapshot" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "supplier_catalog_terms" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"kind" "supplier_catalog_term_kind" NOT NULL,
	"code" text NOT NULL,
	"label" text NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"created_by" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "supplier_catalog_term_code_format" CHECK ("supplier_catalog_terms"."code" ~ '^[A-Z0-9][A-Z0-9_-]{0,39}$'),
	CONSTRAINT "supplier_catalog_term_label_length" CHECK (char_length(trim("supplier_catalog_terms"."label")) BETWEEN 1 AND 120)
);
--> statement-breakpoint
CREATE TABLE "supplier_product_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"product_id" uuid NOT NULL,
	"business_id" uuid NOT NULL,
	"actor_id" text NOT NULL,
	"event_type" "supplier_product_event_type" NOT NULL,
	"version" integer NOT NULL,
	"snapshot" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "supplier_product_price_versions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"product_id" uuid NOT NULL,
	"version" integer NOT NULL,
	"amount" numeric(20, 4) NOT NULL,
	"currency_term_id" uuid NOT NULL,
	"pricing_basis_term_id" uuid NOT NULL,
	"recorded_by" text NOT NULL,
	"recorded_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "supplier_product_price_amount_nonnegative" CHECK ("supplier_product_price_versions"."amount" >= 0),
	CONSTRAINT "supplier_product_price_version_positive" CHECK ("supplier_product_price_versions"."version" > 0)
);
--> statement-breakpoint
CREATE TABLE "supplier_products" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"business_id" uuid NOT NULL,
	"category_term_id" uuid NOT NULL,
	"name" text NOT NULL,
	"description" text NOT NULL,
	"unit_term_id" uuid NOT NULL,
	"minimum_order_quantity" integer NOT NULL,
	"price_amount" numeric(20, 4) NOT NULL,
	"currency_term_id" uuid NOT NULL,
	"pricing_basis_term_id" uuid NOT NULL,
	"declared_availability" text NOT NULL,
	"availability_updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"status" "supplier_product_status" DEFAULT 'draft' NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"price_version" integer DEFAULT 1 NOT NULL,
	"created_by" text NOT NULL,
	"updated_by" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"published_at" timestamp with time zone,
	"archived_at" timestamp with time zone,
	CONSTRAINT "supplier_product_name_length" CHECK (char_length(trim("supplier_products"."name")) BETWEEN 2 AND 160),
	CONSTRAINT "supplier_product_description_length" CHECK (char_length(trim("supplier_products"."description")) BETWEEN 10 AND 3000),
	CONSTRAINT "supplier_product_moq_positive" CHECK ("supplier_products"."minimum_order_quantity" > 0),
	CONSTRAINT "supplier_product_price_nonnegative" CHECK ("supplier_products"."price_amount" >= 0),
	CONSTRAINT "supplier_product_declared_availability_length" CHECK (char_length(trim("supplier_products"."declared_availability")) BETWEEN 2 AND 500),
	CONSTRAINT "supplier_product_version_positive" CHECK ("supplier_products"."version" > 0 AND "supplier_products"."price_version" > 0),
	CONSTRAINT "supplier_product_lifecycle_fields" CHECK ((
    ("supplier_products"."status" = 'draft' AND "supplier_products"."archived_at" IS NULL) OR
    ("supplier_products"."status" = 'published' AND "supplier_products"."published_at" IS NOT NULL AND "supplier_products"."archived_at" IS NULL) OR
    ("supplier_products"."status" = 'archived' AND "supplier_products"."archived_at" IS NOT NULL)
  ))
);
--> statement-breakpoint
ALTER TABLE "supplier_catalog_term_events" ADD CONSTRAINT "supplier_catalog_term_events_term_id_supplier_catalog_terms_id_fk" FOREIGN KEY ("term_id") REFERENCES "public"."supplier_catalog_terms"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "supplier_catalog_term_events" ADD CONSTRAINT "supplier_catalog_term_events_actor_id_user_id_fk" FOREIGN KEY ("actor_id") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "supplier_catalog_terms" ADD CONSTRAINT "supplier_catalog_terms_created_by_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "supplier_product_events" ADD CONSTRAINT "supplier_product_events_product_id_supplier_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."supplier_products"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "supplier_product_events" ADD CONSTRAINT "supplier_product_events_business_id_businesses_id_fk" FOREIGN KEY ("business_id") REFERENCES "public"."businesses"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "supplier_product_events" ADD CONSTRAINT "supplier_product_events_actor_id_user_id_fk" FOREIGN KEY ("actor_id") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "supplier_product_price_versions" ADD CONSTRAINT "supplier_product_price_versions_product_id_supplier_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."supplier_products"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "supplier_product_price_versions" ADD CONSTRAINT "supplier_product_price_versions_currency_term_id_supplier_catalog_terms_id_fk" FOREIGN KEY ("currency_term_id") REFERENCES "public"."supplier_catalog_terms"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "supplier_product_price_versions" ADD CONSTRAINT "supplier_product_price_versions_pricing_basis_term_id_supplier_catalog_terms_id_fk" FOREIGN KEY ("pricing_basis_term_id") REFERENCES "public"."supplier_catalog_terms"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "supplier_product_price_versions" ADD CONSTRAINT "supplier_product_price_versions_recorded_by_user_id_fk" FOREIGN KEY ("recorded_by") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "supplier_products" ADD CONSTRAINT "supplier_products_business_id_businesses_id_fk" FOREIGN KEY ("business_id") REFERENCES "public"."businesses"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "supplier_products" ADD CONSTRAINT "supplier_products_category_term_id_supplier_catalog_terms_id_fk" FOREIGN KEY ("category_term_id") REFERENCES "public"."supplier_catalog_terms"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "supplier_products" ADD CONSTRAINT "supplier_products_unit_term_id_supplier_catalog_terms_id_fk" FOREIGN KEY ("unit_term_id") REFERENCES "public"."supplier_catalog_terms"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "supplier_products" ADD CONSTRAINT "supplier_products_currency_term_id_supplier_catalog_terms_id_fk" FOREIGN KEY ("currency_term_id") REFERENCES "public"."supplier_catalog_terms"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "supplier_products" ADD CONSTRAINT "supplier_products_pricing_basis_term_id_supplier_catalog_terms_id_fk" FOREIGN KEY ("pricing_basis_term_id") REFERENCES "public"."supplier_catalog_terms"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "supplier_products" ADD CONSTRAINT "supplier_products_created_by_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "supplier_products" ADD CONSTRAINT "supplier_products_updated_by_user_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "supplier_catalog_term_events_term_created_idx" ON "supplier_catalog_term_events" USING btree ("term_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "supplier_catalog_terms_kind_code_uidx" ON "supplier_catalog_terms" USING btree ("kind","code");--> statement-breakpoint
CREATE INDEX "supplier_catalog_terms_kind_active_idx" ON "supplier_catalog_terms" USING btree ("kind","active","label");--> statement-breakpoint
CREATE INDEX "supplier_product_events_product_created_idx" ON "supplier_product_events" USING btree ("product_id","created_at");--> statement-breakpoint
CREATE INDEX "supplier_product_events_business_created_idx" ON "supplier_product_events" USING btree ("business_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "supplier_product_price_versions_product_version_uidx" ON "supplier_product_price_versions" USING btree ("product_id","version");--> statement-breakpoint
CREATE INDEX "supplier_products_business_status_updated_idx" ON "supplier_products" USING btree ("business_id","status","updated_at");--> statement-breakpoint
CREATE INDEX "supplier_products_public_category_name_idx" ON "supplier_products" USING btree ("status","category_term_id","name");
--> statement-breakpoint
CREATE FUNCTION protect_supplier_catalog_term() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'catalogue terms are retained; deactivate terms instead' USING ERRCODE = '55000';
  END IF;
  IF TG_OP = 'INSERT' THEN
    IF NOT EXISTS (SELECT 1 FROM "user_roles" WHERE "user_id" = NEW."created_by" AND "role" = 'operator') THEN
      RAISE EXCEPTION 'catalogue terms require an active operator' USING ERRCODE = '42501';
    END IF;
    IF NEW."kind" = 'currency' AND NEW."code" !~ '^[A-Z]{3}$' THEN
      RAISE EXCEPTION 'currency term codes must be three uppercase letters' USING ERRCODE = '23514';
    END IF;
    RETURN NEW;
  END IF;
  IF NEW."id" IS DISTINCT FROM OLD."id" OR NEW."kind" IS DISTINCT FROM OLD."kind"
    OR NEW."code" IS DISTINCT FROM OLD."code" OR NEW."label" IS DISTINCT FROM OLD."label"
    OR NEW."created_by" IS DISTINCT FROM OLD."created_by" OR NEW."created_at" IS DISTINCT FROM OLD."created_at" THEN
    RAISE EXCEPTION 'catalogue term identity and label are immutable; add a new term instead' USING ERRCODE = '55000';
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER supplier_catalog_term_protection BEFORE INSERT OR UPDATE OR DELETE ON "supplier_catalog_terms" FOR EACH ROW EXECUTE FUNCTION protect_supplier_catalog_term();--> statement-breakpoint
CREATE FUNCTION validate_supplier_catalog_term_event() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  term_row "supplier_catalog_terms"%ROWTYPE;
BEGIN
  SELECT * INTO term_row FROM "supplier_catalog_terms" WHERE "id" = NEW."term_id";
  IF NOT FOUND OR NOT EXISTS (SELECT 1 FROM "user_roles" WHERE "user_id" = NEW."actor_id" AND "role" = 'operator') THEN
    RAISE EXCEPTION 'catalogue term history requires an active operator and existing term' USING ERRCODE = '42501';
  END IF;
  IF (NEW."event_type" = 'created' AND NOT term_row."active")
    OR (NEW."event_type" = 'deactivated' AND term_row."active")
    OR (NEW."event_type" = 'reactivated' AND NOT term_row."active") THEN
    RAISE EXCEPTION 'catalogue term event does not match current state' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER supplier_catalog_term_event_validation BEFORE INSERT ON "supplier_catalog_term_events" FOR EACH ROW EXECUTE FUNCTION validate_supplier_catalog_term_event();--> statement-breakpoint
CREATE FUNCTION protect_supplier_catalog_term_events() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'catalogue term history is immutable' USING ERRCODE = '55000';
END;
$$;--> statement-breakpoint
CREATE TRIGGER supplier_catalog_term_events_immutable BEFORE UPDATE OR DELETE ON "supplier_catalog_term_events" FOR EACH ROW EXECUTE FUNCTION protect_supplier_catalog_term_events();--> statement-breakpoint
CREATE FUNCTION validate_supplier_product_terms(product_row "supplier_products") RETURNS boolean LANGUAGE plpgsql AS $$
BEGIN
  RETURN EXISTS (SELECT 1 FROM "supplier_catalog_terms" WHERE "id" = product_row."category_term_id" AND "kind" = 'category' AND "active")
    AND EXISTS (SELECT 1 FROM "supplier_catalog_terms" WHERE "id" = product_row."unit_term_id" AND "kind" = 'unit' AND "active")
    AND EXISTS (SELECT 1 FROM "supplier_catalog_terms" WHERE "id" = product_row."currency_term_id" AND "kind" = 'currency' AND "active")
    AND EXISTS (SELECT 1 FROM "supplier_catalog_terms" WHERE "id" = product_row."pricing_basis_term_id" AND "kind" = 'pricing_basis' AND "active");
END;
$$;--> statement-breakpoint
CREATE FUNCTION protect_supplier_product() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  actor_id text;
  actor_membership_role "membership_role";
  expected_price_version integer;
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'supplier product history is retained; archive listings instead' USING ERRCODE = '55000';
  END IF;
  actor_id := CASE WHEN TG_OP = 'INSERT' THEN NEW."created_by" ELSE NEW."updated_by" END;
  SELECT m."role" INTO actor_membership_role
  FROM "business_memberships" m
  JOIN "businesses" b ON b."id" = m."business_id"
  JOIN "supplier_profiles" p ON p."business_id" = b."id"
  WHERE m."business_id" = NEW."business_id" AND m."user_id" = actor_id
    AND m."role" IN ('owner', 'admin') AND b."verification_status" = 'verified' AND b."business_role" IN ('supplier', 'both');
  IF NOT FOUND THEN
    RAISE EXCEPTION 'product changes require an owner/admin on an approved verified supplier' USING ERRCODE = '42501';
  END IF;
  IF TG_OP = 'INSERT' THEN
    IF NEW."status" <> 'draft' OR NEW."version" <> 1 OR NEW."price_version" <> 1 OR NEW."published_at" IS NOT NULL OR NEW."archived_at" IS NOT NULL THEN
      RAISE EXCEPTION 'new supplier listings must begin as version-one drafts' USING ERRCODE = '55000';
    END IF;
    IF NOT validate_supplier_product_terms(NEW) THEN
      RAISE EXCEPTION 'supplier listings require active terms of the matching type' USING ERRCODE = '23514';
    END IF;
    RETURN NEW;
  END IF;
  IF NEW."id" IS DISTINCT FROM OLD."id" OR NEW."business_id" IS DISTINCT FROM OLD."business_id"
    OR NEW."created_by" IS DISTINCT FROM OLD."created_by" OR NEW."created_at" IS DISTINCT FROM OLD."created_at" THEN
    RAISE EXCEPTION 'supplier product identity is immutable' USING ERRCODE = '55000';
  END IF;
  IF OLD."status" = 'archived' THEN
    RAISE EXCEPTION 'archived supplier listings cannot be changed' USING ERRCODE = '55000';
  END IF;
  IF NEW."version" <> OLD."version" + 1 THEN
    RAISE EXCEPTION 'supplier product updates must advance one version' USING ERRCODE = '40001';
  END IF;
  IF (OLD."status" = 'draft' AND NEW."status" NOT IN ('draft', 'published', 'archived'))
    OR (OLD."status" = 'published' AND NEW."status" NOT IN ('published', 'archived')) THEN
    RAISE EXCEPTION 'invalid supplier product lifecycle transition' USING ERRCODE = '55000';
  END IF;
  expected_price_version := OLD."price_version";
  IF NEW."price_amount" IS DISTINCT FROM OLD."price_amount"
    OR NEW."currency_term_id" IS DISTINCT FROM OLD."currency_term_id"
    OR NEW."pricing_basis_term_id" IS DISTINCT FROM OLD."pricing_basis_term_id" THEN
    expected_price_version := expected_price_version + 1;
  END IF;
  IF NEW."price_version" <> expected_price_version THEN
    RAISE EXCEPTION 'supplier price changes must advance exactly one price version' USING ERRCODE = '55000';
  END IF;
  IF NEW."declared_availability" IS DISTINCT FROM OLD."declared_availability" THEN
    IF NEW."availability_updated_at" <= OLD."availability_updated_at" THEN
      RAISE EXCEPTION 'availability updates require a newer server timestamp' USING ERRCODE = '55000';
    END IF;
  ELSIF NEW."availability_updated_at" IS DISTINCT FROM OLD."availability_updated_at" THEN
    RAISE EXCEPTION 'availability timestamp can change only with the declaration' USING ERRCODE = '55000';
  END IF;
  IF NEW."status" = 'published' AND OLD."status" = 'draft' AND NOT validate_supplier_product_terms(NEW) THEN
    RAISE EXCEPTION 'publishing requires active terms of the matching type' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER supplier_product_protection BEFORE INSERT OR UPDATE OR DELETE ON "supplier_products" FOR EACH ROW EXECUTE FUNCTION protect_supplier_product();--> statement-breakpoint
CREATE FUNCTION protect_supplier_product_price_versions() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  product_row "supplier_products"%ROWTYPE;
BEGIN
  IF TG_OP <> 'INSERT' THEN
    RAISE EXCEPTION 'supplier product price versions are immutable' USING ERRCODE = '55000';
  END IF;
  SELECT * INTO product_row FROM "supplier_products" WHERE "id" = NEW."product_id";
  IF NOT FOUND OR NEW."version" <> product_row."price_version" OR NEW."amount" <> product_row."price_amount"
    OR NEW."currency_term_id" <> product_row."currency_term_id" OR NEW."pricing_basis_term_id" <> product_row."pricing_basis_term_id"
    OR NEW."recorded_by" <> product_row."updated_by" THEN
    RAISE EXCEPTION 'price version must match the current supplier listing and actor' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER supplier_product_price_version_protection BEFORE INSERT OR UPDATE OR DELETE ON "supplier_product_price_versions" FOR EACH ROW EXECUTE FUNCTION protect_supplier_product_price_versions();--> statement-breakpoint
CREATE FUNCTION validate_supplier_product_event() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  product_row "supplier_products"%ROWTYPE;
BEGIN
  SELECT * INTO product_row FROM "supplier_products" WHERE "id" = NEW."product_id";
  IF NOT FOUND OR NEW."business_id" <> product_row."business_id" OR NEW."version" <> product_row."version" THEN
    RAISE EXCEPTION 'product event must match the current listing version and business' USING ERRCODE = '23514';
  END IF;
  IF NEW."event_type" = 'created' THEN
    IF product_row."status" <> 'draft' OR NEW."version" <> 1 OR NEW."actor_id" <> product_row."created_by" THEN
      RAISE EXCEPTION 'product creation history does not match the listing' USING ERRCODE = '23514';
    END IF;
  ELSIF NEW."event_type" = 'updated' THEN
    IF NEW."actor_id" <> product_row."updated_by" OR NEW."version" < 2 OR product_row."status" = 'archived' THEN
      RAISE EXCEPTION 'product update history does not match the listing' USING ERRCODE = '23514';
    END IF;
  ELSIF NEW."event_type" = 'published' THEN
    IF product_row."status" <> 'published' OR NEW."actor_id" <> product_row."updated_by" THEN
      RAISE EXCEPTION 'product publication history does not match the listing' USING ERRCODE = '23514';
    END IF;
  ELSIF NEW."event_type" = 'archived' THEN
    IF product_row."status" <> 'archived' OR NEW."actor_id" <> product_row."updated_by" THEN
      RAISE EXCEPTION 'product archive history does not match the listing' USING ERRCODE = '23514';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER supplier_product_event_validation BEFORE INSERT ON "supplier_product_events" FOR EACH ROW EXECUTE FUNCTION validate_supplier_product_event();--> statement-breakpoint
CREATE FUNCTION protect_supplier_product_events() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'supplier product history is immutable' USING ERRCODE = '55000';
END;
$$;--> statement-breakpoint
CREATE TRIGGER supplier_product_events_immutable BEFORE UPDATE OR DELETE ON "supplier_product_events" FOR EACH ROW EXECUTE FUNCTION protect_supplier_product_events();

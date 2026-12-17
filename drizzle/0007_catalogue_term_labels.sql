CREATE OR REPLACE FUNCTION protect_supplier_catalog_term() RETURNS trigger LANGUAGE plpgsql AS $$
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
    OR NEW."code" IS DISTINCT FROM OLD."code" OR NEW."created_by" IS DISTINCT FROM OLD."created_by"
    OR NEW."created_at" IS DISTINCT FROM OLD."created_at" THEN
    RAISE EXCEPTION 'catalogue term identity is immutable; create a new term instead' USING ERRCODE = '55000';
  END IF;
  IF NEW."label" IS DISTINCT FROM OLD."label" AND EXISTS (
    SELECT 1 FROM "supplier_products" p WHERE p."category_term_id" = OLD."id"
      OR p."unit_term_id" = OLD."id" OR p."currency_term_id" = OLD."id" OR p."pricing_basis_term_id" = OLD."id"
  ) THEN
    RAISE EXCEPTION 'catalogue terms used by product history cannot be renamed' USING ERRCODE = '55000';
  END IF;
  RETURN NEW;
END;
$$;

ALTER TABLE "businesses" ADD CONSTRAINT "business_verification_fields_consistent" CHECK ((
    "businesses"."verification_status" = 'unsubmitted' AND "businesses"."submitted_at" IS NULL AND "businesses"."reviewed_at" IS NULL AND "businesses"."reviewed_by" IS NULL AND "businesses"."rejection_reason" IS NULL
  ) OR (
    "businesses"."verification_status" = 'pending' AND "businesses"."submitted_at" IS NOT NULL AND "businesses"."reviewed_at" IS NULL AND "businesses"."reviewed_by" IS NULL AND "businesses"."rejection_reason" IS NULL
  ) OR (
    "businesses"."verification_status" = 'verified' AND "businesses"."submitted_at" IS NOT NULL AND "businesses"."reviewed_at" IS NOT NULL AND "businesses"."reviewed_by" IS NOT NULL AND "businesses"."rejection_reason" IS NULL
  ) OR (
    "businesses"."verification_status" = 'rejected' AND "businesses"."submitted_at" IS NOT NULL AND "businesses"."reviewed_at" IS NOT NULL AND "businesses"."reviewed_by" IS NOT NULL AND "businesses"."rejection_reason" IS NOT NULL AND char_length(trim("businesses"."rejection_reason")) >= 5
  ));
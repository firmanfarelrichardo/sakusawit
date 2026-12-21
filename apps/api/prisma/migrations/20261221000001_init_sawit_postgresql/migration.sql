-- SawitKalkulator PostgreSQL 17 / Supabase Initial Multi-Tenant Schema
-- Enforces BIGINT IDR currency, DECIMAL(10,2) weights/areas, TIMESTAMPTZ, UUID delta-sync keys, and full FK indexes.

CREATE TABLE "public"."users" (
    "id" SERIAL NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "phone" TEXT,
    "password_hash" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "public"."workspaces" (
    "id" SERIAL NOT NULL,
    "client_uuid" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "plan_tier" TEXT NOT NULL DEFAULT 'free',
    "default_region" TEXT,
    "owner_user_id" INTEGER NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "workspaces_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "public"."workspace_members" (
    "id" SERIAL NOT NULL,
    "workspace_id" INTEGER NOT NULL,
    "user_id" INTEGER NOT NULL,
    "role" TEXT NOT NULL DEFAULT 'owner',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "workspace_members_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "public"."estates" (
    "id" SERIAL NOT NULL,
    "workspace_id" INTEGER NOT NULL,
    "client_uuid" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "area_hectares" DECIMAL(10,2) NOT NULL DEFAULT 0,
    "tree_count" INTEGER,
    "planting_year" INTEGER,
    "location_label" TEXT,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    "deleted_at" TIMESTAMPTZ(6),

    CONSTRAINT "estates_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "public"."tbs_price_references" (
    "id" SERIAL NOT NULL,
    "workspace_id" INTEGER,
    "client_uuid" TEXT NOT NULL,
    "province" TEXT NOT NULL,
    "regency" TEXT,
    "buyer_name" TEXT,
    "tree_age_years" INTEGER,
    "price_per_kg" BIGINT NOT NULL,
    "effective_date" TEXT NOT NULL,
    "notes" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    "deleted_at" TIMESTAMPTZ(6),

    CONSTRAINT "tbs_price_references_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "public"."harvest_records" (
    "id" SERIAL NOT NULL,
    "workspace_id" INTEGER NOT NULL,
    "estate_id" INTEGER,
    "recorded_by_user_id" INTEGER,
    "client_uuid" TEXT NOT NULL,
    "idempotency_key" TEXT NOT NULL,
    "harvest_date" TEXT NOT NULL,
    "gross_weight_kg" DECIMAL(10,2) NOT NULL,
    "tare_weight_kg" DECIMAL(10,2) NOT NULL DEFAULT 0,
    "sortation_percent" DECIMAL(5,2) NOT NULL DEFAULT 0,
    "sortation_weight_kg" DECIMAL(10,2) NOT NULL DEFAULT 0,
    "net_weight_kg" DECIMAL(10,2) NOT NULL,
    "bunch_count" INTEGER,
    "bjr_kg" DECIMAL(8,2),
    "price_per_kg_snapshot" BIGINT NOT NULL,
    "gross_revenue_idr" BIGINT NOT NULL,
    "harvest_labor_idr" BIGINT NOT NULL DEFAULT 0,
    "langsir_idr" BIGINT NOT NULL DEFAULT 0,
    "transport_idr" BIGINT NOT NULL DEFAULT 0,
    "other_deduction_idr" BIGINT NOT NULL DEFAULT 0,
    "harvest_cost_total_idr" BIGINT NOT NULL DEFAULT 0,
    "net_revenue_idr" BIGINT NOT NULL,
    "labor_mode" TEXT NOT NULL DEFAULT 'per_kg',
    "labor_rate" BIGINT NOT NULL DEFAULT 0,
    "langsir_mode" TEXT NOT NULL DEFAULT 'per_kg',
    "langsir_rate" BIGINT NOT NULL DEFAULT 0,
    "transport_mode" TEXT NOT NULL DEFAULT 'per_kg',
    "transport_rate" BIGINT NOT NULL DEFAULT 0,
    "buyer_ram_name" TEXT,
    "notes" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    "deleted_at" TIMESTAMPTZ(6),

    CONSTRAINT "harvest_records_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "public"."transaction_categories" (
    "id" SERIAL NOT NULL,
    "workspace_id" INTEGER NOT NULL,
    "client_uuid" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "group_name" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "is_system_default" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    "deleted_at" TIMESTAMPTZ(6),

    CONSTRAINT "transaction_categories_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "public"."transactions" (
    "id" SERIAL NOT NULL,
    "workspace_id" INTEGER NOT NULL,
    "estate_id" INTEGER,
    "harvest_record_id" INTEGER,
    "category_id" INTEGER NOT NULL,
    "recorded_by_user_id" INTEGER,
    "client_uuid" TEXT NOT NULL,
    "idempotency_key" TEXT,
    "type" TEXT NOT NULL,
    "amount_idr" BIGINT NOT NULL,
    "transaction_date" TEXT NOT NULL,
    "description" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    "deleted_at" TIMESTAMPTZ(6),

    CONSTRAINT "transactions_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "public"."audit_logs" (
    "id" SERIAL NOT NULL,
    "workspace_id" INTEGER,
    "actor_user_id" INTEGER,
    "action" TEXT NOT NULL,
    "resource_type" TEXT,
    "resource_id" INTEGER,
    "metadata_json" TEXT,
    "ip_address" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "audit_logs_pkey" PRIMARY KEY ("id")
);

-- Unique & Multi-Tenant Constraints
CREATE UNIQUE INDEX "users_email_key" ON "public"."users"("email");
CREATE UNIQUE INDEX "users_phone_key" ON "public"."users"("phone");
CREATE UNIQUE INDEX "workspaces_client_uuid_key" ON "public"."workspaces"("client_uuid");
CREATE UNIQUE INDEX "workspace_members_workspace_id_user_id_key" ON "public"."workspace_members"("workspace_id", "user_id");
CREATE UNIQUE INDEX "estates_workspace_id_client_uuid_key" ON "public"."estates"("workspace_id", "client_uuid");
CREATE UNIQUE INDEX "tbs_price_references_client_uuid_key" ON "public"."tbs_price_references"("client_uuid");
CREATE UNIQUE INDEX "harvest_records_workspace_id_client_uuid_key" ON "public"."harvest_records"("workspace_id", "client_uuid");
CREATE UNIQUE INDEX "harvest_records_workspace_id_idempotency_key_key" ON "public"."harvest_records"("workspace_id", "idempotency_key");
CREATE UNIQUE INDEX "transaction_categories_workspace_id_type_slug_key" ON "public"."transaction_categories"("workspace_id", "type", "slug");
CREATE UNIQUE INDEX "transaction_categories_workspace_id_client_uuid_key" ON "public"."transaction_categories"("workspace_id", "client_uuid");
CREATE UNIQUE INDEX "transactions_workspace_id_client_uuid_key" ON "public"."transactions"("workspace_id", "client_uuid");
CREATE UNIQUE INDEX "transactions_workspace_id_idempotency_key_key" ON "public"."transactions"("workspace_id", "idempotency_key");

-- Query, Delta Sync & Foreign Key Indexes (Supabase Postgres Best Practices)
CREATE INDEX "workspaces_owner_user_id_idx" ON "public"."workspaces"("owner_user_id");
CREATE INDEX "workspace_members_user_id_idx" ON "public"."workspace_members"("user_id");
CREATE INDEX "estates_workspace_id_is_active_idx" ON "public"."estates"("workspace_id", "is_active");
CREATE INDEX "estates_workspace_id_updated_at_idx" ON "public"."estates"("workspace_id", "updated_at");
CREATE INDEX "tbs_price_references_workspace_id_effective_date_idx" ON "public"."tbs_price_references"("workspace_id", "effective_date");
CREATE INDEX "tbs_price_references_workspace_id_updated_at_idx" ON "public"."tbs_price_references"("workspace_id", "updated_at");
CREATE INDEX "harvest_records_workspace_id_harvest_date_idx" ON "public"."harvest_records"("workspace_id", "harvest_date");
CREATE INDEX "harvest_records_workspace_id_updated_at_idx" ON "public"."harvest_records"("workspace_id", "updated_at");
CREATE INDEX "harvest_records_estate_id_idx" ON "public"."harvest_records"("estate_id");
CREATE INDEX "harvest_records_recorded_by_user_id_idx" ON "public"."harvest_records"("recorded_by_user_id");
CREATE INDEX "transaction_categories_workspace_id_updated_at_idx" ON "public"."transaction_categories"("workspace_id", "updated_at");
CREATE INDEX "transactions_workspace_id_transaction_date_type_idx" ON "public"."transactions"("workspace_id", "transaction_date", "type");
CREATE INDEX "transactions_workspace_id_updated_at_idx" ON "public"."transactions"("workspace_id", "updated_at");
CREATE INDEX "transactions_estate_id_idx" ON "public"."transactions"("estate_id");
CREATE INDEX "transactions_harvest_record_id_idx" ON "public"."transactions"("harvest_record_id");
CREATE INDEX "transactions_category_id_idx" ON "public"."transactions"("category_id");
CREATE INDEX "transactions_recorded_by_user_id_idx" ON "public"."transactions"("recorded_by_user_id");
CREATE INDEX "audit_logs_workspace_id_created_at_idx" ON "public"."audit_logs"("workspace_id", "created_at");
CREATE INDEX "audit_logs_actor_user_id_idx" ON "public"."audit_logs"("actor_user_id");

-- Foreign Key Constraints
ALTER TABLE "public"."workspaces" ADD CONSTRAINT "workspaces_owner_user_id_fkey" FOREIGN KEY ("owner_user_id") REFERENCES "public"."users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "public"."workspace_members" ADD CONSTRAINT "workspace_members_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "public"."workspace_members" ADD CONSTRAINT "workspace_members_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "public"."estates" ADD CONSTRAINT "estates_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "public"."tbs_price_references" ADD CONSTRAINT "tbs_price_references_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "public"."harvest_records" ADD CONSTRAINT "harvest_records_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "public"."harvest_records" ADD CONSTRAINT "harvest_records_estate_id_fkey" FOREIGN KEY ("estate_id") REFERENCES "public"."estates"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "public"."harvest_records" ADD CONSTRAINT "harvest_records_recorded_by_user_id_fkey" FOREIGN KEY ("recorded_by_user_id") REFERENCES "public"."users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "public"."transaction_categories" ADD CONSTRAINT "transaction_categories_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "public"."transactions" ADD CONSTRAINT "transactions_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "public"."transactions" ADD CONSTRAINT "transactions_estate_id_fkey" FOREIGN KEY ("estate_id") REFERENCES "public"."estates"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "public"."transactions" ADD CONSTRAINT "transactions_harvest_record_id_fkey" FOREIGN KEY ("harvest_record_id") REFERENCES "public"."harvest_records"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "public"."transactions" ADD CONSTRAINT "transactions_category_id_fkey" FOREIGN KEY ("category_id") REFERENCES "public"."transaction_categories"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "public"."transactions" ADD CONSTRAINT "transactions_recorded_by_user_id_fkey" FOREIGN KEY ("recorded_by_user_id") REFERENCES "public"."users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "public"."audit_logs" ADD CONSTRAINT "audit_logs_workspace_id_fkey" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "public"."audit_logs" ADD CONSTRAINT "audit_logs_actor_user_id_fkey" FOREIGN KEY ("actor_user_id") REFERENCES "public"."users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

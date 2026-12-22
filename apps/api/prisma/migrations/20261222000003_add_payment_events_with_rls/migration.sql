-- Add payment_events table for idempotent SaaS billing webhook ledger + RLS deny-all
CREATE TABLE "public"."payment_events" (
    "id" SERIAL NOT NULL,
    "workspace_id" INTEGER NOT NULL,
    "external_event_id" TEXT NOT NULL,
    "provider" TEXT NOT NULL,
    "target_plan" TEXT NOT NULL,
    "amount_idr" BIGINT NOT NULL,
    "status" TEXT NOT NULL,
    "processed_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "payment_events_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "payment_events_external_event_id_key" ON "public"."payment_events"("external_event_id");
CREATE INDEX "payment_events_workspace_id_idx" ON "public"."payment_events"("workspace_id");

ALTER TABLE "public"."payment_events"
    ADD CONSTRAINT "payment_events_workspace_id_fkey"
    FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "public"."payment_events" ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
        REVOKE ALL ON TABLE "public"."payment_events" FROM anon;
    END IF;
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
        REVOKE ALL ON TABLE "public"."payment_events" FROM authenticated;
    END IF;
END
$$;

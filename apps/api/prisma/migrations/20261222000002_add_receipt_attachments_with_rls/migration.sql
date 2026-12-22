-- Add receipt_attachments table for compressed RAM weighbridge receipt photos + RLS deny-all
CREATE TABLE "public"."receipt_attachments" (
    "id" SERIAL NOT NULL,
    "workspace_id" INTEGER NOT NULL,
    "harvest_record_id" INTEGER,
    "client_uuid" TEXT NOT NULL,
    "storage_key" TEXT NOT NULL,
    "mime_type" TEXT NOT NULL,
    "size_bytes" INTEGER NOT NULL,
    "sha256" TEXT NOT NULL,
    "data_base64" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "receipt_attachments_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "receipt_attachments_client_uuid_key" ON "public"."receipt_attachments"("client_uuid");
CREATE UNIQUE INDEX "receipt_attachments_storage_key_key" ON "public"."receipt_attachments"("storage_key");
CREATE INDEX "receipt_attachments_workspace_id_idx" ON "public"."receipt_attachments"("workspace_id");
CREATE INDEX "receipt_attachments_harvest_record_id_idx" ON "public"."receipt_attachments"("harvest_record_id");

ALTER TABLE "public"."receipt_attachments"
    ADD CONSTRAINT "receipt_attachments_workspace_id_fkey"
    FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "public"."receipt_attachments"
    ADD CONSTRAINT "receipt_attachments_harvest_record_id_fkey"
    FOREIGN KEY ("harvest_record_id") REFERENCES "public"."harvest_records"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "public"."receipt_attachments" ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
        REVOKE ALL ON TABLE "public"."receipt_attachments" FROM anon;
    END IF;
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
        REVOKE ALL ON TABLE "public"."receipt_attachments" FROM authenticated;
    END IF;
END
$$;

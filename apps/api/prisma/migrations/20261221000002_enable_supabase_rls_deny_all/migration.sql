-- Pola A (Supabase PostgreSQL + NestJS Backend Authority):
-- Enable Row Level Security (default deny-all) on every public table so PostgREST
-- client roles (`anon`, `authenticated`) can never bypass NestJS JWT + workspaceId authorization.

ALTER TABLE "public"."users" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."workspaces" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."workspace_members" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."estates" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."tbs_price_references" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."harvest_records" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."transaction_categories" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."transactions" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."audit_logs" ENABLE ROW LEVEL SECURITY;

-- Protect Prisma's internal migration table too if created in public schema
DO $$
BEGIN
    IF to_regclass('public._prisma_migrations') IS NOT NULL THEN
        EXECUTE 'ALTER TABLE "public"."_prisma_migrations" ENABLE ROW LEVEL SECURITY';
    END IF;
END
$$;

-- Defense-in-depth: revoke direct PostgREST privileges from Supabase client roles
-- (guarded by pg_roles check so this exact migration also succeeds on vanilla PostgreSQL 17)
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon')
       AND EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
        REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon, authenticated;
        REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM anon, authenticated;
        REVOKE ALL ON ALL FUNCTIONS IN SCHEMA public FROM anon, authenticated;
        ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON TABLES FROM anon, authenticated;
        ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON SEQUENCES FROM anon, authenticated;
    END IF;
END
$$;

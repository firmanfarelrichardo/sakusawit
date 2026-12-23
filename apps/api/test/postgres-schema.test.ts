import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const apiRoot = path.resolve(__dirname, '..');
const pgSchemaPath = path.join(apiRoot, 'prisma/schema.postgresql.prisma');
const sqliteSchemaPath = path.join(apiRoot, 'prisma/schema.prisma');
const initMigrationPath = path.join(
    apiRoot,
    'prisma/migrations/20261221000001_init_sawit_postgresql/migration.sql',
);
const rlsMigrationPath = path.join(
    apiRoot,
    'prisma/migrations/20261221000002_enable_supabase_rls_deny_all/migration.sql',
);

const EXPECTED_TABLES = [
    'users',
    'workspaces',
    'workspace_members',
    'estates',
    'tbs_price_references',
    'harvest_records',
    'transaction_categories',
    'transactions',
    'audit_logs',
    'refresh_tokens',
    'receipt_attachments',
    'payment_events',
];

function readAllMigrationSql(): string {
    const migrationsDir = path.join(apiRoot, 'prisma/migrations');
    return fs
        .readdirSync(migrationsDir, { withFileTypes: true })
        .filter((d) => d.isDirectory())
        .map((d) => path.join(migrationsDir, d.name, 'migration.sql'))
        .filter((p) => fs.existsSync(p))
        .map((p) => fs.readFileSync(p, 'utf-8'))
        .join('\n');
}

function extractMappedTables(schemaContent: string): string[] {
    return Array.from(schemaContent.matchAll(/@@map\("([^"]+)"\)/g)).map((m) => m[1]).sort();
}

describe('Neon PostgreSQL Schema, Pooling & RLS Deny-All Contract', () => {
    it('validates schema.postgresql.prisma cleanly with Prisma CLI', () => {
        expect(fs.existsSync(pgSchemaPath)).toBe(true);
        const output = execSync('npx prisma validate --schema=prisma/schema.postgresql.prisma', {
            cwd: apiRoot,
            env: {
                ...process.env,
                DATABASE_URL: 'postgresql://neondb_owner:secret@ep-example-pooler.ap-southeast-1.aws.neon.tech/neondb?sslmode=require&pgbouncer=true',
                DIRECT_URL: 'postgresql://neondb_owner:secret@ep-example.ap-southeast-1.aws.neon.tech/neondb?sslmode=require',
            },
            encoding: 'utf-8',
        });
        expect(output).toContain('is valid');
    });

    it('configures PostgreSQL provider with DATABASE_URL pooler and DIRECT_URL for migrations', () => {
        const pgSchema = fs.readFileSync(pgSchemaPath, 'utf-8');
        expect(pgSchema).toContain('provider  = "postgresql"');
        expect(pgSchema).toContain('url       = env("DATABASE_URL")');
        expect(pgSchema).toContain('directUrl = env("DIRECT_URL")');
        expect(pgSchema).toContain('@db.Timestamptz(6)');
        expect(pgSchema).toContain('@db.Decimal(10, 2)');
    });

    it('keeps 100% table parity between SQLite dev/test schema and PostgreSQL production schema', () => {
        const pgTables = extractMappedTables(fs.readFileSync(pgSchemaPath, 'utf-8'));
        const sqliteTables = extractMappedTables(fs.readFileSync(sqliteSchemaPath, 'utf-8'));

        expect(pgTables).toEqual([...EXPECTED_TABLES].sort());
        expect(sqliteTables).toEqual(pgTables);
    });

    it('creates all tables with BIGINT currency, NUMERIC weights, TIMESTAMPTZ, and FK indexes across SQL migrations', () => {
        expect(fs.existsSync(initMigrationPath)).toBe(true);
        const sql = readAllMigrationSql();

        for (const table of EXPECTED_TABLES) {
            expect(sql).toContain(`CREATE TABLE "public"."${table}"`);
        }

        expect(sql).toContain('BIGINT');
        expect(sql).toContain('DECIMAL(10,2)');
        expect(sql).toContain('TIMESTAMPTZ(6)');
        // Verify FK indexes exist per Supabase Postgres best practices
        expect(sql).toContain('workspaces_owner_user_id_idx');
        expect(sql).toContain('workspace_members_user_id_idx');
        expect(sql).toContain('harvest_records_estate_id_idx');
        expect(sql).toContain('transactions_category_id_idx');
        expect(sql).toContain('transactions_harvest_record_id_idx');
        expect(sql).toContain('refresh_tokens_user_id_idx');
    });

    it('enables RLS and revokes anon/authenticated privileges on EVERY public table (default deny-all)', () => {
        expect(fs.existsSync(rlsMigrationPath)).toBe(true);
        const sql = readAllMigrationSql();

        for (const table of EXPECTED_TABLES) {
            expect(sql).toContain(`ALTER TABLE "public"."${table}" ENABLE ROW LEVEL SECURITY;`);
        }

        expect(sql).toContain("rolname = 'anon'");
        expect(sql).toContain("rolname = 'authenticated'");
        expect(sql).toContain('REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon, authenticated');
        expect(sql).toContain('REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM anon, authenticated');
    });
});

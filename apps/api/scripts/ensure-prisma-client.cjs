const { execSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const apiRoot = path.resolve(__dirname, '..');
const repoRoot = path.resolve(apiRoot, '../..');

function readDatabaseUrlFromEnvFile(envPath) {
    if (!fs.existsSync(envPath)) return null;
    const lines = fs.readFileSync(envPath, 'utf-8').split(/\r?\n/);
    for (const rawLine of lines) {
        const line = rawLine.trim();
        if (!line || line.startsWith('#')) continue;
        const match = line.match(/^DATABASE_URL\s*=\s*(.*)$/);
        if (!match) continue;
        let value = match[1].trim();
        if (
            (value.startsWith('"') && value.endsWith('"')) ||
            (value.startsWith("'") && value.endsWith("'"))
        ) {
            value = value.slice(1, -1);
        }
        return value;
    }
    return null;
}

function detectTargetProvider() {
    const arg = (process.argv[2] || '').trim().toLowerCase();
    if (arg === 'sqlite' || arg === 'postgresql') return arg;

    const dbUrl =
        process.env.DATABASE_URL ||
        readDatabaseUrlFromEnvFile(path.join(apiRoot, '.env')) ||
        'file:./dev.db';

    return /^postgres(ql)?:\/\//i.test(dbUrl) ? 'postgresql' : 'sqlite';
}

function readGeneratedProvider() {
    const candidates = [
        path.join(apiRoot, 'node_modules/.prisma/client/index.js'),
        path.join(repoRoot, 'node_modules/.prisma/client/index.js'),
    ];
    for (const filePath of candidates) {
        if (!fs.existsSync(filePath)) continue;
        const content = fs.readFileSync(filePath, 'utf-8');
        const match = content.match(/"activeProvider"\s*:\s*"([^"]+)"/);
        if (match) return match[1];
    }
    return null;
}

const targetProvider = detectTargetProvider();
const currentProvider = readGeneratedProvider();

if (currentProvider === targetProvider) {
    process.exit(0);
}

const schemaFile =
    targetProvider === 'postgresql' ? 'prisma/schema.postgresql.prisma' : 'prisma/schema.prisma';

console.log(
    `[prisma] Sinkronisasi Prisma Client: ${currentProvider ?? 'none'} -> ${targetProvider} (${schemaFile})`,
);

execSync(`npx prisma generate --schema=${schemaFile}`, {
    cwd: apiRoot,
    stdio: 'inherit',
});

import { readFileSync, readdirSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import pg from 'pg';

const __dirname = dirname(fileURLToPath(import.meta.url));

const DATABASE_URL = process.env['DATABASE_URL'];
if (!DATABASE_URL) {
  process.stderr.write('DATABASE_URL environment variable is required\n');
  process.exit(1);
}

const pool = new pg.Pool({ connectionString: DATABASE_URL });

async function seed(): Promise<void> {
  const client = await pool.connect();
  try {
    const seedsDir = join(__dirname, 'seeds');
    const files = readdirSync(seedsDir).filter((f) => f.endsWith('.sql')).sort();

    for (const file of files) {
      const sql = readFileSync(join(seedsDir, file), 'utf8');
      await client.query(sql);
      process.stdout.write(`  seed  ${file}\n`);
    }

    process.stdout.write('Seed complete.\n');
  } finally {
    client.release();
    await pool.end();
  }
}

seed().catch((err) => {
  process.stderr.write(`Seed failed: ${err instanceof Error ? err.message : String(err)}\n`);
  process.exit(1);
});

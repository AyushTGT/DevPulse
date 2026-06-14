import { randomBytes, createHash } from 'crypto';

const rawKey = randomBytes(32).toString('hex');
const hashedKey = createHash('sha256').update(rawKey).digest('hex');

process.stdout.write(`\nGenerated API Key\n`);
process.stdout.write(`  Raw key (give to client): dp_${rawKey}\n`);
process.stdout.write(`  SHA-256 hash (store in DB): ${hashedKey}\n\n`);

import fs from 'node:fs';
import path from 'node:path';

const required = [
  'package.json', 'vercel.json', '.env.example', 'mat-config.example.json',
  'scripts/production-check.mjs', 'scripts/release-check.mjs',
  'docs/release/PRODUCTION_RUNBOOK_AR.md', 'docs/release/PRODUCTION_TEST_MATRIX_AR.md'
];
const missing = required.filter((p) => !fs.existsSync(path.resolve(p)));
if (missing.length) {
  console.error('PRODUCTION RELEASE CHECK: FAIL');
  missing.forEach((p) => console.error(`Missing: ${p}`));
  process.exit(1);
}
console.log('PRODUCTION RELEASE CHECK: PASS');
console.log('Deployment must be executed against the real Vercel/Supabase environment.');

import 'dotenv/config';
import { execSync } from 'child_process';
import { fileURLToPath } from 'url';
import path from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const force = process.argv.includes('--force');
if (!force && (!process.env.ALLOW_MENU_RESET || process.env.ALLOW_MENU_RESET !== 'true')) {
  console.error('ERROR: Set ALLOW_MENU_RESET=true or pass --force to run this script');
  console.error('Usage: ALLOW_MENU_RESET=true npm run menu:reset-seed');
  console.error('   or: npm run menu:reset-seed -- --force');
  process.exit(1);
}

const run = (cmd) => {
  console.log(`\n> ${cmd}`);
  execSync(cmd, { stdio: 'inherit', cwd: path.resolve(__dirname, '../..') });
};

async function resetAndSeed() {
  try {
    console.log('=== MENU RESET & SEED ===');
    console.log('Step 1/3: Backing up existing data...');
    run('node src/seed/backupMenuData.js');

    console.log('\nStep 2/3: Seeding new data (50 items)...');
    run('node src/seed/seedMenuData.js');

    console.log('\nStep 3/3: Rebuilding RAG embeddings...');
    run('node src/scripts/buildMenuEmbeddings.js');

    console.log('\n=== DONE ===');
    console.log('Menu has been reset and reseeded with 50 items.');
    console.log('RAG embeddings have been rebuilt.');
  } catch (err) {
    console.error('Reset/seed failed:', err.message);
    process.exit(1);
  }
}

resetAndSeed();

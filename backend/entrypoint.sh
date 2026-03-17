#!/bin/sh
set -e

echo "Running prisma db push..."
npx prisma db push --skip-generate

echo "Checking if seed is needed..."
node -e "
const { PrismaClient } = require('@prisma/client');
const p = new PrismaClient();
p.user.count().then(c => {
  if (c === 0) {
    const { execSync } = require('child_process');
    console.log('Seeding database...');
    execSync('npx tsx src/scripts/seed.ts', { stdio: 'inherit' });
  } else {
    console.log('Database already has data, skipping seed.');
  }
  p.\$disconnect();
}).catch(e => { console.error(e); p.\$disconnect(); });
"

echo "Starting server..."
exec npm run dev

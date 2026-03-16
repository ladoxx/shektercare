#!/bin/sh
set -e

# /app/data klasörü yoksa oluştur
mkdir -p /app/data

# Prisma migration / db push
npx prisma db push --skip-generate

# İlk çalıştırmada seed yap (db boşsa)
node -e "
const { PrismaClient } = require('@prisma/client');
const p = new PrismaClient();
p.user.count().then(c => {
  if (c === 0) {
    console.log('DB boş, seed başlatılıyor...');
    require('child_process').execSync('npx tsx src/scripts/seed.ts', { stdio: 'inherit' });
  } else {
    console.log('DB mevcut, seed atlandı.');
  }
  p.\$disconnect();
}).catch(() => p.\$disconnect());
" 2>/dev/null || true

# Sunucuyu başlat
npm run dev

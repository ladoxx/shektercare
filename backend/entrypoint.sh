#!/bin/sh
set -e

# ── 필수 환경변수 검사 ─────────────────────────────────────────────
if [ -z "$JWT_SECRET" ]; then
  echo "❌ 오류: JWT_SECRET 환경변수가 설정되지 않았습니다."
  echo "   .env 파일에 JWT_SECRET을 추가하세요."
  echo "   생성 명령어: node -e \"console.log(require('crypto').randomBytes(48).toString('hex'))\""
  exit 1
fi

if [ -z "$FRONTEND_URL" ]; then
  echo "❌ 오류: FRONTEND_URL 환경변수가 설정되지 않았습니다."
  echo "   .env 파일에 FRONTEND_URL=http://서버IP:3000 을 추가하세요."
  exit 1
fi

echo "Running prisma db push..."
npx prisma db push --skip-generate

echo "Checking if initialization is needed..."
node -e "
const { PrismaClient } = require('@prisma/client');
const p = new PrismaClient();
p.user.count().then(c => {
  if (c === 0) {
    const { execSync } = require('child_process');
    if (process.env.ADMIN_EMAIL) {
      console.log('Fresh install detected — creating admin account...');
      execSync('npx tsx src/scripts/init-admin.ts', { stdio: 'inherit' });
    } else {
      console.log('Dev mode — running full seed with sample data...');
      execSync('npx tsx src/scripts/seed.ts', { stdio: 'inherit' });
    }
  } else {
    console.log('Database already has data, skipping initialization.');
  }
  p.\$disconnect();
}).catch(e => { console.error(e); p.\$disconnect(); });
"

echo "Starting server..."
exec npm run dev

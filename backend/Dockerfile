FROM node:20-slim

WORKDIR /app

# OpenSSL ve gerekli kütüphaneler (Prisma için)
RUN apt-get update && apt-get install -y openssl ca-certificates git docker.io && rm -rf /var/lib/apt/lists/*

# Bağımlılıkları yükle
COPY package*.json ./
RUN npm install

# Prisma
COPY prisma ./prisma
RUN npx prisma generate

# Kaynak kodları kopyala
COPY . .

# Data ve uploads klasörleri
RUN mkdir -p /app/data /app/uploads

EXPOSE 3001

CMD ["sh", "-c", "\
  npx prisma db push --skip-generate && \
  node -e \"const {PrismaClient}=require('@prisma/client');const p=new PrismaClient();p.user.count().then(c=>{if(c===0){const {execSync}=require('child_process');console.log('Seeding...');execSync('npx tsx src/scripts/seed.ts',{stdio:'inherit'});}else{console.log('DB exists, skip seed.');}p.\$disconnect();}).catch(e=>{console.error(e);p.\$disconnect();});\" && \
  npm run dev \
"]

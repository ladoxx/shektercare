# 🐾 ShelterCare — Animal Protection Management System

> Korean: [README.ko.md](./README.ko.md)

Full-stack platform for managing animal shelters and a public-facing website for an animal rights organization.

---

## 📦 Project Structure

```
shektercare/
├── backend/           # Express.js + Prisma + SQLite API server
├── frontend/          # Next.js 15 web application
├── docker-compose.yml
├── .env               # Environment variables (copy from .env.example)
└── .env.example       # Environment variable template
```

---

## 🚀 Quick Start

### Option 1 — VPS / Server (Node.js, no Docker)

**Requirements:** Node.js 20+

```bash
# 1. Clone the repository
git clone https://github.com/ladoxx/shektercare.git
cd shektercare

# 2. Create backend .env
cp backend/.env.example backend/.env
nano backend/.env
```

Set these values in `backend/.env`:

```env
DATABASE_URL="file:./dev.db"
JWT_SECRET=REPLACE_WITH_STRONG_RANDOM_SECRET
PORT=3001
FRONTEND_URL=http://YOUR_SERVER_IP:3000
```

```bash
# 3. Create frontend .env.local
cp frontend/.env.local.example frontend/.env.local
nano frontend/.env.local
```

Set these values in `frontend/.env.local`:

```env
NEXT_PUBLIC_API_URL=http://YOUR_SERVER_IP:3001/api
NEXT_PUBLIC_UPLOADS_URL=http://YOUR_SERVER_IP:3001/uploads
```

```bash
# 4. Install dependencies
npm install --prefix backend
npm install --prefix frontend

# 5. Initialize database
cd backend
npx prisma db push
npm run db:seed
cd ..

# 6. Start both servers
npm install
npm run dev
```

Visit: http://YOUR_SERVER_IP:3000

> **Note:** For production use, build the frontend with `npm run build --prefix frontend` and use a process manager like PM2.

---

### Option 2 — Docker (Homelab / Server — Recommended)

**Requirements:** Docker, Docker Compose

```bash
# 1. Clone the repository
git clone https://github.com/ladoxx/shektercare.git
cd shektercare

# 2. Create .env file from template
cp .env.example .env
nano .env
```

Edit `.env` with your server's IP and project path:

```env
# API endpoints (used by the frontend at build time)
API_URL=http://YOUR_SERVER_IP:3001/api
UPLOADS_URL=http://YOUR_SERVER_IP:3001/uploads

# CORS whitelist — must match the exact URL you open in the browser
# Example: http://192.168.1.100:3000  or  https://sheltercare.example.com
FRONTEND_URL=http://YOUR_SERVER_IP:3000

# Absolute path to this project folder on your server
# Example: /home/youruser/shektercare
HOST_PROJECT_DIR=/home/YOUR_USERNAME/shektercare

# Strong JWT secret (generate with the command below)
# node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
JWT_SECRET=REPLACE_WITH_STRONG_RANDOM_SECRET
```

> ⚠️ **`JWT_SECRET` and `FRONTEND_URL` are required.** The server will refuse to start without them. Never reuse the example value — it is public on GitHub.

```bash
# 3. Start with Docker
sudo docker compose up -d

# 4. View logs
sudo docker compose logs -f
```

Visit: http://YOUR_SERVER_IP:3000

---

## 🔄 Docker Commands

```bash
sudo docker compose up -d          # Start in background
sudo docker compose down           # Stop
sudo docker compose restart        # Restart
sudo docker compose logs -f        # Live logs
sudo docker compose up -d --build  # Rebuild and restart (after git pull)
```

### Update to latest version

```bash
cd ~/shektercare
git pull origin main
sudo docker compose up -d --build
```

Or use the **"GitHub Update"** button in the Admin Panel → System Update.

---

## 🔑 Default Login Accounts

| Role | Email | Password |
|------|-------|----------|
| Super Admin | admin@example.com | admin123 |
| Manager 1 (Seoul) | manager1@example.com | manager123 |
| Manager 2 (Busan) | manager2@example.com | manager123 |

> ⚠️ **Change all passwords immediately in a production environment.**

---

## 📱 Features

### Public Website
- Home page (hero, about, stats, gallery, CTA)
- About page
- Contact page
- Gallery page
- Volunteer application form

### Shelter Management System (`/shelter`)
| Feature | Description |
|---------|-------------|
| Dashboard | Live stats and recent activity |
| Shelter Management | Shelters → Sections → Cages |
| Dog Management | Register, update status, transfer, hospital |
| Hospital Records | Admission / discharge — click a dog's name to open its full detail card |
| Adoption Management | Foster care → document upload → adoption |
| Volunteer Applications | Approve / reject volunteer requests |
| Reports | Excel export for dogs, cages, hospital, adoption |
| User Management | Role-based access control |
| Onboarding | Step-by-step tutorial shown to first-time users |

### Admin Panel (`/admin`)
| Feature | Description |
|---------|-------------|
| Content Editor | Hero, about, contact, stats, header, footer |
| Gallery Management | Upload and order images |
| Login Page Editor | Title, subtitle, logo |
| System Update | One-click GitHub pull + Docker rebuild |
| Database Backup | Weekly auto-backup, manual backup, download, upload restore |

---

## 👥 User Roles

| Role | Access Level |
|------|-------------|
| `SUPER_ADMIN` | Full access to everything |
| `SHELTER_ADMIN` | All shelters + user management |
| `SHELTER_MANAGER` | Assigned shelter only |
| `ADOPTION_TEAM` | All shelters (read) + adoption management |
| `READ_ONLY` | View only |

---

## 🛠️ Tech Stack

| Layer | Technology |
|-------|-----------|
| Frontend | Next.js 15, TypeScript, Tailwind CSS |
| Backend | Express.js, TypeScript, Prisma ORM |
| Database | SQLite |
| Auth | JWT (HS256) |
| Security | Helmet, CORS whitelist, Rate limiting |
| Container | Docker, Docker Compose |
| Scheduler | node-cron (weekly auto-backup) |

---

## ⚙️ Environment Variables

### Root `.env` (Docker)

```env
API_URL=http://YOUR_SERVER_IP:3001/api
UPLOADS_URL=http://YOUR_SERVER_IP:3001/uploads
FRONTEND_URL=http://YOUR_SERVER_IP:3000
HOST_PROJECT_DIR=/home/YOUR_USERNAME/shektercare
JWT_SECRET=YOUR_STRONG_RANDOM_SECRET
```

### `backend/.env` (Local development)

```env
DATABASE_URL="file:./dev.db"
JWT_SECRET="your-local-dev-secret"
PORT=3001
FRONTEND_URL="http://localhost:3000"
```

---

## 🌐 Ports

| Service | Port |
|---------|------|
| Frontend (Next.js) | 3000 |
| Backend (Express) | 3001 |

---

## 🔧 Useful Commands

```bash
cd backend

npm run db:seed            # Reset and seed database
npm run db:update-content  # Update website content only
npx prisma studio          # Open database GUI
```

---

## 📄 License

Built for internal use by 사단법인 동물권단체 케어 (Animal Rights Organization CARE).

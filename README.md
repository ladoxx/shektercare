# 🐾 ShelterCare — 동물권단체 케어 관리 시스템

동물 보호소 관리 + 공개 웹사이트 풀스택 플랫폼

---

## 📦 프로젝트 구조

```
shektercare/
├── backend/          # Express.js + Prisma + SQLite API 서버
├── frontend/         # Next.js 15 웹 애플리케이션
├── docker-compose.yml
└── .env              # 환경변수 (IP 설정)
```

---

## 🚀 실행 방법

### 방법 1 — 로컬 개발 (Node.js)

**요구사항:** Node.js 18 이상

```bash
# 1. 저장소 클론
git clone https://github.com/ladoxx/shektercare.git
cd shektercare

# 2. 패키지 설치
npm install --prefix backend
npm install --prefix frontend

# 3. 데이터베이스 초기화
cd backend
npx prisma db push
npm run db:seed
cd ..

# 4. 서버 시작 (백엔드 + 프론트엔드 동시)
npm install
npm run dev
```

접속: http://localhost:3000

---

### 방법 2 — Docker (홈랩 / 서버 권장)

**요구사항:** Docker, Docker Compose

```bash
# 1. 저장소 클론
git clone https://github.com/ladoxx/shektercare.git
cd shektercare

# 2. .env 파일 설정 (서버 IP 입력)
cp .env.example .env
nano .env
```

`.env` 내용:
```env
API_URL=http://YOUR_SERVER_IP:3001/api
UPLOADS_URL=http://YOUR_SERVER_IP:3001/uploads
FRONTEND_URL=http://YOUR_SERVER_IP:3000
```

```bash
# 3. Docker로 시작
docker compose up -d

# 4. 로그 확인
docker compose logs -f
```

접속: http://YOUR_SERVER_IP:3000

---

## 🔄 Docker 명령어

```bash
docker compose up -d        # 백그라운드 시작
docker compose down         # 중지
docker compose restart      # 재시작
docker compose logs -f      # 실시간 로그
docker compose pull         # 이미지 업데이트
```

---

## 🔑 기본 로그인 계정

| 역할 | 이메일 | 비밀번호 |
|------|--------|---------|
| 관리자 (SUPER_ADMIN) | admin@example.com | admin123 |
| 매니저 1 (서울 보호소) | manager1@example.com | manager123 |
| 매니저 2 (부산 보호소) | manager2@example.com | manager123 |

> ⚠️ 운영 환경에서는 반드시 비밀번호를 변경하세요.

---

## 📱 주요 기능

### 공개 웹사이트
- 메인 페이지 (히어로, 소개, 통계, 갤러리)
- 단체 소개 페이지
- 문의하기 페이지
- 갤러리 페이지

### 보호소 관리 시스템
- 📊 대시보드 — 통계 및 최근 활동
- 🏠 보호소 관리 — 보호소, 구역(동), 케이지 관리
- 🐕 동물 관리 — 등록, 상태 변경, 이송, 입양
- 🏥 병원 기록 — 입원/퇴원 관리
- 📈 리포트 — 엑셀 내보내기
- 👥 사용자 관리 — 역할 기반 접근 제어

### 관리자 패널
- 웹사이트 콘텐츠 편집 (히어로, 소개, 연락처, 통계, CTA)
- 갤러리 이미지 관리
- 이미지 업로드

---

## 🛠️ 기술 스택

| 분류 | 기술 |
|------|------|
| Frontend | Next.js 15, TypeScript, Tailwind CSS |
| Backend | Express.js, TypeScript, Prisma ORM |
| Database | SQLite (개발) / PostgreSQL (운영 가능) |
| Auth | JWT |
| 컨테이너 | Docker, Docker Compose |

---

## ⚙️ 환경변수

### backend/.env
```env
DATABASE_URL="file:./dev.db"
JWT_SECRET="변경하세요"
PORT=3001
FRONTEND_URL="http://localhost:3000"
```

### frontend/.env.local
```env
NEXT_PUBLIC_API_URL=http://localhost:3001/api
NEXT_PUBLIC_UPLOADS_URL=http://localhost:3001/uploads
```

---

## 🔧 DB 관련 명령어

```bash
cd backend

npm run db:seed            # 초기 데이터 삽입 (전체 초기화)
npm run db:update-content  # 웹사이트 콘텐츠만 업데이트
npx prisma studio          # DB GUI 열기
```

---

## 🌐 포트 정보

| 서비스 | 포트 |
|--------|------|
| Frontend (Next.js) | 3000 |
| Backend (Express) | 3001 |

---

## 📄 라이선스

사단법인 동물권단체 케어 내부 사용 목적으로 제작되었습니다.

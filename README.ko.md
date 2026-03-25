# 🐾 ShelterCare — 동물보호 관리 시스템

> English: [README.md](./README.md)

동물 보호소 관리 + 공개 웹사이트 풀스택 플랫폼

---

## 📦 프로젝트 구조

```
shektercare/
├── backend/           # Express.js + Prisma + SQLite API 서버
├── frontend/          # Next.js 15 웹 애플리케이션
├── docker-compose.yml
├── .env               # 환경변수 (.env.example 복사 후 수정)
└── .env.example       # 환경변수 템플릿
```

---

## 🚀 실행 방법

### 방법 1 — VPS / 서버 (Node.js, Docker 없이)

**요구사항:** Node.js 20 이상

```bash
# 1. 저장소 클론
git clone https://github.com/ladoxx/shektercare.git
cd shektercare

# 2. 백엔드 환경변수 설정
cp backend/.env.example backend/.env
nano backend/.env
```

`backend/.env` 파일에 아래 내용 입력:

```env
DATABASE_URL="file:./dev.db"
JWT_SECRET=여기에_강력한_랜덤_시크릿_입력
PORT=3001
FRONTEND_URL=http://서버IP:3000
```

```bash
# 3. 프론트엔드 환경변수 설정
cp frontend/.env.local.example frontend/.env.local
nano frontend/.env.local
```

`frontend/.env.local` 파일에 아래 내용 입력:

```env
NEXT_PUBLIC_API_URL=http://서버IP:3001/api
NEXT_PUBLIC_UPLOADS_URL=http://서버IP:3001/uploads
```

```bash
# 4. 패키지 설치
npm install --prefix backend
npm install --prefix frontend

# 5. 데이터베이스 초기화
cd backend
npx prisma db push
npm run db:seed
cd ..

# 6. 서버 시작 (백엔드 + 프론트엔드 동시)
npm install
npm run dev
```

접속: http://서버IP:3000

> **참고:** 프로덕션 환경에서는 `npm run build --prefix frontend` 로 빌드하고 PM2 같은 프로세스 매니저를 사용하세요.

---

### 방법 2 — Docker (홈랩 / 서버 권장)

**요구사항:** Docker, Docker Compose

```bash
# 1. 저장소 클론
git clone https://github.com/ladoxx/shektercare.git
cd shektercare

# 2. .env 파일 생성
cp .env.example .env
nano .env
```

`.env` 파일을 서버 IP와 프로젝트 경로에 맞게 수정:

```env
# 브라우저에서 접속할 서버 IP 또는 도메인
API_URL=http://서버IP:3001/api
UPLOADS_URL=http://서버IP:3001/uploads

# CORS 허용 출처 — 브라우저에서 실제로 접속하는 주소와 정확히 일치해야 합니다
# 예: http://192.168.1.100:3000  또는  https://sheltercare.example.com
FRONTEND_URL=http://서버IP:3000

# 서버에서 이 프로젝트가 위치한 절대 경로
# 예: /home/mrtr/shektercare
HOST_PROJECT_DIR=/home/사용자명/shektercare

# 강력한 JWT 시크릿 (아래 명령어로 생성)
# node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
JWT_SECRET=강력한_랜덤_시크릿으로_교체
```

> ⚠️ **`JWT_SECRET`과 `FRONTEND_URL`은 필수입니다.** 설정하지 않으면 서버가 시작되지 않습니다. GitHub에 공개된 예시 값은 절대 재사용하지 마세요.

```bash
# 3. Docker로 시작
sudo docker compose up -d

# 4. 로그 확인
sudo docker compose logs -f
```

접속: http://서버IP:3000

---

## 🔄 Docker 명령어

```bash
sudo docker compose up -d          # 백그라운드 시작
sudo docker compose down           # 중지
sudo docker compose restart        # 재시작
sudo docker compose logs -f        # 실시간 로그
sudo docker compose up -d --build  # 재빌드 후 시작 (git pull 이후)
```

### 최신 버전으로 업데이트

```bash
cd ~/shektercare
git pull origin main
sudo docker compose up -d --build
```

또는 **관리자 패널 → 시스템 업데이트** 에서 버튼 한 번으로 업데이트 가능.

---

## 🔑 기본 로그인 계정

| 역할 | 이메일 | 비밀번호 |
|------|--------|---------|
| 슈퍼 관리자 | admin@example.com | admin123 |
| 매니저 1 (서울 보호소) | manager1@example.com | manager123 |
| 매니저 2 (부산 보호소) | manager2@example.com | manager123 |

> ⚠️ **운영 환경에서는 반드시 모든 비밀번호를 변경하세요.**

---

## 📱 주요 기능

### 공개 웹사이트
- 메인 페이지 (히어로, 소개, 통계, 갤러리, CTA)
- 단체 소개 페이지
- 문의하기 페이지
- 갤러리 페이지
- 자원봉사 신청 폼

### 보호소 관리 시스템 (`/shelter`)

| 기능 | 설명 |
|------|------|
| 대시보드 | 실시간 통계 및 최근 활동 |
| 보호소 관리 | 보호소 → 구역 → 케이지 계층 관리 |
| 강아지 관리 | 등록, 상태 변경, 이송, 병원 |
| 병원 관리 | 입원/퇴원 기록 — 강아지 이름 클릭 시 상세 카드 열림 |
| 입양 관리 | 임시 보호 → 서류 업로드 → 입양 처리 |
| 자원봉사 신청 | 승인 / 거절 처리 |
| 보고서 | 강아지·케이지·병원·입양 엑셀 내보내기 |
| 사용자 관리 | 역할 기반 접근 제어 |
| 온보딩 | 최초 로그인 시 단계별 사용법 안내 |

### 관리자 패널 (`/admin`)

| 기능 | 설명 |
|------|------|
| 콘텐츠 편집 | 히어로, 소개, 연락처, 통계, 헤더, 푸터 |
| 갤러리 관리 | 이미지 업로드 및 순서 관리 |
| 로그인 페이지 편집 | 타이틀, 부제목, 로고 |
| 시스템 업데이트 | GitHub Pull + Docker 재빌드 원클릭 |
| 데이터베이스 백업 | 주간 자동 백업, 수동 백업, 다운로드, 파일 업로드 복원 |

---

## 👥 사용자 역할

| 역할 | 권한 |
|------|------|
| `SUPER_ADMIN` | 모든 기능 접근 가능 |
| `SHELTER_ADMIN` | 전체 보호소 + 사용자 관리 |
| `SHELTER_MANAGER` | 배정된 보호소만 관리 |
| `ADOPTION_TEAM` | 전체 보호소 조회 + 입양 관리 |
| `READ_ONLY` | 읽기 전용 |

---

## 🛠️ 기술 스택

| 분류 | 기술 |
|------|------|
| 프론트엔드 | Next.js 15, TypeScript, Tailwind CSS |
| 백엔드 | Express.js, TypeScript, Prisma ORM |
| 데이터베이스 | SQLite |
| 인증 | JWT (HS256) |
| 보안 | Helmet, CORS 화이트리스트, Rate Limiting |
| 컨테이너 | Docker, Docker Compose |
| 스케줄러 | node-cron (주간 자동 백업) |

---

## ⚙️ 환경변수

### 루트 `.env` (Docker 배포용)

```env
API_URL=http://서버IP:3001/api
UPLOADS_URL=http://서버IP:3001/uploads
FRONTEND_URL=http://서버IP:3000
HOST_PROJECT_DIR=/home/사용자명/shektercare
JWT_SECRET=강력한_랜덤_시크릿
```

### `backend/.env` (로컬 개발용)

```env
DATABASE_URL="file:./dev.db"
JWT_SECRET="로컬개발용시크릿"
PORT=3001
FRONTEND_URL="http://localhost:3000"
```

---

## 🌐 포트 정보

| 서비스 | 포트 |
|--------|------|
| Frontend (Next.js) | 3000 |
| Backend (Express) | 3001 |

---

## 🔧 유용한 명령어

```bash
cd backend

npm run db:seed            # 데이터베이스 초기화 및 시드
npm run db:update-content  # 웹사이트 콘텐츠만 업데이트
npx prisma studio          # DB GUI 열기
```

---

## 📄 라이선스

사단법인 동물권단체 케어 내부 사용 목적으로 제작되었습니다.

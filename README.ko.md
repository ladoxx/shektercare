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
├── install.sh         # ← 한 줄로 설치 / 업데이트 / 백업
└── .env               # install.sh가 자동 생성
```

---

## 🚀 빠른 시작 (권장)

**요구사항:** Docker, Docker Compose, Git

```bash
git clone https://github.com/ladoxx/shektercare.git
cd shektercare
bash install.sh
```

스크립트가 대화식으로 모든 과정을 안내합니다:

| 선택 | 설명 |
|------|------|
| **1) 새로 설치** | 서버 IP, 관리자 이메일·비밀번호 입력 → JWT_SECRET 자동 생성 → Docker 빌드 → 관리자 계정 생성 |
| **2) 시스템 업데이트** | DB 자동 백업 → `git pull` → `docker compose up --build` → 모든 데이터 유지 |
| **3) 백업 만들기** | DB + 업로드 파일을 `./backups/` 에 저장 |
| **4) 백업에서 복원** | 저장된 백업 목록 표시 → 선택한 시점으로 복원 (복원 전 현재 상태 자동 저장) |

---

## 🔒 업데이트 시 데이터 안전성

> **업데이트로는 데이터가 절대 삭제되지 않습니다.**

모든 데이터는 Docker **명명된 볼륨** (`db_data`, `uploads_data`) 에 저장됩니다.
볼륨은 컨테이너 이미지와 완전히 독립적으로 존재합니다. 이미지를 재빌드해도 볼륨은 그대로입니다.

```
업데이트 흐름:
  git pull → docker compose up --build
      ↓
  기존 컨테이너 제거, 새 이미지 빌드
      ↓
  새 컨테이너가 동일한 볼륨에 연결됨  ← 데이터 유지
```

볼륨을 삭제하는 명령은 `docker compose down -v` (`-v` 옵션) 또는 `docker volume rm` 뿐입니다.
`install.sh` 는 이 명령을 절대 실행하지 않습니다.

**추가로**, 2번(시스템 업데이트) 선택 시 재빌드 전에 `backups/pre_update_날짜시간.db` 스냅샷을 자동으로 생성합니다.
문제가 생기면 언제든 4번(복원)으로 되돌릴 수 있습니다.

---

## 💾 백업 & 복원

### install.sh 사용 (터미널)

```bash
bash install.sh   # → 3번 (백업) 또는 4번 (복원) 선택
```

백업 파일은 호스트의 `./backups/` 디렉토리에 저장됩니다.
최대 30개의 `.db` 파일을 보관하며, 초과분은 오래된 것부터 자동 삭제됩니다.

### 관리자 패널 사용 (웹 UI)

**관리자 패널 → 데이터베이스 백업** 에서:
- 수동 백업 / `.db` 파일 다운로드
- `.db` 파일 업로드로 복원
- 매주 월요일 오전 3시 자동 백업
- 최근 12개 주간 백업 보관

---

## 🔑 설치 후 로그인

`install.sh → 1번` 실행 후, 입력한 이메일과 비밀번호로 로그인합니다.
데이터베이스는 **완전히 빈 상태** 로 시작됩니다 (샘플 보호소·강아지 없음).
강아지를 등록하기 전에 **관리자 패널 → 보호소** 에서 보호소를 먼저 추가하세요.

> 개발/테스트용 기본 계정 (`npm run db:seed` 실행 시):
> | 역할 | 이메일 | 비밀번호 |
> |------|--------|---------|
> | 슈퍼 관리자 | admin@example.com | admin123 |
> | 매니저 1 | manager1@example.com | manager123 |

---

## 📱 주요 기능

### 공개 웹사이트
- 메인 페이지 (히어로, 소개, 통계, 갤러리, CTA)
- 단체 소개 / 문의 / 갤러리 페이지
- 자원봉사 신청 폼

### 보호소 관리 시스템 (`/shelter`)

| 기능 | 설명 |
|------|------|
| 대시보드 | 실시간 통계 및 최근 활동 |
| 보호소 관리 | 보호소 → 구역 → 케이지 계층 관리 |
| 강아지 관리 | 등록, 상태 변경, 이송, 케이지 배정 |
| 견사 카드 (엑셀) | 강아지 사진 포함 A4 견사 카드 엑셀 출력 |
| 병원 관리 | 입원/퇴원 기록 + 담당자 표시 |
| 입양 관리 | 임시 보호 가능 표시, 임시 보호, 서류 업로드, 입양 처리 |
| 자원봉사 신청 | 승인 / 거절 처리 |
| 보고서 | 보호소 강아지 명단 엑셀 내보내기 |
| 사용자 관리 | 역할 기반 접근 제어 |

### 관리자 패널 (`/admin`)

| 기능 | 설명 |
|------|------|
| 콘텐츠 편집 | 히어로, 소개, 연락처, 통계, 헤더, 푸터 |
| 앱 설정 | 사이드바 이름, 로고, 브라우저 탭 제목 |
| 갤러리 관리 | 이미지 업로드 및 순서 관리 |
| 시스템 업데이트 | GitHub Pull + Docker 재빌드 원클릭 |
| 데이터베이스 백업 | 자동+수동 백업, 다운로드, 파일 업로드 복원 |

---

## 👥 사용자 역할

| 역할 | 권한 |
|------|------|
| `SUPER_ADMIN` | 모든 기능 접근 |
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
| 데이터베이스 | SQLite (Docker 명명 볼륨) |
| 인증 | JWT (HS256) |
| 보안 | Helmet, CORS 화이트리스트, Rate Limiting |
| 컨테이너 | Docker, Docker Compose |
| 스케줄러 | node-cron (주간 자동 백업) |
| 엑셀 | ExcelJS (스타일드 A4 견사 카드 + 명단) |

---

## ⚙️ 환경변수 (`.env`)

`install.sh` 가 자동 생성합니다. 수동 참고용:

```env
JWT_SECRET=<96자 hex — 자동 생성>
FRONTEND_URL=http://서버IP:3000
API_URL=http://서버IP:3001/api
UPLOADS_URL=http://서버IP:3001/uploads
HOST_PROJECT_DIR=/shektercare_절대경로
```

> ⚠️ `JWT_SECRET` 과 `FRONTEND_URL` 은 필수입니다. 설정하지 않으면 백엔드가 시작되지 않습니다.

---

## 🌐 포트 정보

| 서비스 | 포트 |
|--------|------|
| Frontend (Next.js) | 3000 |
| Backend (Express) | 3001 |

---

## 🔧 유용한 Docker 명령어

```bash
docker compose logs -f backend    # 백엔드 실시간 로그
docker compose logs -f frontend   # 프론트엔드 실시간 로그
docker compose ps                 # 컨테이너 상태 확인
docker compose restart backend    # 백엔드만 재시작
docker compose down               # 중지 (데이터 보존됨)
```

---

## 📄 라이선스

사단법인 동물권단체 케어 내부 사용 목적으로 제작되었습니다.

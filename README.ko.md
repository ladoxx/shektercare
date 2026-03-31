# ShelterCare — 동물보호 관리 시스템

> English: [README.md](./README.md)

동물 보호소 관리 + 공개 웹사이트 + React Native 모바일 앱 풀스택 플랫폼

---

## 프로젝트 구조

```
shektercare/
├── backend/           # Express.js + Prisma + SQLite API 서버
├── frontend/          # Next.js 15 웹 애플리케이션
├── mobile/            # React Native (Expo) 모바일 앱
├── docker-compose.yml
├── install.sh         # 한 줄로 설치 / 업데이트 / 백업 / 모바일 빌드
└── .env               # install.sh가 자동 생성
```

---

## 빠른 시작 (권장)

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
| **5) 모바일 앱 빌드** | EAS Build로 Android APK 빌드 |

---

## 업데이트 시 데이터 안전성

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

## 백업 & 복원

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

## 로그인 방법

### 1단계 — 브라우저에서 시스템 접속

```
http://your-domain.com        (또는 https://your-domain.com)
http://192.168.1.100:3000     (내부망 접속 — 서버 IP로 대체)
```

접속하면 자동으로 로그인 페이지(`/login`)로 이동합니다.

### 2단계 — 계정 정보 입력

| 항목 | 설명 |
|------|------|
| **이메일** | 등록된 이메일 주소 |
| **비밀번호** | 비밀번호 |

**로그인** 버튼을 클릭하면 보호소 관리 대시보드(`/shelter/dashboard`)로 이동합니다.

> **최초 설치 후:** `install.sh → 1번` 실행 시 입력한 이메일과 비밀번호로 로그인합니다.
> 데이터베이스는 **완전히 빈 상태**로 시작됩니다. 강아지를 등록하기 전에 **관리자 패널 → 보호소**에서 보호소를 먼저 추가하세요.

---

## 역할별 사용 가이드

### 시스템 관리자 (`SUPER_ADMIN`)
모든 기능에 접근 가능합니다.

| 페이지 | 할 수 있는 작업 |
|--------|----------------|
| `/shelter/dashboard` | 실시간 통계 및 최근 활동 확인 |
| `/shelter/shelters` | 보호소·구역·케이지 생성·수정·삭제 |
| `/shelter/dogs` | 강아지 등록·수정·삭제·이송·사망 처리 |
| `/shelter/hospital` | 입원·퇴원 처리, 병원 기록 작성 |
| `/shelter/adoption` | 임시 보호 및 입양 관리 전체 |
| `/shelter/users` | 전체 사용자 생성·수정·삭제; 시스템 설정 탭에서 역할 표시명 편집 |
| `/shelter/permissions` | 사용자별 세부 권한 조정 |
| `/shelter/reports` | 강아지 명단 엑셀 내보내기 |
| `/admin` | 공개 웹사이트 콘텐츠·갤러리·앱 설정·시스템 업데이트·백업 관리 |

---

### 보호소 관리자 (`SHELTER_ADMIN`)
시스템 관리자와 동일한 보호소 운영 권한. 역할명 편집 및 시스템 설정은 불가.

| 페이지 | 할 수 있는 작업 |
|--------|----------------|
| `/shelter/dashboard` | 실시간 통계 확인 |
| `/shelter/shelters` | 전체 보호소·구역·케이지 관리 |
| `/shelter/dogs` | 전체 보호소 강아지 관리 |
| `/shelter/hospital` | 전체 병원 관리 |
| `/shelter/adoption` | 전체 입양 관리 |
| `/shelter/users` | 사용자 생성·수정·삭제 (SUPER_ADMIN 계정 관리 불가) |
| `/shelter/reports` | 명단 엑셀 내보내기 |

---

### 보호소 매니저 (`SHELTER_MANAGER`)
**배정된 보호소**만 관리합니다.

| 페이지 | 할 수 있는 작업 |
|--------|----------------|
| `/shelter/dashboard` | 통계 확인 (배정 보호소) |
| `/shelter/shelters` | 보호소 구조 조회 |
| `/shelter/dogs` | 배정 보호소 강아지 관리; 사망 처리 |
| `/shelter/hospital` | 배정 보호소 병원 기록 관리 |
| `/shelter/adoption` | 배정 보호소 입양 현황 조회 |
| `/shelter/users` | 배정 보호소 케어 직원 조회·활성화/비활성화; 신규 직원 추가 |
| `/shelter/reports` | 배정 보호소 명단 내보내기 |

---

### 입양팀 (`ADOPTION_TEAM`)
전체 보호소 조회 권한. 입양 업무에 집중.

| 페이지 | 할 수 있는 작업 |
|--------|----------------|
| `/shelter/dashboard` | 통계 확인 |
| `/shelter/dogs` | 전체 강아지 조회; 견사 카드에서 **임시 보호 가능** 표시 토글 |
| `/shelter/hospital` | 병원 기록 조회 |
| `/shelter/adoption` | 임시 보호 시작·종료, 입양 처리 |

---

### 읽기 전용 (`READ_ONLY`)
조회만 가능. 어떤 변경도 불가.

| 페이지 | 할 수 있는 작업 |
|--------|----------------|
| `/shelter/dashboard` | 통계 확인 |
| `/shelter/dogs` | 강아지 목록 및 견사 카드 조회 |
| `/shelter/hospital` | 병원 기록 조회 |
| `/shelter/adoption` | 입양 기록 조회 |

---

### 케어 직원 (`STAFF`)
최소 권한 — 배정된 보호소만.

| 페이지 | 할 수 있는 작업 |
|--------|----------------|
| `/shelter/dashboard` | 통계 확인 |
| `/shelter/dogs` | 배정 보호소 강아지 목록 조회; 케이지 간 이송 |

> 케어 직원 계정은 보호소 매니저가 생성합니다. 사용자 관리·병원·입양·보고서 페이지는 접근 불가합니다.

---

## 주요 기능

### 공개 웹사이트
- 메인 페이지 (히어로, 소개, 통계, 갤러리, CTA)
- 단체 소개 / 문의 / 갤러리 페이지
- 자원봉사 신청 폼

### 보호소 관리 시스템 (`/shelter`)

| 기능 | 설명 |
|------|------|
| 대시보드 | 실시간 통계 및 최근 활동 |
| 보호소 관리 | 보호소 → 구역 → 케이지 계층 관리 |
| 강아지 관리 | 등록, 상태 변경, 이송, 케이지 배정, 사진 업로드 |
| 견사 카드 (PDF) | A4 PDF로 강아지 정보 카드 출력 (사진 중앙 정렬) |
| QR 코드 | 강아지별 QR 코드 생성 — 웹 페이지로 직접 연결 |
| 병원 관리 | 입원/퇴원 기록 + 담당자 표시 |
| 입양 관리 | 임시 보호 가능 표시, 임시 보호, 서류 업로드, 입양 처리 |
| 사망 기록 | 사망 처리 → 활성 목록에서 제거, 사망 필터로 조회 가능 |
| 자원봉사 신청 | 승인 / 거절 처리 |
| 보고서 | 보호소 강아지 명단 엑셀 내보내기 |
| 사용자 관리 | 역할 기반 접근 제어 + 계층 기반 권한 관리 |

### 관리자 패널 (`/admin`)

| 기능 | 설명 |
|------|------|
| 콘텐츠 편집 | 히어로, 소개, 연락처, 통계, 헤더, 푸터 |
| 앱 설정 | 사이드바 이름, 로고, 브라우저 탭 제목 |
| 역할명 편집 | 각 역할의 표시 이름 커스텀 (시스템 관리자 전용) |
| 갤러리 관리 | 이미지 업로드 및 순서 관리 |
| 시스템 업데이트 | GitHub Pull + Docker 재빌드 원클릭 |
| 데이터베이스 백업 | 자동+수동 백업, 다운로드, 파일 업로드 복원 |

---

## 모바일 앱 (React Native / Expo)

같은 백엔드 API에 연결되는 React Native 모바일 앱.

### 주요 기능
- 역할별 탭 내비게이션 (역할에 따라 탭 구성이 달라짐)
- 강아지 관리 전체: 목록, 상세, 사진 업로드, QR 코드
- 병원 목록 (D+X 일수 배지 표시)
- 입양/임시보호 관리
- 보호소 현황 및 케이지 그리드
- 다크 / 라이트 / 시스템 테마 (관리 탭에서 전환)
- 글자 크기 조절 (소 / 중 / 대 / 특대)
- QR 코드 스캐너 → 강아지 상세로 이동
- 강아지 QR 코드 생성 → 웹사이트 연결

### 역할별 탭 구성

| 역할 | 탭 1 | 탭 2 | 탭 3 | 탭 4 | 탭 5 |
|------|------|------|------|------|------|
| SUPER_ADMIN / SHELTER_ADMIN | 대시보드 | 강아지 | 병원 | 입양 | 관리 |
| SHELTER_MANAGER | 대시보드 | 강아지 | 병원 | 보호소 | 관리 |
| ADOPTION_TEAM | 대시보드 | 강아지 | 병원 | 입양 | 관리 |
| STAFF | 대시보드 | 강아지 | — | — | 관리 |
| READ_ONLY | 대시보드 | 강아지 | — | — | — |

### APK 빌드

```bash
bash install.sh   # → 5번 (모바일 앱 빌드)
```

또는 직접:
```bash
cd mobile
npm install
npx eas build --profile preview --platform android
```

---

## 사용자 역할 요약

| 역할 | 표시명 | 권한 |
|------|--------|------|
| `SUPER_ADMIN` | 시스템 관리자 | 모든 기능 + 역할명 편집 + 전체 사용자 관리 |
| `SHELTER_ADMIN` | 보호소 관리자 | SUPER_ADMIN과 동일한 보호소 운영 권한 |
| `SHELTER_MANAGER` | 보호소 매니저 | 배정된 보호소만 + STAFF 사용자 생성 가능 |
| `ADOPTION_TEAM` | 입양팀 | 전체 보호소 조회 + 입양 관리 + 임시보호 가능 표시 |
| `READ_ONLY` | 읽기 전용 | 읽기 전용 |
| `STAFF` | 케어 직원 | 배정된 보호소 강아지 조회 + 케이지 이송만 가능 |

**계층 규칙:**
- 자신보다 낮은 등급의 사용자만 수정·삭제 가능
- 최상위 계정은 누구도 삭제 불가
- SHELTER_MANAGER는 자신의 보호소에 STAFF 등급 이하만 생성 가능

---

## 기술 스택

| 분류 | 기술 |
|------|------|
| 프론트엔드 | Next.js 15, TypeScript, Tailwind CSS |
| 백엔드 | Express.js, TypeScript, Prisma ORM |
| 데이터베이스 | SQLite (Docker 명명 볼륨) |
| 인증 | JWT (HS256) |
| 보안 | Helmet, CORS 화이트리스트, Rate Limiting |
| 컨테이너 | Docker, Docker Compose |
| 스케줄러 | node-cron (주간 자동 백업) |
| 엑셀 | ExcelJS (스타일드 명단 내보내기) |
| 모바일 | React Native (Expo), React Navigation |

---

## 환경변수 (`.env`)

`install.sh` 가 자동 생성합니다. 수동 참고용:

```env
JWT_SECRET=<96자 hex — 자동 생성>
FRONTEND_URL=http://서버IP:3000
API_URL=http://서버IP:3001/api
UPLOADS_URL=http://서버IP:3001/uploads
HOST_PROJECT_DIR=/shektercare_절대경로
```

> `JWT_SECRET` 과 `FRONTEND_URL` 은 필수입니다. 설정하지 않으면 백엔드가 시작되지 않습니다.

---

## 포트 정보

| 서비스 | 포트 |
|--------|------|
| Frontend (Next.js) | 3000 |
| Backend (Express) | 3001 |

---

## 유용한 Docker 명령어

```bash
docker compose logs -f backend    # 백엔드 실시간 로그
docker compose logs -f frontend   # 프론트엔드 실시간 로그
docker compose ps                 # 컨테이너 상태 확인
docker compose restart backend    # 백엔드만 재시작
docker compose down               # 중지 (데이터 보존됨)
```

---

## 라이선스

사단법인 동물권단체 케어 내부 사용 목적으로 제작되었습니다.

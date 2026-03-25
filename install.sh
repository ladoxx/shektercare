#!/bin/bash
set -e

# ── 색상 ────────────────────────────────────────────────
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
CYAN='\033[0;36m'
BOLD='\033[1m'
NC='\033[0m'

ok()   { echo -e "${GREEN}✓${NC} $1"; }
err()  { echo -e "${RED}✗ 오류: $1${NC}" >&2; exit 1; }
warn() { echo -e "${YELLOW}⚠ $1${NC}"; }
info() { echo -e "${BLUE}▸ $1${NC}"; }

# ── 배너 ────────────────────────────────────────────────
echo ""
echo -e "${CYAN}${BOLD}╔══════════════════════════════════════════╗${NC}"
echo -e "${CYAN}${BOLD}║       ShelterCare 설치 스크립트          ║${NC}"
echo -e "${CYAN}${BOLD}╚══════════════════════════════════════════╝${NC}"
echo ""

# ── Docker 설치 여부 확인 ────────────────────────────────
check_deps() {
  command -v docker >/dev/null 2>&1 || err "Docker가 설치되어 있지 않습니다.\n  설치: https://docs.docker.com/engine/install/"
  docker compose version >/dev/null 2>&1 || err "Docker Compose plugin이 설치되어 있지 않습니다."
  command -v openssl >/dev/null 2>&1 || err "openssl이 필요합니다. (apt install openssl)"
  ok "Docker 환경 확인 완료"
}

# ── 헬스체크 대기 ───────────────────────────────────────
wait_healthy() {
  local max=120
  local waited=0
  info "백엔드 서버 시작 대기 중..."
  until curl -sf http://localhost:3001/health >/dev/null 2>&1; do
    if [ $waited -ge $max ]; then
      warn "헬스체크 타임아웃 ($max 초). 로그를 확인하세요:"
      echo "  docker compose logs backend"
      exit 1
    fi
    printf "."
    sleep 3
    waited=$((waited + 3))
  done
  echo ""
  ok "백엔드 서버 준비 완료"
}

# ── .env에서 ADMIN_* 줄 삭제 ────────────────────────────
cleanup_admin_vars() {
  if [ -f .env ]; then
    sed -i '/^ADMIN_EMAIL=/d' .env
    sed -i '/^ADMIN_NAME=/d' .env
    sed -i '/^ADMIN_PASSWORD=/d' .env
    ok "보안: 비밀번호 환경변수를 .env에서 삭제했습니다"
  fi
}

# ════════════════════════════════════════════════════════
# 메뉴
# ════════════════════════════════════════════════════════
echo -e "${BOLD}무엇을 하시겠습니까?${NC}"
echo ""
echo "  1) 새로 설치  (처음 설치하는 경우)"
echo "  2) 시스템 업데이트  (이미 설치된 경우)"
echo ""
read -p "선택 (1 또는 2): " CHOICE
echo ""

# ════════════════════════════════════════════════════════
# 1번 — 새로 설치
# ════════════════════════════════════════════════════════
if [ "$CHOICE" = "1" ]; then

  check_deps

  # .env 이미 존재하면 경고
  if [ -f .env ]; then
    warn ".env 파일이 이미 존재합니다. 덮어쓰면 기존 설정이 사라집니다."
    read -p "계속하시겠습니까? (y/N): " OVERWRITE
    [[ "$OVERWRITE" =~ ^[Yy]$ ]] || { echo "취소되었습니다."; exit 0; }
  fi

  echo -e "${BOLD}━━━ 설치 정보 입력 ━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"
  echo ""

  # 서버 IP
  while true; do
    read -p "서버 IP 주소를 입력하세요 (예: 192.168.1.100): " SERVER_IP
    # 간단한 IP 형식 검증 (숫자.숫자.숫자.숫자 또는 도메인)
    if [ -z "$SERVER_IP" ]; then
      warn "IP 주소는 필수입니다."
    else
      break
    fi
  done

  # 관리자 이름
  while true; do
    read -p "관리자 이름을 입력하세요 (예: 홍길동): " ADMIN_NAME
    [ -n "$ADMIN_NAME" ] && break
    warn "이름은 필수입니다."
  done

  # 관리자 이메일
  while true; do
    read -p "관리자 이메일을 입력하세요: " ADMIN_EMAIL
    if echo "$ADMIN_EMAIL" | grep -qE '^[^@]+@[^@]+\.[^@]+$'; then
      break
    fi
    warn "올바른 이메일 형식을 입력하세요."
  done

  # 관리자 비밀번호
  while true; do
    read -s -p "관리자 비밀번호를 입력하세요 (최소 8자): " ADMIN_PASSWORD
    echo ""
    if [ ${#ADMIN_PASSWORD} -lt 8 ]; then
      warn "비밀번호는 최소 8자 이상이어야 합니다."
      continue
    fi
    read -s -p "비밀번호를 다시 입력하세요: " ADMIN_PASSWORD2
    echo ""
    if [ "$ADMIN_PASSWORD" = "$ADMIN_PASSWORD2" ]; then
      break
    fi
    warn "비밀번호가 일치하지 않습니다. 다시 입력해주세요."
  done

  echo ""
  echo -e "${BOLD}━━━ 설치 시작 ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"
  echo ""

  # JWT_SECRET 자동 생성
  JWT_SECRET=$(openssl rand -hex 48)
  ok "JWT_SECRET 자동 생성 완료"

  # .env 파일 생성
  cat > .env << EOF
# ── ShelterCare 환경 설정 ──────────────────────────────
# 생성일: $(date '+%Y-%m-%d %H:%M:%S')

JWT_SECRET=${JWT_SECRET}
FRONTEND_URL=http://${SERVER_IP}:3000
API_URL=http://${SERVER_IP}:3001/api
UPLOADS_URL=http://${SERVER_IP}:3001/uploads
HOST_PROJECT_DIR=$(pwd)

# 초기 관리자 계정 (기동 후 자동 삭제됨)
ADMIN_EMAIL=${ADMIN_EMAIL}
ADMIN_NAME=${ADMIN_NAME}
ADMIN_PASSWORD=${ADMIN_PASSWORD}
EOF

  ok ".env 파일 생성 완료"

  # Docker 빌드 및 시작
  info "Docker 이미지 빌드 및 컨테이너 시작 중... (처음에는 시간이 걸립니다)"
  docker compose up -d --build

  # 헬스체크 대기
  wait_healthy

  # 보안: .env에서 ADMIN_* 삭제
  cleanup_admin_vars

  echo ""
  echo -e "${GREEN}${BOLD}╔══════════════════════════════════════════╗${NC}"
  echo -e "${GREEN}${BOLD}║         설치가 완료되었습니다! ✓         ║${NC}"
  echo -e "${GREEN}${BOLD}╚══════════════════════════════════════════╝${NC}"
  echo ""
  echo -e "  접속 주소:  ${CYAN}${BOLD}http://${SERVER_IP}:3000${NC}"
  echo -e "  이메일:     ${BOLD}${ADMIN_EMAIL}${NC}"
  echo -e "  비밀번호:   (입력하신 비밀번호)"
  echo ""
  echo -e "  ${YELLOW}보호소와 강아지는 관리자 패널에서 직접 추가하세요.${NC}"
  echo ""

# ════════════════════════════════════════════════════════
# 2번 — 시스템 업데이트
# ════════════════════════════════════════════════════════
elif [ "$CHOICE" = "2" ]; then

  check_deps

  # .env 존재 확인
  if [ ! -f .env ]; then
    err ".env 파일이 없습니다. 먼저 '새로 설치(1번)'를 실행하세요."
  fi

  echo -e "${BOLD}━━━ 시스템 업데이트 시작 ━━━━━━━━━━━━━━━━━━━${NC}"
  echo ""

  # git pull (실패해도 계속)
  if [ -d .git ]; then
    info "최신 코드 가져오는 중..."
    git pull || warn "git pull 실패. 현재 코드로 계속합니다."
  fi

  # 재빌드 및 재시작
  info "Docker 이미지 재빌드 및 재시작 중..."
  docker compose up -d --build

  # 헬스체크 대기
  wait_healthy

  echo ""
  echo -e "${GREEN}${BOLD}╔══════════════════════════════════════════╗${NC}"
  echo -e "${GREEN}${BOLD}║       업데이트가 완료되었습니다! ✓       ║${NC}"
  echo -e "${GREEN}${BOLD}╚══════════════════════════════════════════╝${NC}"
  echo ""

  # 접속 URL 표시 (.env에서 읽기)
  STORED_IP=$(grep "^FRONTEND_URL=" .env | sed 's/FRONTEND_URL=http:\/\///' | sed 's/:3000//' 2>/dev/null || echo "")
  if [ -n "$STORED_IP" ]; then
    echo -e "  접속 주소:  ${CYAN}${BOLD}http://${STORED_IP}:3000${NC}"
    echo ""
  fi

else
  warn "잘못된 선택입니다. 1 또는 2를 입력하세요."
  exit 1
fi

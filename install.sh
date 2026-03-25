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

BACKUP_DIR="$(pwd)/backups"

# ── 배너 ────────────────────────────────────────────────
echo ""
echo -e "${CYAN}${BOLD}╔══════════════════════════════════════════╗${NC}"
echo -e "${CYAN}${BOLD}║       ShelterCare 관리 스크립트          ║${NC}"
echo -e "${CYAN}${BOLD}╚══════════════════════════════════════════╝${NC}"
echo ""

# ── Docker 자동 설치 ─────────────────────────────────────
install_docker() {
  warn "Docker가 설치되어 있지 않습니다."
  read -p "지금 자동으로 설치하시겠습니까? (y/N): " DO_INSTALL
  [[ "$DO_INSTALL" =~ ^[Yy]$ ]] || err "Docker를 먼저 설치하세요: https://docs.docker.com/engine/install/"

  info "Docker 설치 중... (curl -fsSL https://get.docker.com | sh)"
  curl -fsSL https://get.docker.com | sh || err "Docker 자동 설치 실패. 수동으로 설치하세요:\n  https://docs.docker.com/engine/install/"
  ok "Docker 설치 완료"

  # docker 명령어를 sudo 없이 실행하려면 (선택)
  if [ "$(id -u)" != "0" ]; then
    usermod -aG docker "$USER" 2>/dev/null || true
    warn "터미널을 재시작하거나 'newgrp docker' 를 실행하면 sudo 없이 docker를 쓸 수 있습니다."
  fi
}

# ── Docker 설치 여부 확인 ────────────────────────────────
check_deps() {
  if ! command -v docker >/dev/null 2>&1; then
    install_docker
  fi
  docker compose version >/dev/null 2>&1 || \
    err "Docker Compose plugin이 없습니다.\n  설치: apt install docker-compose-plugin"
  command -v openssl >/dev/null 2>&1 || \
    { info "openssl 설치 중..."; apt-get install -y openssl 2>/dev/null || err "openssl 설치 실패. 수동으로 설치하세요: apt install openssl"; }
  ok "Docker 환경 확인 완료"
}

# ── 컨테이너 실행 여부 확인 ──────────────────────────────
check_running() {
  docker ps --format '{{.Names}}' 2>/dev/null | grep -q "sheltercare-backend" || \
    err "sheltercare-backend 컨테이너가 실행 중이 아닙니다.\n  먼저 '새로 설치(1번)' 또는 '시스템 업데이트(2번)'를 실행하세요."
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

# ── 백업 실행 함수 ───────────────────────────────────────
do_backup() {
  check_running
  mkdir -p "$BACKUP_DIR"
  local ts
  ts=$(date '+%Y%m%d_%H%M%S')
  local db_file="$BACKUP_DIR/backup_${ts}.db"
  local up_dir="$BACKUP_DIR/uploads_${ts}"

  info "데이터베이스 백업 중..."
  docker cp sheltercare-backend:/app/data/dev.db "$db_file" || err "DB 백업 실패"
  ok "DB 백업 완료: backups/backup_${ts}.db"

  info "업로드 파일 백업 중..."
  docker cp sheltercare-backend:/app/uploads "$up_dir" 2>/dev/null && \
    ok "업로드 백업 완료: backups/uploads_${ts}/" || \
    warn "업로드 폴더가 없거나 비어있습니다 (무시)"

  # 오래된 백업 30개 초과 시 삭제
  local count
  count=$(ls "$BACKUP_DIR"/backup_*.db 2>/dev/null | wc -l)
  if [ "$count" -gt 30 ]; then
    ls -t "$BACKUP_DIR"/backup_*.db | tail -n +31 | xargs rm -f
    ok "오래된 백업 정리 완료 (30개 초과분 삭제)"
  fi

  echo ""
  ok "백업 완료 — $db_file"
}

# ════════════════════════════════════════════════════════
# 메뉴
# ════════════════════════════════════════════════════════
echo -e "${BOLD}무엇을 하시겠습니까?${NC}"
echo ""
echo "  1) 새로 설치     (처음 설치하는 경우)"
echo "  2) 시스템 업데이트 (이미 설치된 경우 — 데이터 유지)"
echo "  3) 백업 만들기   (DB + 업로드 파일 로컬 저장)"
echo "  4) 백업에서 복원 (저장된 백업으로 DB 되돌리기)"
echo ""
read -p "선택 (1/2/3/4): " CHOICE
echo ""

# ════════════════════════════════════════════════════════
# 1번 — 새로 설치
# ════════════════════════════════════════════════════════
if [ "$CHOICE" = "1" ]; then

  check_deps

  if [ -f .env ]; then
    warn ".env 파일이 이미 존재합니다. 덮어쓰면 기존 설정이 사라집니다."
    read -p "계속하시겠습니까? (y/N): " OVERWRITE
    [[ "$OVERWRITE" =~ ^[Yy]$ ]] || { echo "취소되었습니다."; exit 0; }
  fi

  echo -e "${BOLD}━━━ 설치 정보 입력 ━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"
  echo ""

  while true; do
    read -p "서버 IP 주소를 입력하세요 (예: 192.168.1.100): " SERVER_IP
    [ -n "$SERVER_IP" ] && break
    warn "IP 주소는 필수입니다."
  done

  while true; do
    read -p "관리자 이름을 입력하세요 (예: 홍길동): " ADMIN_NAME
    [ -n "$ADMIN_NAME" ] && break
    warn "이름은 필수입니다."
  done

  while true; do
    read -p "관리자 이메일을 입력하세요: " ADMIN_EMAIL
    echo "$ADMIN_EMAIL" | grep -qE '^[^@]+@[^@]+\.[^@]+$' && break
    warn "올바른 이메일 형식을 입력하세요."
  done

  while true; do
    read -s -p "관리자 비밀번호를 입력하세요 (최소 8자): " ADMIN_PASSWORD
    echo ""
    if [ ${#ADMIN_PASSWORD} -lt 8 ]; then
      warn "비밀번호는 최소 8자 이상이어야 합니다."
      continue
    fi
    read -s -p "비밀번호를 다시 입력하세요: " ADMIN_PASSWORD2
    echo ""
    [ "$ADMIN_PASSWORD" = "$ADMIN_PASSWORD2" ] && break
    warn "비밀번호가 일치하지 않습니다. 다시 입력해주세요."
  done

  echo ""
  echo -e "${BOLD}━━━ 설치 시작 ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"
  echo ""

  JWT_SECRET=$(openssl rand -hex 48)
  ok "JWT_SECRET 자동 생성 완료"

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

  info "Docker 이미지 빌드 및 컨테이너 시작 중... (처음에는 시간이 걸립니다)"
  docker compose up -d --build

  wait_healthy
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
# 2번 — 시스템 업데이트 (데이터 보존)
# ════════════════════════════════════════════════════════
elif [ "$CHOICE" = "2" ]; then

  check_deps

  [ -f .env ] || err ".env 파일이 없습니다. 먼저 '새로 설치(1번)'를 실행하세요."

  echo -e "${BOLD}━━━ 시스템 업데이트 ━━━━━━━━━━━━━━━━━━━━━━━━${NC}"
  echo ""
  echo -e "${YELLOW}ℹ  Docker 볼륨(db_data, uploads_data)은 업데이트 시 절대 삭제되지 않습니다.${NC}"
  echo -e "${YELLOW}   코드만 교체되며 모든 강아지/보호소 데이터는 그대로 유지됩니다.${NC}"
  echo ""

  # 자동 백업 (업데이트 전 안전장치)
  if docker ps --format '{{.Names}}' 2>/dev/null | grep -q "sheltercare-backend"; then
    info "업데이트 전 자동 백업 생성 중..."
    mkdir -p "$BACKUP_DIR"
    ts=$(date '+%Y%m%d_%H%M%S')
    docker cp sheltercare-backend:/app/data/dev.db "$BACKUP_DIR/pre_update_${ts}.db" 2>/dev/null && \
      ok "사전 백업 완료: backups/pre_update_${ts}.db" || \
      warn "사전 백업 실패 (컨테이너 미실행 상태). 계속 진행합니다."
  fi

  if [ -d .git ]; then
    info "최신 코드 가져오는 중 (GitHub → VPS)..."
    REMOTE_URL=$(git remote get-url origin 2>/dev/null || echo "")
    if [ -n "$REMOTE_URL" ]; then
      echo "  저장소: $REMOTE_URL"
      git fetch origin 2>&1 || { warn "git fetch 실패. 네트워크 또는 권한 문제일 수 있습니다."; }
      BRANCH=$(git rev-parse --abbrev-ref HEAD 2>/dev/null || echo "main")
      git reset --hard "origin/$BRANCH" 2>&1 && ok "코드 최신화 완료 (origin/$BRANCH)" || warn "코드 최신화 실패. 현재 코드로 계속합니다."
    else
      warn "git remote가 설정되지 않았습니다. 코드 업데이트를 건너뜁니다."
    fi
  else
    warn ".git 폴더가 없습니다. 코드 업데이트를 건너뜁니다."
  fi

  info "Docker 이미지 재빌드 및 재시작 중..."
  docker compose up -d --build

  wait_healthy

  echo ""
  echo -e "${GREEN}${BOLD}╔══════════════════════════════════════════╗${NC}"
  echo -e "${GREEN}${BOLD}║       업데이트가 완료되었습니다! ✓       ║${NC}"
  echo -e "${GREEN}${BOLD}╚══════════════════════════════════════════╝${NC}"
  echo ""

  STORED_IP=$(grep "^FRONTEND_URL=" .env | sed 's|FRONTEND_URL=http://||' | sed 's/:3000.*//' 2>/dev/null || echo "")
  [ -n "$STORED_IP" ] && echo -e "  접속 주소:  ${CYAN}${BOLD}http://${STORED_IP}:3000${NC}" && echo ""

# ════════════════════════════════════════════════════════
# 3번 — 백업 만들기
# ════════════════════════════════════════════════════════
elif [ "$CHOICE" = "3" ]; then

  echo -e "${BOLD}━━━ 백업 만들기 ━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"
  echo ""
  do_backup

  echo ""
  echo -e "${CYAN}저장 위치: ${BOLD}$(pwd)/backups/${NC}"
  echo ""
  ls -lh "$BACKUP_DIR"/backup_*.db 2>/dev/null || true

# ════════════════════════════════════════════════════════
# 4번 — 백업에서 복원
# ════════════════════════════════════════════════════════
elif [ "$CHOICE" = "4" ]; then

  echo -e "${BOLD}━━━ 백업에서 복원 ━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"
  echo ""

  check_running

  # 사용 가능한 백업 목록
  if [ ! -d "$BACKUP_DIR" ] || [ -z "$(ls "$BACKUP_DIR"/*.db 2>/dev/null)" ]; then
    err "복원할 백업 파일이 없습니다. 먼저 '백업 만들기(3번)'를 실행하세요."
  fi

  echo -e "${BOLD}사용 가능한 백업 목록:${NC}"
  echo ""
  i=1
  declare -a BACKUP_FILES
  while IFS= read -r f; do
    BACKUP_FILES[$i]="$f"
    fname=$(basename "$f")
    fsize=$(du -h "$f" | cut -f1)
    ftime=$(stat -c '%y' "$f" 2>/dev/null | cut -d'.' -f1 || stat -f '%Sm' "$f" 2>/dev/null)
    echo "  $i) $fname  ($fsize)  $ftime"
    i=$((i + 1))
  done < <(ls -t "$BACKUP_DIR"/*.db 2>/dev/null)

  echo ""
  read -p "복원할 번호를 입력하세요 (취소: Enter): " SEL
  [ -z "$SEL" ] && { echo "취소되었습니다."; exit 0; }

  SELECTED="${BACKUP_FILES[$SEL]}"
  [ -z "$SELECTED" ] && err "잘못된 번호입니다."

  echo ""
  warn "현재 DB 데이터가 선택한 백업으로 교체됩니다!"
  warn "복원 전 현재 상태를 자동 백업합니다..."
  echo ""

  # 복원 전 현재 상태 자동 백업
  ts=$(date '+%Y%m%d_%H%M%S')
  docker cp sheltercare-backend:/app/data/dev.db "$BACKUP_DIR/before_restore_${ts}.db" && \
    ok "현재 상태 백업 완료: backups/before_restore_${ts}.db" || \
    warn "현재 상태 백업 실패 (무시하고 계속)"

  read -p "정말 복원하시겠습니까? (y/N): " CONFIRM
  [[ "$CONFIRM" =~ ^[Yy]$ ]] || { echo "취소되었습니다."; exit 0; }

  info "백업 파일 복원 중: $(basename "$SELECTED")"
  docker cp "$SELECTED" sheltercare-backend:/app/data/dev.db || err "복원 실패"

  info "백엔드 재시작 중..."
  docker compose restart backend
  wait_healthy

  echo ""
  echo -e "${GREEN}${BOLD}╔══════════════════════════════════════════╗${NC}"
  echo -e "${GREEN}${BOLD}║         복원이 완료되었습니다! ✓         ║${NC}"
  echo -e "${GREEN}${BOLD}╚══════════════════════════════════════════╝${NC}"
  echo ""

else
  warn "잘못된 선택입니다. 1~4 중에서 입력하세요."
  exit 1
fi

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
MOBILE_DIR="$(pwd)/mobile"
MOBILE_CLIENT="$MOBILE_DIR/src/api/client.ts"

# ── 배너 ────────────────────────────────────────────────
echo ""
echo -e "${CYAN}${BOLD}╔══════════════════════════════════════════╗${NC}"
echo -e "${CYAN}${BOLD}║       ShelterCare 관리 스크립트          ║${NC}"
echo -e "${CYAN}${BOLD}╚══════════════════════════════════════════╝${NC}"
echo ""

# ── 시작 시 자동 점검 (set -e 영향 없도록 서브셸에서 실행) ───
(
  # ① SSL 자동 갱신 cron 자동 등록
  # certbot이 설치되어 있고 인증서가 존재하는데 cron이 없으면 조용히 등록
  if command -v certbot >/dev/null 2>&1; then
    if ! crontab -l 2>/dev/null | grep -q 'sheltercare-ssl-renew'; then
      _cert_dir=$(ls -d /etc/letsencrypt/live/*/cert.pem 2>/dev/null | head -1 || true)
      if [ -n "$_cert_dir" ]; then
        _renew="/usr/local/bin/sheltercare-ssl-renew.sh"
        _proj="$(pwd)"
        cat > "$_renew" << _REOF
#!/bin/bash
cd "$_proj"
docker compose stop nginx 2>/dev/null || true
certbot renew --standalone --quiet
docker compose start nginx 2>/dev/null || true
_REOF
        chmod +x "$_renew"
        (crontab -l 2>/dev/null | grep -v "sheltercare-ssl-renew\|certbot renew"; \
         echo "17 3 * * * $_renew >> /var/log/sheltercare-ssl-renew.log 2>&1") | crontab -
        echo -e "${GREEN}✓${NC} SSL 자동 갱신 cron 자동 등록 완료 (매일 03:17)"
      fi
    fi
  fi

  # ② nginx.conf가 SSL 설정인데 인증서 파일이 없으면 HTTP-only로 자동 복원
  if [ -f nginx.conf ] && grep -q 'ssl_certificate' nginx.conf 2>/dev/null; then
    _cert_path=$(grep 'ssl_certificate ' nginx.conf 2>/dev/null | head -1 | awk '{print $2}' | tr -d ';')
    if [ -n "$_cert_path" ] && [ ! -f "$_cert_path" ]; then
      echo -e "${YELLOW}⚠${NC} nginx.conf에 SSL 설정이 있지만 인증서 파일이 없습니다."
      echo -e "${YELLOW}  → nginx.conf를 HTTP 전용으로 자동 복원합니다...${NC}"
      cat > nginx.conf << 'HTTPNGINXEOF'
events {
  worker_connections 1024;
}

http {
  server_tokens off;
  include       /etc/nginx/mime.types;
  default_type  application/octet-stream;

  upstream frontend { server frontend:3000; }
  upstream backend  { server backend:3001; }

  server {
    listen 80;
    server_name _;

    location ~* ^/api/backup/create-from-shell(/|$) {
      return 403;
    }

    location = /api/backup/upload-restore {
      proxy_pass         http://backend;
      proxy_set_header   Host $host;
      proxy_set_header   X-Real-IP $remote_addr;
      proxy_set_header   X-Forwarded-For $proxy_add_x_forwarded_for;
      proxy_set_header   X-Forwarded-Proto $scheme;
      client_max_body_size 512m;
      proxy_read_timeout   300s;
      proxy_send_timeout   300s;
    }

    location = /api/backup/upload-complete {
      proxy_pass         http://backend;
      proxy_set_header   Host $host;
      proxy_set_header   X-Real-IP $remote_addr;
      proxy_set_header   X-Forwarded-For $proxy_add_x_forwarded_for;
      proxy_set_header   X-Forwarded-Proto $scheme;
      proxy_read_timeout   300s;
      proxy_send_timeout   300s;
    }

    location /api/ {
      proxy_pass         http://backend;
      proxy_set_header   Host $host;
      proxy_set_header   X-Real-IP $remote_addr;
      proxy_set_header   X-Forwarded-For $proxy_add_x_forwarded_for;
      proxy_set_header   X-Forwarded-Proto $scheme;
      client_max_body_size 25m;
    }

    location /uploads/ {
      proxy_pass         http://backend;
      proxy_set_header   Host $host;
      proxy_set_header   X-Real-IP $remote_addr;
      proxy_set_header   X-Forwarded-For $proxy_add_x_forwarded_for;
      proxy_set_header   X-Forwarded-Proto $scheme;
    }

    location / {
      proxy_pass         http://frontend;
      proxy_set_header   Host $host;
      proxy_set_header   X-Real-IP $remote_addr;
      proxy_set_header   X-Forwarded-For $proxy_add_x_forwarded_for;
      proxy_set_header   X-Forwarded-Proto $scheme;
      proxy_set_header   x-middleware-subrequest "";
      proxy_http_version 1.1;
      proxy_set_header   Upgrade $http_upgrade;
      proxy_set_header   Connection 'upgrade';
      proxy_cache_bypass $http_upgrade;
    }
  }
}
HTTPNGINXEOF
      echo -e "${GREEN}✓${NC} nginx.conf HTTP 전용으로 복원 완료"
      # nginx 재시작
      if docker ps --format '{{.Names}}' 2>/dev/null | grep -q 'sheltercare-nginx'; then
        docker compose restart nginx 2>/dev/null || true
        echo -e "${GREEN}✓${NC} nginx 재시작 완료"
      fi
    fi
  fi
) || true

# ── Docker 자동 설치 ─────────────────────────────────────
install_docker() {
  warn "Docker가 설치되어 있지 않습니다."
  read -p "지금 자동으로 설치하시겠습니까? (y/N): " DO_INSTALL
  [[ "$DO_INSTALL" =~ ^[Yy]$ ]] || err "Docker를 먼저 설치하세요: https://docs.docker.com/engine/install/"

  info "Docker 설치 중... (curl -fsSL https://get.docker.com | sh)"
  curl -fsSL https://get.docker.com | sh || err "Docker 자동 설치 실패. 수동으로 설치하세요:\n  https://docs.docker.com/engine/install/"
  ok "Docker 설치 완료"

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

# ── 모바일 앱 서버 주소 업데이트 (v2 WEB_BASE_URL 지원) ────
update_mobile_config() {
  local target="$1"
  if [ ! -f "$MOBILE_CLIENT" ]; then
    warn "모바일 설정 파일이 없습니다: $MOBILE_CLIENT (건너뜁니다)"
    return
  fi

  local base_url="$target"
  if [[ "$base_url" != http://* && "$base_url" != https://* ]]; then
    base_url="http://${base_url}:3000"
  fi
  base_url="${base_url%/}"

  if grep -q "export const WEB_BASE_URL" "$MOBILE_CLIENT"; then
    sed -i "s|export const WEB_BASE_URL = '[^']*'|export const WEB_BASE_URL = '${base_url}'|g" "$MOBILE_CLIENT"
    sed -i "s|export const WEB_BASE_URL = \"[^\"]*\"|export const WEB_BASE_URL = '${base_url}'|g" "$MOBILE_CLIENT"
  else
    sed -i "s|http://[0-9.]*:3001/api|${base_url}/api|g" "$MOBILE_CLIENT"
    sed -i "s|http://[0-9.]*:3000|${base_url}|g" "$MOBILE_CLIENT"
  fi
  ok "모바일 앱 서버 주소 업데이트 완료 → ${base_url}"
}

# ── UFW 방화벽 설정 ─────────────────────────────────────
# Ports 3000/3001 are bound to 127.0.0.1 only — no external access needed
setup_ufw() {
  if command -v ufw >/dev/null 2>&1; then
    info "UFW 방화벽 설정 중..."
    ufw --force reset
    ufw default deny incoming
    ufw default allow outgoing
    ufw allow 22/tcp    # SSH — 항상 허용
    ufw allow 80/tcp    # HTTP (Nginx → HTTPS 리다이렉트)
    ufw allow 443/tcp   # HTTPS (Nginx)
    ufw --force enable
    ok "UFW 방화벽 활성화: 22(SSH), 80(HTTP), 443(HTTPS) 개방 — 나머지 포트 차단"
    warn "3000/3001 포트는 127.0.0.1 전용이므로 UFW 예외 불필요"
  else
    warn "UFW를 찾을 수 없습니다. 직접 설치하려면: apt install ufw"
  fi
}

# ── 백업 실행 함수 ───────────────────────────────────────
do_backup() {
  check_running
  mkdir -p "$BACKUP_DIR"

  [ -f .env ] || err ".env 파일이 없습니다."
  local jwt_secret
  jwt_secret=$(grep "^JWT_SECRET=" .env | cut -d'=' -f2-)
  [ -n "$jwt_secret" ] || err "JWT_SECRET을 읽을 수 없습니다."
  # HMAC-SHA256(JWT_SECRET, "backup-notify") — actual secret is never transmitted
  local notify_token
  notify_token=$(printf '%s' 'backup-notify' | openssl dgst -sha256 -hmac "$jwt_secret" | awk '{print $NF}')

  # 컨테이너 내부에서 백업 생성 (이메일 첨부 보장)
  info "데이터베이스 백업 중..."
  local response
  response=$(curl -s -X POST "http://localhost:3001/api/backup/create-from-shell" \
    -H "X-Notify-Token: $notify_token" \
    -H "Content-Type: application/json")

  local filename
  filename=$(echo "$response" | grep -o '"filename":"[^"]*"' | cut -d'"' -f4)
  [ -n "$filename" ] || err "백업 생성 실패: $response"

  ok "DB 백업 완료: $filename"

  # 컨테이너 → 호스트 로컬 저장
  local db_file="$BACKUP_DIR/$filename"
  docker cp "sheltercare-backend:/app/data/backups/$filename" "$db_file" 2>/dev/null && \
    ok "로컬 저장 완료: backups/$filename" || \
    warn "로컬 저장 실패 (이메일 발송은 완료됨)"

  # 업로드 파일 백업 (.db 단독 백업일 때만 별도 복사; .zip에는 이미 포함됨)
  local ts
  ts=$(echo "$filename" | sed 's/backup_//' | sed -E 's/\.(db|zip)$//')
  if [[ "$filename" == *.db ]]; then
    local up_dir="$BACKUP_DIR/uploads_${ts}"
    info "업로드 파일 백업 중..."
    docker cp sheltercare-backend:/app/uploads "$up_dir" 2>/dev/null && \
      ok "업로드 백업 완료: backups/uploads_${ts}/" || \
      warn "업로드 폴더가 없거나 비어있습니다 (무시)"
  fi

  local count
  count=$(ls "$BACKUP_DIR"/backup_*.zip "$BACKUP_DIR"/backup_*.db 2>/dev/null | wc -l)
  if [ "$count" -gt 30 ]; then
    ls -t "$BACKUP_DIR"/backup_*.zip "$BACKUP_DIR"/backup_*.db 2>/dev/null | tail -n +31 | xargs rm -f
    ok "오래된 백업 정리 완료 (30개 초과분 삭제)"
  fi

  echo ""
  ok "백업 완료 — $db_file"
}

# ── 시스템 진단 & 패키지 현황 ──────────────────────────
do_status() {
  echo ""
  echo -e "${CYAN}${BOLD}╔══════════════════════════════════════════════════╗${NC}"
  echo -e "${CYAN}${BOLD}║       시스템 진단 & 패키지 현황                  ║${NC}"
  echo -e "${CYAN}${BOLD}╚══════════════════════════════════════════════════╝${NC}"
  echo -e "  ${BLUE}$(date '+%Y-%m-%d %H:%M:%S')${NC}"
  echo ""

  # ── ① 시스템 정보 ─────────────────────────────────────
  echo -e "${BOLD}[ 시스템 정보 ]${NC}"
  echo "  호스트명  : $(hostname 2>/dev/null || echo '?')"
  echo "  업타임    : $(uptime -p 2>/dev/null || uptime 2>/dev/null || echo '?')"
  DISK_INFO=$(df -h / 2>/dev/null | awk 'NR==2{print $3"/"$2" ("$5" 사용)"}' || echo '?')
  MEM_INFO=$(free -h 2>/dev/null | awk '/^Mem/{print $3"/"$2}' || echo '?')
  echo "  디스크 /  : $DISK_INFO"
  echo "  메모리    : $MEM_INFO"
  echo ""

  # ── ② 컨테이너 상태 ───────────────────────────────────
  echo -e "${BOLD}[ 컨테이너 상태 ]${NC}"
  for svc in sheltercare-backend sheltercare-frontend sheltercare-nginx; do
    if docker ps --format '{{.Names}}' 2>/dev/null | grep -q "^${svc}$"; then
      STATUS=$(docker ps --format '{{.Names}}\t{{.Status}}' 2>/dev/null | grep "^${svc}" | awk '{$1=""; print $0}' | xargs)
      ok "$svc  ($STATUS)"
    else
      echo -e "  ${RED}✗${NC} $svc — 중지됨"
    fi
  done
  echo ""

  # ── ③ 서비스 헬스 ─────────────────────────────────────
  echo -e "${BOLD}[ 서비스 헬스 ]${NC}"
  if curl -sf --max-time 4 http://localhost:3001/health >/dev/null 2>&1; then
    ok "백엔드 API 정상  (http://localhost:3001/health)"
  else
    echo -e "  ${RED}✗${NC} 백엔드 응답 없음  (http://localhost:3001/health)"
  fi
  HTTP_CODE=$(curl -s -o /dev/null -w "%{http_code}" --max-time 4 http://localhost/ 2>/dev/null || echo "000")
  if [ "$HTTP_CODE" != "000" ]; then
    ok "Nginx 응답 정상  (HTTP $HTTP_CODE)"
  else
    echo -e "  ${RED}✗${NC} Nginx 응답 없음  (http://localhost/)"
  fi
  echo ""

  # ── ④ SMTP 설정 ───────────────────────────────────────
  echo -e "${BOLD}[ 이메일(SMTP) 설정 ]${NC}"
  if [ -f .env ]; then
    _SMTP_HOST=$(grep '^SMTP_HOST=' .env | cut -d= -f2-)
    _SMTP_USER=$(grep '^SMTP_USER=' .env | cut -d= -f2-)
    _SMTP_PASS=$(grep '^SMTP_PASS=' .env | cut -d= -f2-)
    if [ -n "$_SMTP_HOST" ] && [ -n "$_SMTP_USER" ] && [ -n "$_SMTP_PASS" ]; then
      ok "SMTP 설정됨  (서버: $_SMTP_HOST / 계정: $_SMTP_USER)"
    else
      warn "SMTP 미설정 — 이메일 알림·백업 발송 비활성"
      [ -z "$_SMTP_HOST" ] && echo "       SMTP_HOST 없음"
      [ -z "$_SMTP_USER" ] && echo "       SMTP_USER 없음"
      [ -z "$_SMTP_PASS" ] && echo "       SMTP_PASS 없음"
    fi
  else
    warn ".env 파일 없음"
  fi
  echo ""

  # ── ⑤ SSL 인증서 ──────────────────────────────────────
  echo -e "${BOLD}[ SSL 인증서 ]${NC}"
  _FRONTEND_URL=""
  [ -f .env ] && _FRONTEND_URL=$(grep '^FRONTEND_URL=' .env | cut -d= -f2-)
  if echo "$_FRONTEND_URL" | grep -q '^https://'; then
    _DOMAIN=$(echo "$_FRONTEND_URL" | sed 's|https://||;s|/.*||')
    _CERT="/etc/letsencrypt/live/$_DOMAIN/cert.pem"
    if [ -f "$_CERT" ]; then
      _EXPIRY_STR=$(openssl x509 -enddate -noout -in "$_CERT" 2>/dev/null | cut -d= -f2)
      _EXPIRY_TS=$(date -d "$_EXPIRY_STR" +%s 2>/dev/null || date -j -f "%b %d %T %Y %Z" "$_EXPIRY_STR" +%s 2>/dev/null || echo "0")
      _NOW_TS=$(date +%s)
      _DAYS_LEFT=$(( (_EXPIRY_TS - _NOW_TS) / 86400 ))
      if [ "$_DAYS_LEFT" -gt 30 ]; then
        ok "SSL 인증서 유효  ($_DAYS_LEFT일 남음)"
        echo "       도메인   : $_DOMAIN"
        echo "       만료일   : $_EXPIRY_STR"
      elif [ "$_DAYS_LEFT" -gt 0 ]; then
        warn "SSL 인증서 곧 만료  ($_DAYS_LEFT일 남음) — 갱신 필요"
        echo "       만료일   : $_EXPIRY_STR"
      else
        echo -e "  ${RED}✗${NC} SSL 인증서 만료됨  (만료: $_EXPIRY_STR)"
      fi
      # 자동 갱신 cron 확인
      if crontab -l 2>/dev/null | grep -q 'sheltercare-ssl-renew'; then
        ok "SSL 자동 갱신 cron 등록됨  (매일 03:17)"
      else
        warn "SSL 자동 갱신 cron 없음"
      fi
    else
      warn "SSL 인증서 파일 없음  ($_CERT)"
      info "8번 메뉴에서 SSL 설치를 진행하세요."
    fi
  else
    warn "HTTPS 미설정  (현재: ${_FRONTEND_URL:-설정 없음})"
    info "8번 메뉴에서 SSL 설치를 진행하세요."
  fi
  echo ""

  # ── ⑥ 방화벽 ─────────────────────────────────────────
  echo -e "${BOLD}[ 방화벽(UFW) ]${NC}"
  if command -v ufw >/dev/null 2>&1; then
    _UFW_STATUS=$(ufw status 2>/dev/null | head -1)
    if echo "$_UFW_STATUS" | grep -q "active"; then
      ok "UFW 활성화됨"
      # 필수 포트 확인
      for _port in 22 80 443; do
        if ufw status 2>/dev/null | grep -qE "^${_port}[/ ]"; then
          ok "  포트 ${_port} 허용됨"
        else
          warn "  포트 ${_port} 규칙 없음 (SSH/HTTP/HTTPS 접속 영향 가능)"
        fi
      done
      # 불필요한 포트 경고
      if ufw status 2>/dev/null | grep -qE '^3000[/ ]|^3001[/ ]'; then
        warn "포트 3000/3001이 외부에 열려있습니다  (127.0.0.1 바인딩으로 불필요 — 닫기 권장)"
      fi
    else
      warn "UFW 비활성 — 방화벽 설정 권장 (1번 또는 수동 설정)"
    fi
  else
    warn "UFW 없음  (apt install ufw 설치 권장)"
  fi
  echo ""

  # ── ⑦ 패키지 현황 ────────────────────────────────────
  echo -e "${BOLD}[ npm 패키지 현황 ]${NC}"
  info "npm 레지스트리에서 최신 버전 조회 중... (인터넷 필요)"
  echo ""

  _HAS_UPDATES=0

  check_pkg() {
    local _label="$1" _pkg="$2" _pkg_json="$3"
    [ -f "$_pkg_json" ] || return
    local _declared
    _declared=$(grep "\"$_pkg\"" "$_pkg_json" 2>/dev/null | head -1 \
      | sed 's/.*: *"//;s/[^0-9.].*//')
    [ -z "$_declared" ] && return
    local _latest
    _latest=$(curl -sf --max-time 6 "https://registry.npmjs.org/${_pkg}/latest" 2>/dev/null \
      | grep -o '"version":"[^"]*"' | head -1 | cut -d'"' -f4)
    if [ -z "$_latest" ]; then
      echo -e "  ${YELLOW}?${NC}  $_label / $_pkg  현재: ^$_declared  최신: (조회 실패)"
      return
    fi
    # 메이저 버전 비교
    _cur_major=$(echo "$_declared" | cut -d. -f1)
    _lat_major=$(echo "$_latest" | cut -d. -f1)
    if [ "$_declared" = "$_latest" ]; then
      echo -e "  ${GREEN}✓${NC}  $_label / $_pkg  현재: $_declared  최신: $_latest"
    elif [ "$_cur_major" != "$_lat_major" ]; then
      echo -e "  ${RED}↑↑${NC} $_label / $_pkg  현재: ^$_declared  최신: $_latest  ${RED}(메이저 업그레이드 — 수동 검토 필요)${NC}"
      _HAS_UPDATES=1
    else
      echo -e "  ${YELLOW}↑${NC}  $_label / $_pkg  현재: ^$_declared  최신: $_latest  (마이너/패치 업데이트 가능)"
      _HAS_UPDATES=1
    fi
  }

  check_pkg "frontend" "next"           "frontend/package.json"
  check_pkg "frontend" "react"          "frontend/package.json"
  check_pkg "frontend" "tailwindcss"    "frontend/package.json"
  check_pkg "backend"  "express"        "backend/package.json"
  check_pkg "backend"  "@prisma/client" "backend/package.json"
  check_pkg "backend"  "helmet"         "backend/package.json"
  check_pkg "backend"  "jsonwebtoken"   "backend/package.json"

  echo ""
  if [ "$_HAS_UPDATES" = "1" ]; then
    warn "업데이트 가능한 패키지가 있습니다."
    echo ""
    echo -e "  ${BLUE}▸${NC} ${BOLD}마이너/패치 업데이트${NC} (package.json ^ 범위 내, 안전):"
    echo "       2번 메뉴 → '시스템 업데이트' 실행"
    echo "       → Docker 빌드 시 npm install이 자동으로 최신 호환 버전 설치"
    echo ""
    echo -e "  ${BLUE}▸${NC} ${BOLD}메이저 업그레이드${NC} (Next.js 15→16 등, 호환성 변경 가능):"
    echo "       backend/package.json 또는 frontend/package.json 수동 수정 후"
    echo "       2번 메뉴 → '시스템 업데이트' 실행"
  else
    ok "모든 패키지가 최신 버전입니다."
  fi
  echo ""
}

# ════════════════════════════════════════════════════════
# 메뉴
# ════════════════════════════════════════════════════════
echo -e "${BOLD}무엇을 하시겠습니까?${NC}"
echo ""
echo "  1) 새로 설치       (처음 설치하는 경우)"
echo "  2) 시스템 업데이트  (이미 설치된 경우 — 데이터 유지)"
echo "  3) 백업 만들기     (DB + 업로드 파일 로컬 저장)"
echo "  4) 백업에서 복원   (저장된 백업으로 DB 되돌리기)"
echo "  5) 모바일 앱 빌드  (Android APK / iOS EAS 빌드)"
echo "  6) 로그 보기       (백엔드 / 프론트엔드 로그)"
echo "  7) IP 접근 관리    (포트 3000/3001 열기 · 닫기)"
echo "  8) SSL 인증서 설치  (Let's Encrypt HTTPS 설정)"
echo "  9) 시스템 진단 & 패키지 현황  (보안·상태·라이브러리 버전)"
echo ""
read -p "선택 (1-9): " CHOICE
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
  echo -e "${BOLD}━━━ 이메일 (SMTP) 설정 — 선택 사항 ━━━━━━━━${NC}"
  echo -e "${YELLOW}ℹ  백업 이메일 전송(수동·자동 모두) 및 비밀번호 재설정에 사용됩니다.${NC}"
  echo -e "${YELLOW}   건너뛰려면 Enter를 누르세요. 나중에 시스템 관리 페이지에서 변경 가능합니다.${NC}"
  echo ""
  read -p "SMTP 서버 주소 (예: smtp.gmail.com): " SMTP_HOST
  if [ -n "$SMTP_HOST" ]; then
    read -p "SMTP 포트 (기본: 587): " SMTP_PORT
    SMTP_PORT="${SMTP_PORT:-587}"
    read -p "SMTP 사용자 이메일: " SMTP_USER
    read -s -p "SMTP 비밀번호 (앱 비밀번호): " SMTP_PASS
    echo ""
    read -p "발신자 이메일 (예: noreply@example.com): " SMTP_FROM
    read -p "백업 수신 이메일: " BACKUP_EMAIL
    ok "이메일 설정 완료"
  else
    SMTP_PORT="587"
    SMTP_USER=""
    SMTP_PASS=""
    SMTP_FROM=""
    BACKUP_EMAIL=""
    warn "이메일 설정을 건너뜁니다. 나중에 .env 파일에서 직접 설정할 수 있습니다."
  fi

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

# SMTP 이메일 설정 (백업 발송 및 비밀번호 재설정)
SMTP_HOST=${SMTP_HOST}
SMTP_PORT=${SMTP_PORT}
SMTP_USER=${SMTP_USER}
SMTP_PASS=${SMTP_PASS}
SMTP_FROM=${SMTP_FROM:-noreply@example.com}
BACKUP_EMAIL=${BACKUP_EMAIL}
EOF
  chmod 600 .env

  ok ".env 파일 생성 완료"

  # 모바일 앱 서버 주소 업데이트
  info "모바일 앱 서버 주소 업데이트 중..."
  update_mobile_config "$SERVER_IP"

  # UFW 방화벽 설정
  setup_ufw

  info "Docker 이미지 빌드 및 컨테이너 시작 중... (처음에는 시간이 걸립니다)"
  docker compose up -d --build

  wait_healthy
  cleanup_admin_vars

  echo ""
  echo -e "${GREEN}${BOLD}╔══════════════════════════════════════════╗${NC}"
  echo -e "${GREEN}${BOLD}║         설치가 완료되었습니다! ✓         ║${NC}"
  echo -e "${GREEN}${BOLD}╚══════════════════════════════════════════╝${NC}"
  echo ""
  echo -e "  웹 접속 주소:   ${CYAN}${BOLD}http://${SERVER_IP}:3000${NC}"
  echo -e "  이메일:         ${BOLD}${ADMIN_EMAIL}${NC}"
  echo -e "  비밀번호:       (입력하신 비밀번호)"
  echo ""
  echo -e "${BOLD}━━━ 주요 파일 경로 안내 ━━━━━━━━━━━━━━━━━━━━${NC}"
  echo -e "  프로젝트 폴더:      ${CYAN}$(pwd)${NC}"
  echo -e "  환경설정 (.env):    ${CYAN}$(pwd)/.env${NC}"
  echo -e "  백업 저장 폴더:     ${CYAN}$(pwd)/backups${NC}"
  echo -e "  업로드 사진 폴더:   ${CYAN}$(pwd)/backend/uploads${NC}"
  echo -e "  모바일 APK 배포 위치: ${CYAN}${BOLD}$(pwd)/frontend/public/CARE-v2.apk${NC}"
  echo -e "  앱 다운로드 링크:   ${GREEN}${BOLD}https://<내도메인>/api/system/mobile-apk${NC}"
  echo -e "  ${YELLOW}※ 시스템 관리 → '모바일 앱 다운로드 · 배포 링크 관리'에서 위 링크를 입력하세요.${NC}"
  echo ""
  echo -e "  ${YELLOW}모바일 APK를 빌드하려면: ${BOLD}sudo bash install.sh → 5번${NC}"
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
    info "최신 코드 가져오는 중 (GitHub → 서버)..."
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

  # ── git pull 후 SSL 설정 복원 ────────────────────────
  # git reset --hard가 nginx.conf를 HTTP-only로 되돌리므로
  # .env에 https가 설정되어 있으면 SSL nginx.conf 재생성
  ENV_FRONTEND_URL=$(grep '^FRONTEND_URL=' .env 2>/dev/null | cut -d= -f2- | tr -d '[:space:]')
  if echo "$ENV_FRONTEND_URL" | grep -q '^https://'; then
    SSL_DOMAIN=$(echo "$ENV_FRONTEND_URL" | sed 's|https://||' | sed 's|/.*||')
    if [ -f "/etc/letsencrypt/live/$SSL_DOMAIN/fullchain.pem" ]; then
      info "SSL nginx.conf 복원 중 (도메인: $SSL_DOMAIN)..."
      cat > nginx.conf << SSLNGINXEOF
events {
  worker_connections 1024;
}

http {
  server_tokens off;
  include       /etc/nginx/mime.types;
  default_type  application/octet-stream;

  upstream frontend { server frontend:3000; }
  upstream backend  { server backend:3001; }

  server {
    listen 80;
    server_name ${SSL_DOMAIN};
    return 301 https://\$host\$request_uri;
  }

  server {
    listen 443 ssl;
    server_name ${SSL_DOMAIN};

    ssl_certificate     /etc/letsencrypt/live/${SSL_DOMAIN}/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/${SSL_DOMAIN}/privkey.pem;
    ssl_protocols       TLSv1.2 TLSv1.3;
    ssl_ciphers         HIGH:!aNULL:!MD5;
    add_header Strict-Transport-Security "max-age=31536000; includeSubDomains" always;
    add_header X-Content-Type-Options "nosniff" always;
    add_header X-Frame-Options "DENY" always;
    add_header Referrer-Policy "strict-origin-when-cross-origin" always;

    location ~* ^/api/backup/create-from-shell(/|\$) {
      return 403;
    }

    location = /api/backup/upload-restore {
      proxy_pass         http://backend;
      proxy_set_header   Host \$host;
      proxy_set_header   X-Real-IP \$remote_addr;
      proxy_set_header   X-Forwarded-For \$proxy_add_x_forwarded_for;
      proxy_set_header   X-Forwarded-Proto \$scheme;
      client_max_body_size 512m;
      proxy_read_timeout   300s;
      proxy_send_timeout   300s;
    }

    location = /api/backup/upload-complete {
      proxy_pass         http://backend;
      proxy_set_header   Host \$host;
      proxy_set_header   X-Real-IP \$remote_addr;
      proxy_set_header   X-Forwarded-For \$proxy_add_x_forwarded_for;
      proxy_set_header   X-Forwarded-Proto \$scheme;
      proxy_read_timeout   300s;
      proxy_send_timeout   300s;
    }

    location /api/ {
      proxy_pass         http://backend;
      proxy_set_header   Host \$host;
      proxy_set_header   X-Real-IP \$remote_addr;
      proxy_set_header   X-Forwarded-For \$proxy_add_x_forwarded_for;
      proxy_set_header   X-Forwarded-Proto \$scheme;
      client_max_body_size 25m;
    }

    location /uploads/ {
      proxy_pass         http://backend;
      proxy_set_header   Host \$host;
      proxy_set_header   X-Real-IP \$remote_addr;
      proxy_set_header   X-Forwarded-For \$proxy_add_x_forwarded_for;
      proxy_set_header   X-Forwarded-Proto \$scheme;
    }

    location / {
      proxy_pass         http://frontend;
      proxy_set_header   Host \$host;
      proxy_set_header   X-Real-IP \$remote_addr;
      proxy_set_header   X-Forwarded-For \$proxy_add_x_forwarded_for;
      proxy_set_header   X-Forwarded-Proto \$scheme;
      proxy_set_header   x-middleware-subrequest "";
      proxy_http_version 1.1;
      proxy_set_header   Upgrade \$http_upgrade;
      proxy_set_header   Connection 'upgrade';
      proxy_cache_bypass \$http_upgrade;
    }
  }
}
SSLNGINXEOF
      ok "SSL nginx.conf 복원 완료"
    fi
  fi

  # .env에서 FRONTEND_URL을 읽어 모바일 앱 설정 자동 동기화
  STORED_URL=$(grep "^FRONTEND_URL=" .env | cut -d'=' -f2- | tr -d '[:space:]' 2>/dev/null || echo "")
  if [ -n "$STORED_URL" ]; then
    info "모바일 앱 서버 주소 동기화 중..."
    update_mobile_config "$STORED_URL"
  fi

  info "Docker 이미지 재빌드 및 재시작 중..."
  docker compose up -d --build

  wait_healthy

  echo ""
  echo -e "${GREEN}${BOLD}╔══════════════════════════════════════════╗${NC}"
  echo -e "${GREEN}${BOLD}║       업데이트가 완료되었습니다! ✓       ║${NC}"
  echo -e "${GREEN}${BOLD}╚══════════════════════════════════════════╝${NC}"
  echo ""
  [ -n "$STORED_IP" ] && echo -e "  웹 접속 주소:   ${CYAN}${BOLD}http://${STORED_IP}:3000${NC}" && echo ""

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
  ls -lh "$BACKUP_DIR"/backup_*.zip "$BACKUP_DIR"/backup_*.db 2>/dev/null || true

# ════════════════════════════════════════════════════════
# 4번 — 백업에서 복원 (.zip 전체 백업 & .db 백업 모두 지원)
# ════════════════════════════════════════════════════════
elif [ "$CHOICE" = "4" ]; then

  echo -e "${BOLD}━━━ 백업에서 복원 ━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"
  echo ""

  check_running

  if [ ! -d "$BACKUP_DIR" ] || [ -z "$(ls "$BACKUP_DIR"/*.zip "$BACKUP_DIR"/*.db 2>/dev/null)" ]; then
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
  done < <(ls -t "$BACKUP_DIR"/*.zip "$BACKUP_DIR"/*.db 2>/dev/null)

  echo ""
  read -p "복원할 번호를 입력하세요 (취소: Enter): " SEL
  [ -z "$SEL" ] && { echo "취소되었습니다."; exit 0; }

  SELECTED="${BACKUP_FILES[$SEL]}"
  [ -z "$SELECTED" ] && err "잘못된 번호입니다."

  echo ""
  warn "현재 DB 데이터가 선택한 백업으로 교체됩니다!"
  warn "복원 전 현재 상태를 자동 백업합니다..."
  echo ""

  ts=$(date '+%Y%m%d_%H%M%S')
  docker cp sheltercare-backend:/app/data/dev.db "$BACKUP_DIR/before_restore_${ts}.db" && \
    ok "현재 상태 백업 완료: backups/before_restore_${ts}.db" || \
    warn "현재 상태 백업 실패 (무시하고 계속)"

  read -p "정말 복원하시겠습니까? (y/N): " CONFIRM
  [[ "$CONFIRM" =~ ^[Yy]$ ]] || { echo "취소되었습니다."; exit 0; }

  info "백업 파일 복원 중: $(basename "$SELECTED")"
  docker exec sheltercare-backend rm -f /app/data/dev.db-wal /app/data/dev.db-shm 2>/dev/null || true
  if [[ "$SELECTED" == *.zip ]]; then
    TMP_RESTORE="/tmp/care_restore_${ts}"
    rm -rf "$TMP_RESTORE" && mkdir -p "$TMP_RESTORE"
    unzip -qo "$SELECTED" -d "$TMP_RESTORE" || err "ZIP 압축 해제 실패 (unzip 패키지가 필요합니다)"
    [ -f "$TMP_RESTORE/dev.db" ] || err "ZIP 파일 안에 dev.db가 없습니다."
    docker cp "$TMP_RESTORE/dev.db" sheltercare-backend:/app/data/dev.db || err "DB 복원 실패"
    if [ -d "$TMP_RESTORE/uploads" ]; then
      docker cp "$TMP_RESTORE/uploads/." sheltercare-backend:/app/uploads/ || warn "업로드 사진 복원 중 일부 경고 발생"
    fi
    rm -rf "$TMP_RESTORE"
  else
    docker cp "$SELECTED" sheltercare-backend:/app/data/dev.db || err "복원 실패"
  fi

  info "백엔드 재시작 중..."
  docker compose restart backend
  wait_healthy

  echo ""
  echo -e "${GREEN}${BOLD}╔══════════════════════════════════════════╗${NC}"
  echo -e "${GREEN}${BOLD}║         복원이 완료되었습니다! ✓         ║${NC}"
  echo -e "${GREEN}${BOLD}╚══════════════════════════════════════════╝${NC}"
  echo ""

# ════════════════════════════════════════════════════════
# 5번 — 모바일 앱 빌드 (Android APK)
# ════════════════════════════════════════════════════════
elif [ "$CHOICE" = "5" ]; then

  echo -e "${BOLD}━━━ 모바일 앱 빌드 (Android APK) ━━━━━━━━━━━━${NC}"
  echo ""

  # Node.js 확인
  if ! command -v node >/dev/null 2>&1; then
    warn "Node.js가 설치되어 있지 않습니다."
    read -p "지금 자동으로 설치하시겠습니까? (y/N): " DO_NODE
    if [[ "$DO_NODE" =~ ^[Yy]$ ]]; then
      info "Node.js 20 LTS 설치 중..."
      curl -fsSL https://deb.nodesource.com/setup_20.x | bash - 2>&1 | tail -5
      apt-get install -y nodejs 2>&1 | tail -3
      ok "Node.js 설치 완료: $(node -v)"
    else
      err "Node.js가 필요합니다. https://nodejs.org 에서 설치하세요."
    fi
  else
    ok "Node.js 확인: $(node -v)"
  fi

  # npm 확인
  command -v npm >/dev/null 2>&1 || err "npm이 없습니다. Node.js를 재설치하세요."
  ok "npm 확인: $(npm -v)"

  # EAS CLI 확인
  if ! command -v eas >/dev/null 2>&1; then
    info "EAS CLI 설치 중..."
    npm install -g eas-cli 2>&1 | tail -3
    ok "EAS CLI 설치 완료"
  else
    ok "EAS CLI 확인: $(eas --version 2>/dev/null | head -1)"
  fi

  # mobile 폴더 존재 확인
  [ -d "$MOBILE_DIR" ] || err "mobile/ 폴더가 없습니다. 저장소 루트에서 실행하세요."

  # .env에서 서버 주소 (https://도메인 또는 http://IP:3000) 읽기
  STORED_URL=""
  if [ -f .env ]; then
    STORED_URL=$(grep "^FRONTEND_URL=" .env | cut -d'=' -f2- | tr -d '[:space:]' 2>/dev/null || echo "")
  fi

  # 서버 URL 확인 / 수동 입력
  if [ -n "$STORED_URL" ]; then
    echo -e "  현재 서버 주소: ${CYAN}${BOLD}${STORED_URL}${NC}"
    read -p "이 서버 주소를 사용하시겠습니까? (Y/n): " USE_STORED
    if [[ "$USE_STORED" =~ ^[Nn]$ ]]; then
      read -p "새 서버 주소를 입력하세요 (예: https://carekorea.cloud): " STORED_URL
    fi
  else
    read -p "서버 주소를 입력하세요 (예: https://carekorea.cloud): " STORED_URL
    [ -n "$STORED_URL" ] || err "서버 주소는 필수입니다."
  fi

  # 모바일 설정 업데이트
  info "모바일 앱 서버 주소 업데이트 중..."
  update_mobile_config "$STORED_URL"

  # npm install
  info "모바일 패키지 설치 중..."
  cd "$MOBILE_DIR"
  npm install 2>&1 | tail -5
  ok "패키지 설치 완료"

  echo ""
  echo -e "${BOLD}━━━ 빌드 방식 선택 ━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"
  echo ""
  echo "  a) Android — EAS Build (Expo 클라우드 빌드) — Expo 계정 필요"
  echo "  b) Android — 로컬 빌드 (expo prebuild + gradle) — Android SDK 필요"
  echo "  c) Expo Go용 개발 서버만 시작 (빌드 없이 즉시 테스트)"
  echo "  d) iOS — EAS Cloud Build (TestFlight / App Store용 .ipa, Apple Developer 계정 필요)"
  echo ""
  read -p "선택 (a/b/c/d): " BUILD_TYPE
  echo ""

  if [ "$BUILD_TYPE" = "a" ]; then
    # ── EAS Cloud Build ──
    echo -e "${YELLOW}EAS 빌드는 Expo 계정 로그인이 필요합니다.${NC}"
    echo ""
    info "EAS 로그인 (계정이 없으면 https://expo.dev 에서 무료 가입)..."
    eas login || err "EAS 로그인 실패"
    ok "EAS 로그인 완료"

    info "APK 빌드 시작 중... (클라우드에서 빌드됩니다 — 약 5~15분 소요)"
    eas build --platform android --profile preview --non-interactive 2>&1 || \
      err "EAS 빌드 실패. 'eas.json' 파일을 확인하거나 https://expo.dev 대시보드를 확인하세요."

    echo ""
    echo -e "${GREEN}${BOLD}╔══════════════════════════════════════════╗${NC}"
    echo -e "${GREEN}${BOLD}║     EAS 빌드가 시작되었습니다! ✓         ║${NC}"
    echo -e "${GREEN}${BOLD}╚══════════════════════════════════════════╝${NC}"
    echo ""
    echo -e "  ${CYAN}https://expo.dev${NC} 에서 빌드 진행 상황을 확인하세요."
    echo -e "  완료되면 APK 다운로드 링크가 제공됩니다."
    echo ""

  elif [ "$BUILD_TYPE" = "b" ]; then
    # ── 로컬 빌드 ──
    if ! command -v java >/dev/null 2>&1; then
      warn "Java가 설치되어 있지 않습니다. Android 로컬 빌드에는 JDK 17이 필요합니다."
      read -p "지금 JDK 17을 설치하시겠습니까? (y/N): " DO_JDK
      if [[ "$DO_JDK" =~ ^[Yy]$ ]]; then
        apt-get install -y openjdk-17-jdk 2>&1 | tail -5
        ok "JDK 17 설치 완료"
      else
        err "Java가 필요합니다. 수동으로 설치하세요: apt install openjdk-17-jdk"
      fi
    else
      ok "Java 확인: $(java -version 2>&1 | head -1)"
    fi

    # Android SDK 자동 확인 및 설치
    ANDROID_SDK_DIR="${ANDROID_HOME:-/opt/android-sdk}"
    if [ ! -d "$ANDROID_SDK_DIR/platforms/android-36" ] && [ ! -d "$ANDROID_SDK_DIR/platform-tools" ]; then
      warn "Android SDK가 설치되어 있지 않습니다 ($ANDROID_SDK_DIR)."
      read -p "지금 Android SDK (약 4GB)를 자동으로 설치하시겠습니까? (Y/n): " DO_SDK
      if [[ ! "$DO_SDK" =~ ^[Nn]$ ]]; then
        info "필수 유틸리티(unzip, wget) 설치 중..."
        apt-get update -qq && apt-get install -y unzip wget 2>&1 | tail -3
        mkdir -p "$ANDROID_SDK_DIR/cmdline-tools"
        if [ ! -x "$ANDROID_SDK_DIR/cmdline-tools/latest/bin/sdkmanager" ]; then
          info "Android Command-line Tools 다운로드 중..."
          wget -q "https://dl.google.com/android/repository/commandlinetools-linux-11076708_latest.zip" -O /tmp/android-cmdline-tools.zip \
            || err "Android Command-line Tools 다운로드 실패"
          rm -rf "$ANDROID_SDK_DIR/cmdline-tools/latest" "$ANDROID_SDK_DIR/cmdline-tools/cmdline-tools"
          unzip -q /tmp/android-cmdline-tools.zip -d "$ANDROID_SDK_DIR/cmdline-tools"
          mv "$ANDROID_SDK_DIR/cmdline-tools/cmdline-tools" "$ANDROID_SDK_DIR/cmdline-tools/latest"
          rm -f /tmp/android-cmdline-tools.zip
        fi
        export ANDROID_HOME="$ANDROID_SDK_DIR"
        export ANDROID_SDK_ROOT="$ANDROID_SDK_DIR"
        export PATH="$ANDROID_HOME/cmdline-tools/latest/bin:$ANDROID_HOME/platform-tools:$PATH"
        info "Android SDK 라이선스 동의 및 필수 패키지 설치 중... (약 3~5분 소요)"
        yes | sdkmanager --licenses >/dev/null 2>&1 || true
        sdkmanager "platform-tools" "platforms;android-36" "build-tools;36.0.0" "ndk;27.1.12297006" 2>&1 | tail -10 \
          || err "Android SDK 패키지 설치 실패"
        if ! grep -q "ANDROID_HOME=" ~/.bashrc 2>/dev/null; then
          echo "export ANDROID_HOME=$ANDROID_SDK_DIR" >> ~/.bashrc
          echo 'export ANDROID_SDK_ROOT=$ANDROID_HOME' >> ~/.bashrc
          echo 'export PATH="$ANDROID_HOME/cmdline-tools/latest/bin:$ANDROID_HOME/platform-tools:$PATH"' >> ~/.bashrc
        fi
        ok "Android SDK 설치 완료: $ANDROID_SDK_DIR"
      else
        err "Android SDK가 필요합니다. 설치 후 다시 시도하세요."
      fi
    else
      export ANDROID_HOME="$ANDROID_SDK_DIR"
      export ANDROID_SDK_ROOT="$ANDROID_SDK_DIR"
      export PATH="$ANDROID_HOME/cmdline-tools/latest/bin:$ANDROID_HOME/platform-tools:$PATH"
      ok "Android SDK 확인: $ANDROID_SDK_DIR"
    fi

    info "Expo prebuild 실행 중 (android 네이티브 프로젝트 생성)..."
    npx expo prebuild --platform android --clean 2>&1 | tail -10

    # local.properties에 sdk.dir 명시 (Gradle SDK 경로 인식 보장)
    echo "sdk.dir=$ANDROID_HOME" > "$MOBILE_DIR/android/local.properties"

    # Gradle 메모리(OOM 방지) 및 arm64-v8a 최적화 적용
    if [ -f "$MOBILE_DIR/android/gradle.properties" ]; then
      sed -i 's|^org.gradle.jvmargs=.*|org.gradle.jvmargs=-Xmx4096m -XX:MaxMetaspaceSize=1024m|g' "$MOBILE_DIR/android/gradle.properties"
      sed -i 's|^reactNativeArchitectures=.*|reactNativeArchitectures=arm64-v8a|g' "$MOBILE_DIR/android/gradle.properties"
      ok "Gradle 빌드 최적화 완료 (Xmx4096m / arm64-v8a)"
    fi

    info "Gradle APK 빌드 중... (처음에는 시간이 걸립니다)"
    cd android
    ./gradlew assembleRelease --no-daemon 2>&1 | tail -20
    cd ..

    APK_PATH="$MOBILE_DIR/android/app/build/outputs/apk/release/app-release.apk"
    ROOT_DIR="$(dirname "$MOBILE_DIR")"
    PUBLIC_APK="$ROOT_DIR/frontend/public/CARE-v2.apk"
    if [ -f "$APK_PATH" ]; then
      cp "$APK_PATH" "$MOBILE_DIR/CARE-v2.apk"
      mkdir -p "$ROOT_DIR/frontend/public"
      cp "$APK_PATH" "$PUBLIC_APK"
      chmod 644 "$PUBLIC_APK" "$MOBILE_DIR/CARE-v2.apk" 2>/dev/null || true
      CLEAN_URL="${STORED_URL%/}"
      echo ""
      echo -e "${GREEN}${BOLD}╔══════════════════════════════════════════╗${NC}"
      echo -e "${GREEN}${BOLD}║       APK 빌드 및 배포 준비 완료! ✓      ║${NC}"
      echo -e "${GREEN}${BOLD}╚══════════════════════════════════════════╝${NC}"
      echo ""
      echo -e "  원본 APK 위치:      ${CYAN}${BOLD}${MOBILE_DIR}/CARE-v2.apk${NC}"
      echo -e "  웹 배포 APK 위치:   ${CYAN}${BOLD}${PUBLIC_APK}${NC}"
      echo -e "  다운로드 링크:      ${GREEN}${BOLD}${CLEAN_URL}/api/system/mobile-apk${NC}"
      echo ""
      echo -e "  ${YELLOW}적용 방법:${NC}"
      echo -e "  1) 웹 관리자 → ${BOLD}시스템 관리 → 모바일 앱 다운로드 · 배포 링크 관리${NC}에 위 링크 저장"
      echo -e "  2) 직원들은 ${BOLD}내 프로필${NC} 페이지 또는 앱 내 업데이트 팝업에서 바로 다운로드 가능"
      echo ""
    else
      err "APK 파일을 찾을 수 없습니다. Gradle 빌드 로그를 확인하세요."
    fi

  elif [ "$BUILD_TYPE" = "c" ]; then
    # ── 개발 서버 (Expo Go) ──
    echo ""
    echo -e "${CYAN}${BOLD}Expo Go 개발 서버를 시작합니다.${NC}"
    echo ""
    echo -e "  ${BOLD}사전 준비:${NC}"
    echo -e "  1) Android/iOS 기기에 'Expo Go' 앱 설치"
    echo -e "     Android: https://play.google.com/store/apps/details?id=host.exp.exponent"
    echo -e "     iOS:     https://apps.apple.com/app/expo-go/id982107779"
    echo -e "  2) 기기와 이 서버가 ${BOLD}같은 WiFi${NC}에 연결되어 있어야 합니다"
    echo ""
    read -p "개발 서버를 시작하시겠습니까? (Y/n): " DO_START
    [[ "$DO_START" =~ ^[Nn]$ ]] && { echo "취소되었습니다."; exit 0; }

    echo ""
    info "Expo 개발 서버 시작 중... (Ctrl+C로 종료)"
    echo ""
    npx expo start --clear

  elif [ "$BUILD_TYPE" = "d" ]; then
    # ── iOS EAS Cloud Build (TestFlight / App Store) ──
    echo -e "${YELLOW}iOS 빌드는 Expo 계정 + Apple Developer 계정(연 \$99)이 필요합니다.${NC}"
    echo ""
    info "EAS 로그인 (계정이 없으면 https://expo.dev 에서 무료 가입)..."
    eas login || err "EAS 로그인 실패"
    ok "EAS 로그인 완료"

    info "iOS (.ipa) 클라우드 빌드 시작 중... (약 10~20분 소요)"
    eas build --platform ios --profile production 2>&1 || \
      err "iOS EAS 빌드 실패. https://expo.dev 대시보드를 확인하세요."

    echo ""
    echo -e "${GREEN}${BOLD}╔══════════════════════════════════════════╗${NC}"
    echo -e "${GREEN}${BOLD}║     iOS EAS 빌드 완료! ✓                 ║${NC}"
    echo -e "${GREEN}${BOLD}╚══════════════════════════════════════════╝${NC}"
    echo ""
    echo -e "  ${YELLOW}TestFlight 배포 방법:${NC}"
    echo -e "  1) ${BOLD}eas submit --platform ios --latest${NC} 로 App Store Connect에 업로드"
    echo -e "  2) TestFlight 공개/내부 링크를 생성"
    echo -e "  3) 웹 관리자 → ${BOLD}시스템 관리 → 모바일 앱 다운로드 · 배포 링크 관리${NC}의"
    echo -e "     ${CYAN}iOS 다운로드 URL${NC} 칸에 TestFlight 링크를 저장하세요."
    echo ""

  else
    warn "잘못된 선택입니다. a/b/c/d 중에서 입력하세요."
    exit 1
  fi

  cd "$(dirname "$MOBILE_DIR")"

# ════════════════════════════════════════════════════════
# 6번 — 로그 보기
# ════════════════════════════════════════════════════════
elif [ "$CHOICE" = "6" ]; then

  echo -e "${BOLD}━━━ 로그 보기 ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"
  echo ""
  echo "  a) 백엔드 로그    (실시간 — Ctrl+C로 종료)"
  echo "  b) 프론트엔드 로그 (실시간 — Ctrl+C로 종료)"
  echo "  c) 전체 로그      (백엔드 + 프론트엔드 동시)"
  echo "  d) 백엔드 최근 200줄"
  echo "  e) 프론트엔드 최근 200줄"
  echo ""
  read -p "선택 (a/b/c/d/e): " LOG_CHOICE
  echo ""

  check_running

  case "$LOG_CHOICE" in
    a)
      info "백엔드 실시간 로그 (Ctrl+C로 종료)"
      echo ""
      docker compose logs -f --tail=50 backend
      ;;
    b)
      info "프론트엔드 실시간 로그 (Ctrl+C로 종료)"
      echo ""
      docker compose logs -f --tail=50 frontend
      ;;
    c)
      info "전체 실시간 로그 (Ctrl+C로 종료)"
      echo ""
      docker compose logs -f --tail=50
      ;;
    d)
      info "백엔드 최근 200줄"
      echo ""
      docker compose logs --tail=200 backend
      ;;
    e)
      info "프론트엔드 최근 200줄"
      echo ""
      docker compose logs --tail=200 frontend
      ;;
    *)
      warn "잘못된 선택입니다. a~e 중에서 입력하세요."
      exit 1
      ;;
  esac

# ════════════════════════════════════════════════════════
# 7번 — IP 접근 관리 (UFW 포트 3000/3001)
# ════════════════════════════════════════════════════════
elif [ "$CHOICE" = "7" ]; then

  echo -e "${BOLD}━━━ IP 접근 관리 ━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"
  echo ""

  # 현재 상태 확인 (nginx.conf에 444 블록 규칙 있는지 확인)
  if grep -q "return 444" nginx.conf 2>/dev/null; then
    echo -e "  현재 상태: ${RED}${BOLD}IP 접근 차단됨${NC} (포트 80 Nginx 차단)"
  else
    echo -e "  현재 상태: ${GREEN}${BOLD}IP 접근 허용됨${NC} (포트 80 도메인+IP 모두 허용)"
  fi
  echo ""
  echo "  a) IP 접근 차단  — 도메인으로만 접속 가능 (Nginx 444)"
  echo "  b) IP 접근 허용  — IP:80 으로도 접속 가능 (긴급 복구용)"
  echo ""
  read -p "선택 (a/b, 취소: Enter): " IP_CHOICE
  [ -z "$IP_CHOICE" ] && { echo "취소되었습니다."; exit 0; }

  # SSL 적용 여부 확인 (.env FRONTEND_URL이 https이고 인증서 존재)
  _IP7_SSL_DOMAIN=""
  if [ -f .env ]; then
    _IP7_URL=$(grep '^FRONTEND_URL=' .env | cut -d= -f2-)
    if echo "$_IP7_URL" | grep -q '^https://'; then
      _IP7_SSL_DOMAIN=$(echo "$_IP7_URL" | sed 's|https://||;s|/.*||')
      if [ ! -f "/etc/letsencrypt/live/$_IP7_SSL_DOMAIN/fullchain.pem" ]; then
        _IP7_SSL_DOMAIN=""
      fi
    fi
  fi

  # SSL 여부에 따라 nginx.conf 작성 함수
  _write_nginx_ip_block() {
    local _block="$1"   # "yes" = IP 차단, "no" = 허용
    if [ -n "$_IP7_SSL_DOMAIN" ]; then
      # SSL 버전 (443 포함)
      local _ip_rule=""
      [ "$_block" = "yes" ] && _ip_rule='
    # Block direct IP access (silent close)
    if ($host ~* "^\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}(:\d+)?$") {
      return 444;
    }
'
      cat > nginx.conf << SSLNGINXEOF
events {
  worker_connections 1024;
}

http {
  server_tokens off;
  include       /etc/nginx/mime.types;
  default_type  application/octet-stream;

  upstream frontend { server frontend:3000; }
  upstream backend  { server backend:3001; }

  server {
    listen 80;
    server_name ${_IP7_SSL_DOMAIN} www.${_IP7_SSL_DOMAIN};
    return 301 https://\$host\$request_uri;
  }

  server {
    listen 443 ssl;
    server_name ${_IP7_SSL_DOMAIN} www.${_IP7_SSL_DOMAIN};
${_ip_rule}
    ssl_certificate     /etc/letsencrypt/live/${_IP7_SSL_DOMAIN}/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/${_IP7_SSL_DOMAIN}/privkey.pem;
    ssl_protocols       TLSv1.2 TLSv1.3;
    ssl_ciphers         HIGH:!aNULL:!MD5;
    add_header Strict-Transport-Security "max-age=31536000; includeSubDomains" always;
    add_header X-Content-Type-Options "nosniff" always;
    add_header X-Frame-Options "DENY" always;
    add_header Referrer-Policy "strict-origin-when-cross-origin" always;

    location ~* ^/api/backup/create-from-shell(/|\$) {
      return 403;
    }

    location = /api/backup/upload-restore {
      proxy_pass         http://backend;
      proxy_set_header   Host \$host;
      proxy_set_header   X-Real-IP \$remote_addr;
      proxy_set_header   X-Forwarded-For \$proxy_add_x_forwarded_for;
      proxy_set_header   X-Forwarded-Proto \$scheme;
      client_max_body_size 512m;
      proxy_read_timeout   300s;
      proxy_send_timeout   300s;
    }

    location = /api/backup/upload-complete {
      proxy_pass         http://backend;
      proxy_set_header   Host \$host;
      proxy_set_header   X-Real-IP \$remote_addr;
      proxy_set_header   X-Forwarded-For \$proxy_add_x_forwarded_for;
      proxy_set_header   X-Forwarded-Proto \$scheme;
      proxy_read_timeout   300s;
      proxy_send_timeout   300s;
    }

    location /api/ {
      proxy_pass         http://backend;
      proxy_set_header   Host \$host;
      proxy_set_header   X-Real-IP \$remote_addr;
      proxy_set_header   X-Forwarded-For \$proxy_add_x_forwarded_for;
      proxy_set_header   X-Forwarded-Proto \$scheme;
      client_max_body_size 25m;
    }

    location /uploads/ {
      proxy_pass         http://backend;
      proxy_set_header   Host \$host;
      proxy_set_header   X-Real-IP \$remote_addr;
      proxy_set_header   X-Forwarded-For \$proxy_add_x_forwarded_for;
      proxy_set_header   X-Forwarded-Proto \$scheme;
    }

    location / {
      proxy_pass         http://frontend;
      proxy_set_header   Host \$host;
      proxy_set_header   X-Real-IP \$remote_addr;
      proxy_set_header   X-Forwarded-For \$proxy_add_x_forwarded_for;
      proxy_set_header   X-Forwarded-Proto \$scheme;
      proxy_set_header   x-middleware-subrequest "";
      proxy_http_version 1.1;
      proxy_set_header   Upgrade \$http_upgrade;
      proxy_set_header   Connection 'upgrade';
      proxy_cache_bypass \$http_upgrade;
    }
  }
}
SSLNGINXEOF
    else
      # HTTP 전용 버전
      local _ip_rule=""
      [ "$_block" = "yes" ] && _ip_rule='
    # Block direct IP access (silent close)
    if ($host ~* "^\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}(:\d+)?$") {
      return 444;
    }
'
      cat > nginx.conf << HTTPNGINXEOF
events {
  worker_connections 1024;
}

http {
  server_tokens off;
  include       /etc/nginx/mime.types;
  default_type  application/octet-stream;

  upstream frontend { server frontend:3000; }
  upstream backend  { server backend:3001; }

  server {
    listen 80;
    server_name _;
${_ip_rule}
    location ~* ^/api/backup/create-from-shell(/|\$) {
      return 403;
    }

    location = /api/backup/upload-restore {
      proxy_pass         http://backend;
      proxy_set_header   Host \$host;
      proxy_set_header   X-Real-IP \$remote_addr;
      proxy_set_header   X-Forwarded-For \$proxy_add_x_forwarded_for;
      proxy_set_header   X-Forwarded-Proto \$scheme;
      client_max_body_size 512m;
      proxy_read_timeout   300s;
      proxy_send_timeout   300s;
    }

    location = /api/backup/upload-complete {
      proxy_pass         http://backend;
      proxy_set_header   Host \$host;
      proxy_set_header   X-Real-IP \$remote_addr;
      proxy_set_header   X-Forwarded-For \$proxy_add_x_forwarded_for;
      proxy_set_header   X-Forwarded-Proto \$scheme;
      proxy_read_timeout   300s;
      proxy_send_timeout   300s;
    }

    location /api/ {
      proxy_pass         http://backend;
      proxy_set_header   Host \$host;
      proxy_set_header   X-Real-IP \$remote_addr;
      proxy_set_header   X-Forwarded-For \$proxy_add_x_forwarded_for;
      proxy_set_header   X-Forwarded-Proto \$scheme;
      client_max_body_size 25m;
    }

    location /uploads/ {
      proxy_pass         http://backend;
      proxy_set_header   Host \$host;
      proxy_set_header   X-Real-IP \$remote_addr;
      proxy_set_header   X-Forwarded-For \$proxy_add_x_forwarded_for;
      proxy_set_header   X-Forwarded-Proto \$scheme;
    }

    location / {
      proxy_pass         http://frontend;
      proxy_set_header   Host \$host;
      proxy_set_header   X-Real-IP \$remote_addr;
      proxy_set_header   X-Forwarded-For \$proxy_add_x_forwarded_for;
      proxy_set_header   X-Forwarded-Proto \$scheme;
      proxy_set_header   x-middleware-subrequest "";
      proxy_http_version 1.1;
      proxy_set_header   Upgrade \$http_upgrade;
      proxy_set_header   Connection 'upgrade';
      proxy_cache_bypass \$http_upgrade;
    }
  }
}
HTTPNGINXEOF
    fi
  }

  case "$IP_CHOICE" in
    a)
      warn "IP로 직접 접속이 불가능해집니다."
      warn "도메인이 설정되어 있어야 계속 접근 가능합니다."
      [ -n "$_IP7_SSL_DOMAIN" ] && ok "SSL 도메인 유지됨: $_IP7_SSL_DOMAIN"
      read -p "계속하시겠습니까? (y/N): " CONFIRM
      [[ "$CONFIRM" =~ ^[Yy]$ ]] || { echo "취소되었습니다."; exit 0; }
      _write_nginx_ip_block "yes"
      docker compose restart nginx 2>/dev/null || true
      ok "IP 접근 차단 완료 (Nginx 444)"
      ;;
    b)
      info "IP 접근을 허용합니다 (긴급 복구)..."
      [ -n "$_IP7_SSL_DOMAIN" ] && ok "SSL 도메인 유지됨: $_IP7_SSL_DOMAIN"
      _write_nginx_ip_block "no"
      docker compose restart nginx 2>/dev/null || true
      ok "IP 접근 허용 완료"
      ;;
    *)
      warn "잘못된 선택입니다. a 또는 b를 입력하세요."
      exit 1
      ;;
  esac

elif [ "$CHOICE" = "8" ]; then

  echo -e "${BOLD}━━━ SSL 인증서 설치 (Let's Encrypt) ━━━━━━━━━━━${NC}"
  echo ""

  # ── 도메인 확인 ───────────────────────────────────────
  CURRENT_DOMAIN=""
  if [ -f .env ]; then
    FRONTEND_URL_VAL=$(grep '^FRONTEND_URL=' .env | cut -d= -f2- | tr -d '[:space:]')
    if [ -n "$FRONTEND_URL_VAL" ]; then
      CURRENT_DOMAIN=$(echo "$FRONTEND_URL_VAL" | sed 's|https\?://||' | sed 's|/.*||')
      # IP ise 도메인 아님
      if echo "$CURRENT_DOMAIN" | grep -qE '^[0-9]+\.[0-9]+\.[0-9]+\.[0-9]+'; then
        CURRENT_DOMAIN=""
      fi
    fi
  fi

  if [ -n "$CURRENT_DOMAIN" ]; then
    info "현재 설정된 도메인: $CURRENT_DOMAIN"
    read -p "이 도메인으로 SSL 설정하시겠습니까? (Y/n): " USE_CURRENT
    if [[ "$USE_CURRENT" =~ ^[Nn]$ ]]; then
      CURRENT_DOMAIN=""
    fi
  fi

  if [ -z "$CURRENT_DOMAIN" ]; then
    read -p "도메인을 입력하세요 (예: carekorea.cloud): " CURRENT_DOMAIN
    [ -z "$CURRENT_DOMAIN" ] && err "도메인이 필요합니다."
  fi

  # IP 형식이면 에러
  if echo "$CURRENT_DOMAIN" | grep -qE '^[0-9]+\.[0-9]+\.[0-9]+\.[0-9]+'; then
    err "IP 주소가 아닌 도메인을 입력하세요."
  fi

  DOMAIN="$CURRENT_DOMAIN"

  # ── 이미 인증서가 있는지 확인 ─────────────────────────
  if [ -f "/etc/letsencrypt/live/$DOMAIN/fullchain.pem" ]; then
    warn "이미 인증서가 있습니다: /etc/letsencrypt/live/$DOMAIN/"
    read -p "갱신하시겠습니까? (y/N): " RENEW_CERT
    if [[ "$RENEW_CERT" =~ ^[Yy]$ ]]; then
      info "인증서 갱신 중..."
      docker compose stop nginx 2>/dev/null || true
      certbot renew --standalone --cert-name "$DOMAIN" || warn "갱신 실패. 아래 로그를 확인하세요."
      docker compose start nginx 2>/dev/null || true
    fi
    SKIP_CERT=true
  else
    SKIP_CERT=false
  fi

  # ── certbot 설치 ──────────────────────────────────────
  if ! command -v certbot >/dev/null 2>&1; then
    info "certbot 설치 중..."
    apt-get update -qq && apt-get install -y certbot || err "certbot 설치 실패. 수동 설치: apt install certbot"
    ok "certbot 설치 완료"
  fi

  # ── 이메일 입력 ───────────────────────────────────────
  CERT_EMAIL=""
  if [ -f .env ]; then
    CERT_EMAIL=$(grep '^BACKUP_EMAIL=' .env | cut -d= -f2- | tr -d '[:space:]')
  fi
  if [ -z "$CERT_EMAIL" ]; then
    read -p "인증서 만료 알림 이메일: " CERT_EMAIL
    [ -z "$CERT_EMAIL" ] && err "이메일이 필요합니다."
  else
    info "알림 이메일: $CERT_EMAIL"
  fi

  # ── 포트 80 잠시 확보 후 인증서 발급 ─────────────────
  if [ "$SKIP_CERT" = false ]; then
    warn "인증서 발급을 위해 Nginx를 잠시 중단합니다 (약 10초)..."
    docker compose stop nginx 2>/dev/null || true
    ufw allow 80/tcp >/dev/null 2>&1 || true

    certbot certonly \
      --standalone \
      --non-interactive \
      --agree-tos \
      --email "$CERT_EMAIL" \
      -d "$DOMAIN" \
      || { docker compose start nginx 2>/dev/null || true; err "인증서 발급 실패. 도메인이 이 서버 IP를 가리키는지 확인하세요."; }

    ok "인증서 발급 완료: /etc/letsencrypt/live/$DOMAIN/"
  fi

  # ── UFW 443 열기 ──────────────────────────────────────
  ufw allow 443/tcp >/dev/null 2>&1 || true

  # ── nginx.conf HTTPS 설정으로 교체 ───────────────────
  info "nginx.conf를 HTTPS 설정으로 업데이트 중..."
  cat > nginx.conf << NGINXEOF
events {
  worker_connections 1024;
}

http {
  server_tokens off;
  include       /etc/nginx/mime.types;
  default_type  application/octet-stream;

  upstream frontend { server frontend:3000; }
  upstream backend  { server backend:3001; }

  # HTTP → HTTPS 리다이렉트
  server {
    listen 80;
    server_name ${DOMAIN};
    return 301 https://\$host\$request_uri;
  }

  # HTTPS
  server {
    listen 443 ssl;
    server_name ${DOMAIN};

    ssl_certificate     /etc/letsencrypt/live/${DOMAIN}/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/${DOMAIN}/privkey.pem;
    ssl_protocols       TLSv1.2 TLSv1.3;
    ssl_ciphers         HIGH:!aNULL:!MD5;
    add_header Strict-Transport-Security "max-age=31536000; includeSubDomains" always;
    add_header X-Content-Type-Options "nosniff" always;
    add_header X-Frame-Options "DENY" always;
    add_header Referrer-Policy "strict-origin-when-cross-origin" always;

    location ~* ^/api/backup/create-from-shell(/|\$) {
      return 403;
    }

    location = /api/backup/upload-restore {
      proxy_pass         http://backend;
      proxy_set_header   Host \$host;
      proxy_set_header   X-Real-IP \$remote_addr;
      proxy_set_header   X-Forwarded-For \$proxy_add_x_forwarded_for;
      proxy_set_header   X-Forwarded-Proto \$scheme;
      client_max_body_size 512m;
      proxy_read_timeout   300s;
      proxy_send_timeout   300s;
    }

    location = /api/backup/upload-complete {
      proxy_pass         http://backend;
      proxy_set_header   Host \$host;
      proxy_set_header   X-Real-IP \$remote_addr;
      proxy_set_header   X-Forwarded-For \$proxy_add_x_forwarded_for;
      proxy_set_header   X-Forwarded-Proto \$scheme;
      proxy_read_timeout   300s;
      proxy_send_timeout   300s;
    }

    location /api/ {
      proxy_pass         http://backend;
      proxy_set_header   Host \$host;
      proxy_set_header   X-Real-IP \$remote_addr;
      proxy_set_header   X-Forwarded-For \$proxy_add_x_forwarded_for;
      proxy_set_header   X-Forwarded-Proto \$scheme;
      client_max_body_size 25m;
    }

    location /uploads/ {
      proxy_pass         http://backend;
      proxy_set_header   Host \$host;
      proxy_set_header   X-Real-IP \$remote_addr;
      proxy_set_header   X-Forwarded-For \$proxy_add_x_forwarded_for;
      proxy_set_header   X-Forwarded-Proto \$scheme;
    }

    location / {
      proxy_pass         http://frontend;
      proxy_set_header   Host \$host;
      proxy_set_header   X-Real-IP \$remote_addr;
      proxy_set_header   X-Forwarded-For \$proxy_add_x_forwarded_for;
      proxy_set_header   X-Forwarded-Proto \$scheme;
      proxy_set_header   x-middleware-subrequest "";
      proxy_http_version 1.1;
      proxy_set_header   Upgrade \$http_upgrade;
      proxy_set_header   Connection 'upgrade';
      proxy_cache_bypass \$http_upgrade;
    }
  }
}
NGINXEOF

  # ── .env FRONTEND_URL → https:// ─────────────────────
  info ".env FRONTEND_URL을 https로 업데이트 중..."
  if grep -q '^FRONTEND_URL=' .env 2>/dev/null; then
    sed -i "s|^FRONTEND_URL=.*|FRONTEND_URL=https://${DOMAIN}|" .env
    sed -i "s|^API_URL=.*|API_URL=https://${DOMAIN}/api|" .env
    sed -i "s|^UPLOADS_URL=.*|UPLOADS_URL=https://${DOMAIN}/uploads|" .env
  fi

  # ── 자동 갱신 스크립트 생성 및 cron 등록 ────────────────
  RENEW_SCRIPT="/usr/local/bin/sheltercare-ssl-renew.sh"
  PROJECT_DIR="$(pwd)"
  cat > "$RENEW_SCRIPT" << RENEWEOF
#!/bin/bash
# ShelterCare SSL 자동 갱신 (certbot standalone)
cd "$PROJECT_DIR"
docker compose stop nginx 2>/dev/null || true
certbot renew --standalone --quiet
docker compose start nginx 2>/dev/null || true
RENEWEOF
  chmod +x "$RENEW_SCRIPT"

  # 기존 cron 제거 후 새로 등록 (매일 03:17 — Let's Encrypt 권장 임의 시간)
  (crontab -l 2>/dev/null | grep -v "sheltercare-ssl-renew\|certbot renew"; \
   echo "17 3 * * * $RENEW_SCRIPT >> /var/log/sheltercare-ssl-renew.log 2>&1") | crontab -
  ok "자동 갱신 cron 등록 완료 (매일 03:17 → $RENEW_SCRIPT)"

  # ── 컨테이너 재시작 ───────────────────────────────────
  info "컨테이너 재시작 중..."
  docker compose up -d --remove-orphans

  echo ""
  ok "SSL 설치 완료!"
  echo ""
  echo -e "  ${GREEN}${BOLD}https://${DOMAIN}${NC} 으로 접속하세요"
  echo ""
  warn "도메인 DNS가 이 서버 IP를 가리키고 있어야 합니다."
  warn "HTTP로 접속 시 자동으로 HTTPS로 리다이렉트됩니다."

elif [ "$CHOICE" = "9" ]; then

  [ -f .env ] || warn ".env 파일이 없습니다. 일부 정보가 표시되지 않을 수 있습니다."
  do_status

else
  warn "잘못된 선택입니다. 1~9 중에서 입력하세요."
  exit 1
fi

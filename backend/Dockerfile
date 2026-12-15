FROM node:20-slim

WORKDIR /app

RUN apt-get update && apt-get install -y openssl ca-certificates git docker.io curl fonts-nanum && rm -rf /var/lib/apt/lists/* \
  && mkdir -p /usr/local/lib/docker/cli-plugins \
  && ARCH=$(dpkg --print-architecture) \
  && case "$ARCH" in amd64) C_ARCH="x86_64";; arm64) C_ARCH="aarch64";; *) C_ARCH="$ARCH";; esac \
  && curl -fsSL "https://github.com/docker/compose/releases/download/v2.29.7/docker-compose-linux-${C_ARCH}" -o /usr/local/lib/docker/cli-plugins/docker-compose \
  && chmod +x /usr/local/lib/docker/cli-plugins/docker-compose \
  && git config --system --add safe.directory '*'

COPY package*.json ./
RUN npm install

COPY prisma ./prisma
RUN npx prisma generate

COPY . .

RUN mkdir -p /app/data /app/uploads

# entrypoint.sh에 실행 권한 부여
RUN chmod +x /app/entrypoint.sh

EXPOSE 3001

ENTRYPOINT ["/app/entrypoint.sh"]

FROM node:20-alpine

RUN apk add --no-cache bash

WORKDIR /app

COPY package*.json ./
RUN npm install

COPY prisma ./prisma
RUN npx prisma generate

COPY . .

RUN chmod +x docker-start.sh

EXPOSE 3001

CMD ["sh", "docker-start.sh"]

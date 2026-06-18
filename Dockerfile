# syntax=docker/dockerfile:1
FROM node:20-alpine

# Nicht als root laufen lassen
RUN addgroup -S appgroup && adduser -S appuser -G appgroup

WORKDIR /app

# Dependencies zuerst (Layer-Caching)
COPY package*.json ./
RUN npm ci --omit=dev

# Quellcode
COPY src/ ./src/
COPY public/ ./public/

USER appuser

EXPOSE 3000

ENV NODE_ENV=production

CMD ["node", "src/index.js"]

# Stemmagraph self-host image, phase i Pillar 1 Permanence (v178)
# Build: docker compose build

# Build stage: dependencies, Prisma client, and frontend assets
FROM node:22-alpine AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY prisma ./prisma
RUN npx prisma generate
COPY . .
RUN npm run build

# Runtime stage: only the artifacts needed to serve
FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production
# tini (community alpine repo): PID 1 init that forwards signals
# mkdir + chown before USER node: the /app/data named volume inherits image dir ownership on first use
RUN apk add --no-cache tini && mkdir -p /app/data && chown -R node:node /app/data
COPY --from=build /app/prisma ./prisma
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
COPY --from=build /app/server ./server
COPY --from=build /app/package.json .
EXPOSE 3000
USER node
ENTRYPOINT ["/sbin/tini","--"]
# any HTTP status means alive, a network failure means dead
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 CMD node -e "fetch('http://127.0.0.1:3000/').then(() => process.exit(0), () => process.exit(1))"
# exec makes node replace sh under tini, so SIGTERM reaches node
CMD ["sh","-c","npx prisma migrate deploy && exec node server/index.ts"]

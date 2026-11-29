FROM node:24-bookworm-slim AS web
WORKDIR /build/frontend
COPY frontend/package*.json ./
RUN npm ci
COPY frontend/ ./
RUN npm run build

FROM node:24-bookworm-slim AS api
WORKDIR /build/backend
COPY backend/package*.json ./
RUN npm ci
COPY backend/ ./
RUN npm run build && npm prune --omit=dev

FROM node:24-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production \
    VINOTRACK_APP=1 \
    PORT=3000 \
    HOST=0.0.0.0 \
    DATABASE_PATH=/data/vinotrack.db \
    WEB_DIST=/app/web \
    TRUST_PROXY_HOPS=1
COPY --from=api /build/backend/package.json ./
COPY --from=api /build/backend/node_modules ./node_modules
COPY --from=api /build/backend/dist ./dist
COPY --from=web /build/frontend/dist ./web
# la fabrica de demo se copia tal cual (no es TS compilado): el servidor la
# corre contra su propia API loopback al arrancar para sembrar la demo.
COPY backend/scripts/fabrica-demo.mjs ./scripts/fabrica-demo.mjs
RUN mkdir -p /data && chown node:node /data
COPY docker-entrypoint.sh ./docker-entrypoint.sh
RUN chmod +x ./docker-entrypoint.sh
# el volumen se monta desde el panel de Railway en /data (la directiva
# VOLUME no es soportada por el builder de Railway y rompe el deploy).
# Sin USER node aquí: Railway monta el volumen root-owned y el entrypoint
# necesita root para ceder /data antes de bajar privilegios.
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=4s --start-period=10s \
  CMD node -e "fetch('http://127.0.0.1:'+process.env.PORT+'/health',{signal:AbortSignal.timeout(3000)}).then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["./docker-entrypoint.sh"]

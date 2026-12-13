# Proxy da VPS (manifold-api/deploy/vps): o Caddy com o eng-app já
# construído em /srv. O Caddyfile vem do deploy/vps. O Cloudflare Pages
# não usa este arquivo.
FROM node:22-alpine AS build

WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund

COPY . .

# Origem pública do manifold-api, gravada no bundle (scripts/set-manifold-url.mjs
# recusa o que não for https).
ARG MANIFOLD_API_URL
ENV NG_CLI_ANALYTICS=false \
    NG_BUILD_MAX_WORKERS=1 \
    NODE_OPTIONS=--max-old-space-size=2048
RUN MANIFOLD_API_URL="$MANIFOLD_API_URL" npm run build:cloudflare

FROM caddy:2-alpine
COPY --from=build /app/dist/eng-app/browser /srv

# One container: the Node server gives out the built client, the map files, the API and the WebSocket.
# The database and the map files live on the /data volume; README.md says how they get there.
FROM node:26.15.1-slim@sha256:a74d637856659a6f5bb7e8e815a0c9c0be1901711ae0d0279c1e8a53e8d0c27e AS base
RUN npm install -g pnpm@12.26.0 && npm cache clean --force
WORKDIR /app
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY packages/shared/package.json packages/shared/
COPY apps/server/package.json apps/server/
COPY scripts/package.json scripts/

FROM base AS build
COPY apps/client/package.json apps/client/
RUN pnpm install --frozen-lockfile --filter "@mapguessr/client..."
COPY tsconfig.base.json ./
COPY packages packages
COPY apps/client apps/client
COPY content/frames.json content/
RUN pnpm build

# Installed apart, so that pnpm and its cache stay out of the image: they are 200 MB.
FROM base AS deps
RUN pnpm install --frozen-lockfile --prod --filter "@mapguessr/scripts..."

FROM node:26.15.1-slim@sha256:a74d637856659a6f5bb7e8e815a0c9c0be1901711ae0d0279c1e8a53e8d0c27e AS runtime
WORKDIR /app
ENV NODE_ENV=production PORT=3000 HOST=0.0.0.0 \
  MAPGUESSR_DB=/data/mapguessr.db MAPGUESSR_TILES=/data/tiles MAPGUESSR_WORK=/data/work
COPY --from=deps /app ./
COPY packages/shared/src packages/shared/src
COPY apps/server/src apps/server/src
COPY apps/server/migrations apps/server/migrations
# `questions-cli.ts import` adds questions to a running game.
COPY scripts/questions-cli.ts scripts/
COPY scripts/questions scripts/questions
COPY content/frames.json content/fake-questions.json content/
COPY --from=build /app/apps/client/dist apps/client/dist
RUN mkdir -p /data && chown node:node /data
VOLUME /data
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=3s CMD ["node", "-e", "fetch('http://127.0.0.1:3000/api/health').then((r) => process.exit(r.ok ? 0 : 1), () => process.exit(1))"]
CMD ["node", "apps/server/src/index.ts"]

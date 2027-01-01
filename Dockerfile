FROM node:22.24.0-bookworm-slim AS manifests
RUN corepack enable
WORKDIR /repo
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/api/package.json apps/api/
COPY apps/judge-worker/package.json apps/judge-worker/
COPY apps/web/package.json apps/web/
COPY packages/eslint-config/package.json packages/eslint-config/
COPY packages/shared-types/package.json packages/shared-types/
COPY packages/tsconfig/package.json packages/tsconfig/
COPY packages/validation/ packages/validation/

FROM manifests AS build
RUN pnpm install --frozen-lockfile
COPY . .

FROM build AS build-api
RUN pnpm --filter @marsoj/api build

FROM build AS build-worker
RUN pnpm --filter @marsoj/judge-worker build

FROM build AS build-web
# The proxy serves the site and the API from one address, so a relative URL
# works on any host without rebuilding.
ENV NEXT_PUBLIC_API_BASE_URL=/api/v1 NEXT_OUTPUT=standalone NEXT_TELEMETRY_DISABLED=1
RUN pnpm --filter @marsoj/web build

# Production dependencies only, at the versions in the lockfile.
FROM manifests AS deps-api
RUN pnpm install --frozen-lockfile --prod --filter @marsoj/api...

FROM manifests AS deps-worker
RUN pnpm install --frozen-lockfile --prod --filter @marsoj/judge-worker...

FROM node:22.24.0-bookworm-slim AS runtime
ENV NODE_ENV=production
WORKDIR /app
USER node

FROM runtime AS api
COPY --from=deps-api /repo ./
COPY --from=build-api /repo/apps/api/dist ./apps/api/dist
WORKDIR /app/apps/api
CMD ["node", "dist/main.js"]

FROM runtime AS judge-worker
COPY --from=deps-worker /repo ./
COPY --from=build-worker /repo/apps/judge-worker/dist ./apps/judge-worker/dist
WORKDIR /app/apps/judge-worker
CMD ["node", "dist/main.js"]

FROM runtime AS web
ENV HOSTNAME=0.0.0.0 PORT=3000 NEXT_TELEMETRY_DISABLED=1
COPY --from=build-web /repo/apps/web/.next/standalone ./
COPY --from=build-web /repo/apps/web/.next/static ./apps/web/.next/static
COPY --from=build-web /repo/apps/web/public ./apps/web/public
CMD ["node", "apps/web/server.js"]

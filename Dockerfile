# One image: the Angular browser bundle is served by Nest from server-nest/public
# (ADR 0001, SSR is postponed). Build: docker build --build-arg APP_VERSION=1.0.0 .
# The base image, named once: Dependabot renews the digest (S13.13). CI takes it from the
# mirror in .github/buildkitd.toml, Docker Hub refuses its runners at times
FROM node:22-bookworm-slim@sha256:c88745c2d38bc82ba20d2bdfdb18423b1d2b8968dbcfc6dbae140044ed14b31e AS base

FROM base AS build
ENV HUSKY=0 CI=true
RUN corepack enable
WORKDIR /repo

# Manifests first: the dependency layer is rebuilt only when a lockfile changes
COPY package.json pnpm-workspace.yaml .npmrc pnpm-lock.yaml ./
COPY client/package.json client/pnpm-lock.yaml client/.npmrc client/
COPY server-nest/package.json server-nest/pnpm-lock.yaml server-nest/
COPY packages/schemas/package.json packages/schemas/pnpm-lock.yaml packages/schemas/
COPY packages/domain/package.json packages/domain/pnpm-lock.yaml packages/domain/
RUN pnpm install --frozen-lockfile

COPY . .
ARG SITE_URL=http://localhost
# .git is not in the build context: the page of the releases takes the commit from here
ARG GIT_COMMIT=
# Empty API_URL: the client calls the same origin (/rest)
RUN APP_ENV=production SITE_URL=$SITE_URL GIT_COMMIT=$GIT_COMMIT pnpm --dir client build:prod \
 && pnpm --dir server-nest build

# Runtime dependencies only, same workspace layout so workspace:* links resolve
FROM base AS deps
ENV HUSKY=0 CI=true
RUN corepack enable
WORKDIR /app
COPY package.json pnpm-workspace.yaml .npmrc ./
COPY server-nest/package.json server-nest/pnpm-lock.yaml server-nest/
COPY packages/schemas/package.json packages/schemas/pnpm-lock.yaml packages/schemas/
COPY packages/domain/package.json packages/domain/pnpm-lock.yaml packages/domain/
RUN pnpm install --frozen-lockfile --prod --filter "./server-nest..." --filter "./packages/*"

# mongodump and mongorestore for the dumps and their check (S6.10, S6.12): the same version and checksum as in
# .devcontainer/install-backup-tools.sh, change them together
FROM base AS tools
ADD --checksum=sha256:a08bec31705dbaefda5bb0830619c450b10e07f4600974ee437b5499cfb2416c \
  https://fastdl.mongodb.org/tools/db/mongodb-database-tools-debian12-x86_64-100.10.0.tgz /tmp/tools.tgz
RUN mkdir /tools \
 && tar -xzf /tmp/tools.tgz -C /tools --strip-components=2 --wildcards '*/bin/mongodump' '*/bin/mongorestore'

FROM base
# mongodump and mongorestore are not Node: they take the root certificates (Atlas needs TLS)
# and Kerberos from the system, and the slim image has neither. age encrypts the dumps (S6.12)
RUN apt-get update -qq \
 && apt-get install -y -qq --no-install-recommends age ca-certificates libgssapi-krb5-2 \
 && rm -rf /var/lib/apt/lists/*
COPY --from=tools --chmod=755 /tools/mongodump /usr/local/bin/mongodump
COPY --from=tools --chmod=755 /tools/mongorestore /usr/local/bin/mongorestore
# The image does not build with a tool that cannot start
RUN mongodump --version && mongorestore --version && age --version
ARG APP_VERSION=unknown
ENV NODE_ENV=production \
    PORT=3001 \
    MEDIA_DIR=/data/media \
    BACKUP_DIR=/data/backups \
    APP_VERSION=$APP_VERSION \
    NODE_OPTIONS=--max-old-space-size=384
WORKDIR /app/server-nest
# node_modules (~140 MB) is one layer that changes only with a lockfile; dist of the shared
# packages changes in almost every commit, so it goes in its own small layer above (S7.17)
COPY --from=deps /app /app
COPY --from=build /repo/packages/schemas/dist /app/packages/schemas/dist
COPY --from=build /repo/packages/domain/dist /app/packages/domain/dist
COPY --from=build /repo/server-nest/dist ./dist
COPY --from=build /repo/server-nest/public ./public
# The fonts of the pictures of links (S10.78)
COPY --from=build /repo/server-nest/assets ./assets
COPY --from=build /repo/client/dist/browser ./public
RUN mkdir -p /data/media /data/backups logs && chown -R node:node /data /app/server-nest/logs
USER node
EXPOSE 3001
HEALTHCHECK --interval=15s --timeout=5s --start-period=30s --retries=5 \
  CMD node -e "fetch('http://127.0.0.1:'+process.env.PORT+'/rest/version').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"
CMD ["node", "dist/main"]

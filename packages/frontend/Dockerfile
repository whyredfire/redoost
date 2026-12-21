# Built from packages/: docker build -f packages/frontend/Dockerfile packages
# Not Alpine: the Solid compiler ships glibc binaries only
FROM oven/bun:1.5.0-slim@sha256:87bb0c95059d336a4f0eeb75385e4035a6027e7323ac0d91587c2fa83e44123d AS build

WORKDIR /app

COPY package.json bun.lock ./
COPY shared/package.json shared/
COPY frontend/package.json frontend/
COPY cli/package.json cli/
# --ignore-scripts skips the prepare script, which installs git hooks and needs git
RUN bun install --frozen-lockfile --ignore-scripts --filter redoost-frontend

COPY shared shared
COPY frontend frontend
ARG VERSION=dev
RUN PUBLIC_VERSION=$VERSION bun run --cwd frontend build

# The Nginx config, including /config.json, comes from the deployment
FROM nginxinc/nginx-unprivileged:1.31.7-alpine-slim@sha256:a8cb0f33d51fa107c96fd2bd3a71aaf564ec131e9d2bdf8700944f0ed8b170d7

COPY --from=build /app/frontend/dist /usr/share/nginx/html

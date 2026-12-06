# The frontend service (docs/two-services.md). Built from the repository root:
# on Railway, the frontend service's Dockerfile path is `deploy/frontend/Dockerfile`
# (RAILWAY_DOCKERFILE_PATH); the backend service keeps building as it always did.
#
# Stage 1 renders every page once (frontend/build.py) with the app's own
# templates and helpers; stage 2 is Caddy and the result, nothing else.

FROM python:3.14-slim AS build
WORKDIR /app
COPY requirements.txt ./
# brotli: only for the build (frontend/build.py compresses every file once)
RUN pip install --no-cache-dir -r requirements.txt brotli
COPY backend ./backend
COPY frontend ./frontend
# The same values the backend has, where they shape a header or a page:
# receipt images in the CSP, report-only CSP, the public address for `og:url`
# and the invite link. Railway passes a service variable to a build argument of
# the same name.
ARG SUPABASE_URL=""
ARG CSP_REPORT_ONLY=""
ARG PUBLIC_SITE_URL=""
RUN SUPABASE_URL="$SUPABASE_URL" CSP_REPORT_ONLY="$CSP_REPORT_ONLY" PUBLIC_SITE_URL="$PUBLIC_SITE_URL" \
    python frontend/build.py /site

FROM caddy:2.8.4-alpine
COPY --from=build /site /srv
COPY deploy/frontend/Caddyfile /etc/caddy/Caddyfile
ENV SITE_ROOT=/srv
# PORT (Railway sets it), BACKEND_URL (the backend's private address) and
# ENABLE_LEGACY_REDIRECT come from the service's variables
CMD ["caddy", "run", "--config", "/etc/caddy/Caddyfile", "--adapter", "caddyfile"]

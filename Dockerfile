FROM node:26.13.0-slim AS base
ENV PNPM_HOME="/pnpm"
ENV PATH="$PNPM_HOME:$PATH"
RUN npm install -g corepack@latest
RUN corepack enable

FROM base AS build
WORKDIR /usr/src/app
COPY . .
RUN --mount=type=cache,id=pnpm,target=/pnpm/store pnpm install --frozen-lockfile --config.ignore-scripts=true
# Recursively build all packages if build script is present
RUN pnpm -r --if-present build
RUN pnpm deploy --filter "@smiler/frontend" --prod /prod/frontend
RUN pnpm deploy --filter "@smiler/backend" --prod /prod/backend
COPY /packages/backend/docker-entrypoint.sh /prod/backend/docker-entrypoint.sh

FROM base AS backend
ENV NODE_ENV=production
COPY --from=build /prod/backend /prod/backend
WORKDIR /prod/backend
# For `pnpm migrate:*`: every `docker compose run` is a new container, which
# would otherwise download the pnpm that package.json asks for each time
ENV COREPACK_HOME=/corepack
RUN corepack install && chmod -R a+rX /corepack
ENTRYPOINT ["./docker-entrypoint.sh"]
CMD [ "node", "dist/index.js" ]

FROM nginxinc/nginx-unprivileged:alpine3.19-slim AS frontend
WORKDIR /usr/share/nginx/html
COPY --from=build /prod/frontend/dist /prod/frontend/change-api-url.sh ./
COPY --from=build /prod/frontend/nginx.conf /etc/nginx/conf.d/default.conf
USER root
RUN chown -R nginx:nginx /usr/share/nginx/html
USER nginx
EXPOSE 80
# Replacing Frontend API URL before running NGNIX
CMD . ./change-api-url.sh && nginx -g "daemon off;" 
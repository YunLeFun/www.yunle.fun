FROM node:26.13.1-alpine AS dependencies
WORKDIR /app
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY packages/authorization-core/package.json packages/authorization-core/
COPY packages/transactional-email/package.json packages/transactional-email/
COPY packages/storage-service/package.json packages/storage-service/
RUN npm install --global "$(node -p 'require("./package.json").packageManager')" \
 && pnpm --filter @yunlefun/storage-service install --prod --frozen-lockfile --ignore-scripts
RUN pnpm --filter @yunlefun/storage-service deploy --config.inject-workspace-packages=true --prod --offline --ignore-scripts /opt/storage

FROM node:26.13.1-alpine
WORKDIR /app
COPY --from=dependencies /opt/storage/node_modules ./packages/storage-service/node_modules
COPY packages/storage-service/*.mjs packages/storage-service/schema.sql packages/storage-service/package.json ./packages/storage-service/
COPY cloudfunctions/user-storage-api ./cloudfunctions/user-storage-api/
WORKDIR /app/packages/storage-service
USER node
EXPOSE 8080
CMD ["node", "server.mjs"]

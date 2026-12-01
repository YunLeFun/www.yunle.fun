FROM --platform=$BUILDPLATFORM node:26.13.1-alpine AS dependencies
WORKDIR /app
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY packages/authorization-core/package.json packages/authorization-core/
COPY packages/transactional-email/package.json packages/transactional-email/
COPY packages/lifecycle-notifier/package.json packages/lifecycle-notifier/
RUN npm install --global "$(node -p 'require("./package.json").packageManager')" \
 && pnpm --filter @yunlefun/lifecycle-notifier install --prod --frozen-lockfile --ignore-scripts \
 && pnpm --filter @yunlefun/lifecycle-notifier deploy --config.inject-workspace-packages=true --prod --offline --ignore-scripts /opt/notifier

FROM node:26.13.1-alpine
WORKDIR /app
COPY --from=dependencies /opt/notifier/node_modules ./packages/lifecycle-notifier/node_modules
COPY --chmod=644 packages/lifecycle-notifier/*.mjs packages/lifecycle-notifier/package.json ./packages/lifecycle-notifier/
COPY --chmod=644 packages/transactional-email/*.js packages/transactional-email/package.json ./packages/transactional-email/
COPY --chmod=644 cloudfunctions/account-lifecycle-notifier/config.js cloudfunctions/account-lifecycle-notifier/templates.js cloudfunctions/account-lifecycle-notifier/template-catalog.js cloudfunctions/account-lifecycle-notifier/package.json ./cloudfunctions/account-lifecycle-notifier/
USER node
WORKDIR /app/packages/lifecycle-notifier
ENTRYPOINT ["node","main.mjs"]
CMD ["inventory"]

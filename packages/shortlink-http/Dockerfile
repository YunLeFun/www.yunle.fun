FROM node:26.13.1-alpine
WORKDIR /app
COPY packages/shortlink-http/resolve.cjs packages/shortlink-http/stat.cjs packages/shortlink-http/server.mjs packages/shortlink-http/
USER node
EXPOSE 8080
CMD ["node", "packages/shortlink-http/server.mjs"]

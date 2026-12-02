FROM node:26.13.1-alpine
WORKDIR /app
COPY cloudfunctions/shortlink-resolve/ cloudfunctions/shortlink-resolve/
COPY cloudfunctions/shortlink-stat/ cloudfunctions/shortlink-stat/
COPY packages/shortlink-http/server.mjs packages/shortlink-http/
USER node
EXPOSE 8080
CMD ["node", "packages/shortlink-http/server.mjs"]

FROM node:24-alpine
WORKDIR /app
COPY dist/index.mjs ./index.mjs
USER node
ENTRYPOINT ["node", "index.mjs"]

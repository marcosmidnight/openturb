# OpenTurb collector + player bundle.
#   docker build -f docker/Dockerfile -t openturb-collector .
#   docker run -p 8787:8787 -v openturb:/data openturb-collector
FROM node:24-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --ignore-scripts
COPY . .
RUN npm run build:lib && npm run build:embed

FROM node:24-alpine
WORKDIR /app
ENV NODE_ENV=production PORT=8787 OPENTURB_DB=/data/openturb.sqlite
COPY --from=build /app/server ./server
COPY --from=build /app/dist/openturb.min.js ./dist/openturb.min.js
COPY package.json LICENSE ./
RUN mkdir /data && chown node:node /data
USER node
VOLUME /data
EXPOSE 8787
HEALTHCHECK --interval=30s --timeout=3s CMD wget -qO- http://127.0.0.1:8787/health || exit 1
CMD ["node", "server/cli.mjs"]

FROM node:20-bookworm-slim AS build

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci
COPY tsconfig.json ./
COPY src ./src
RUN npx tsc -p tsconfig.json

FROM node:20-bookworm-slim AS runtime

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY --from=build /app/dist ./dist

ENV NODE_ENV=production
ENV MOCK_SERVER_HOST=0.0.0.0
ENV MOCK_SERVER_PORT=3000
ENV AI_ANALYSIS_ENABLED=1

EXPOSE 3000

CMD ["node", "dist/run-mock-server.js"]

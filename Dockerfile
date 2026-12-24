FROM node:26-alpine AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM node:26-alpine
WORKDIR /app
ENV NODE_ENV=production PORT=3000
COPY package*.json ./
RUN npm ci --omit=dev
COPY --from=build /app/dist ./dist
COPY src ./src
COPY LICENSE THIRD-PARTY-NOTICES.md ./
# A new volume takes these permissions, so the container can run as any user (compose.yaml uses an ordinary one).
RUN mkdir -p data && chown node:node data && chmod 777 data
VOLUME /app/data
EXPOSE 3000
CMD ["node", "src/server/index.ts"]

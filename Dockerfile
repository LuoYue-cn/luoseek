FROM node:24-alpine AS build
WORKDIR /app/frontend
COPY frontend/package*.json ./
RUN npm ci
COPY frontend/ ./
RUN npm run build

FROM node:24-alpine
WORKDIR /app
RUN mkdir /app/data && chown node:node /app/data
COPY --from=build /app/frontend/dist ./frontend/dist
COPY server.mjs search.mjs ./
ENV HOST=0.0.0.0
USER node
EXPOSE 3000
CMD ["node","server.mjs"]

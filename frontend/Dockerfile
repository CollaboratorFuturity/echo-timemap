# Node 22 (LTS). Vitest 5 needs Node 22.12 or newer.
FROM node:22-alpine AS deps

WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .

# Unit tests. Not part of the image that is served: run with
#   docker build --target test frontend     (or: make test-frontend)
FROM deps AS test
RUN npm test

FROM deps AS build
RUN npm run build

FROM nginx:alpine
COPY --from=build /app/dist /usr/share/nginx/html
COPY nginx.conf /etc/nginx/conf.d/default.conf
EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]

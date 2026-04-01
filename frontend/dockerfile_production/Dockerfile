# Stage 1: Build
FROM node:24.3-alpine AS builder
WORKDIR /app
COPY package*.json .
RUN npm ci
COPY . .
ARG VITE_API_URL
ENV VITE_API_URL=$VITE_API_URL
RUN npm run build

# Stage 2: Serve
FROM node:22.11.0-alpine
WORKDIR /app
# Lightweight static server
RUN npm install -g serve                  
COPY --from=builder /app/dist ./dist
# Serves on port 5173
CMD ["serve", "-s", "dist", "-l", "5173"] 
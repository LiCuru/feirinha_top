FROM node:22-alpine3.21 AS base
# Install only runtime OpenSSL libraries required by Prisma
# Skip apk upgrade to avoid failing builds when mirrors are flaky
RUN apk add --no-cache libssl3 libcrypto3

FROM base AS dev 
WORKDIR /usr
COPY package*.json ./
# Faster reproducible install
RUN npm ci
# Copy source selectively to keep layer sizes down
COPY prisma ./prisma
COPY src ./src
COPY tsconfig.json ./tsconfig.json
COPY nodemon.json ./nodemon.json
COPY jest.config.js ./jest.config.js
COPY tsconfig.test.json ./tsconfig.test.json
COPY public ./public
COPY tests ./tests
COPY data ./data
# Generate Prisma client with explicit OpenSSL engine
ENV PRISMA_CLI_BINARY_TARGETS=linux-musl-openssl-3.0.x
RUN npx prisma generate
USER root
# Create only the needed writable directories and chown just those
RUN mkdir -p /usr/public/uploads/imagens /usr/dist && \
    chown -R node:node /usr/public /usr/dist
USER node
RUN npm run build:dev  # This creates /usr/dist
EXPOSE 3000
CMD ["npm", "run", "dev:watch"]

# --- Runtime stage ---
FROM base AS production
WORKDIR /usr

# Copy package files and install ALL dependencies first (needed for TypeScript build)
COPY package*.json ./
RUN npm ci

# Copy source code and build TypeScript
COPY prisma ./prisma
COPY src ./src
COPY tsconfig.json ./tsconfig.json
COPY public ./public
COPY data ./data
# Generate Prisma client with explicit OpenSSL engine
ENV PRISMA_CLI_BINARY_TARGETS=linux-musl-openssl-3.0.x
RUN npx prisma generate
RUN npm run build

# Now set production environment and remove dev dependencies to keep image smaller
ENV NODE_ENV=production
RUN npm prune --omit=dev

# Create directories and set permissions
USER root
RUN mkdir -p /usr/public/uploads/imagens && \
    chown -R node:node /usr/public
USER node

EXPOSE 3000
CMD ["node", "/usr/dist/index.js"]
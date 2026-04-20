# Stage 1: Build
FROM node:24.3-alpine AS builder
WORKDIR /app
COPY package*.json .
RUN npm ci
COPY . .

# Accept build arguments
ARG VITE_API_URL
ARG VITE_TURNSTILE_SITE_KEY

# Set as environment variables for the build process
ENV VITE_API_URL=$VITE_API_URL
ENV VITE_TURNSTILE_SITE_KEY=$VITE_TURNSTILE_SITE_KEY

# CRITICAL: Fail fast if VITE_TURNSTILE_SITE_KEY is not set
RUN if [ -z "$VITE_TURNSTILE_SITE_KEY" ]; then \
      echo "❌ ERROR: VITE_TURNSTILE_SITE_KEY environment variable is required!"; \
      exit 1; \
    fi

# Debug: Show what we're building with
RUN echo "🔍 [Docker Build Debug]" && \
    echo "  VITE_API_URL: ${VITE_API_URL}" && \
    echo "  VITE_TURNSTILE_SITE_KEY (first 20 chars): ${VITE_TURNSTILE_SITE_KEY:0:20}..." && \
    echo "  Full length: $(echo -n $VITE_TURNSTILE_SITE_KEY | wc -c) characters" && \
    echo "" && \
    echo "🔍 [Docker Build] Checking for .env files (should be none):" && \
    ls -la .env* 2>/dev/null || echo "  ✅ No .env files found (correct!)"

# Build the app
RUN npm run build

# Verify the build output contains the correct key
RUN echo "🔍 [Docker Build] Checking built files..." && \
    if grep -r "1x00000000000000000000AA" dist/ 2>/dev/null; then \
      echo "⚠️  WARNING: Test key found in build! Check environment variables."; \
    else \
      echo "✅ Production key appears to be used"; \
    fi

# Stage 2: Serve
FROM node:22.11.0-alpine
WORKDIR /app
# Lightweight static server
RUN npm install -g serve                  
COPY --from=builder /app/dist ./dist
# Serves on port 5173
CMD ["serve", "-s", "dist", "-l", "5173"] 
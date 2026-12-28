FROM node:22-bookworm-slim AS deps

WORKDIR /app

# Build tools in deps stage only (fallback if better-sqlite3 needs compilation)
RUN apt-get update && apt-get install -y --no-install-recommends \
    python3 make g++ ca-certificates \
    && rm -rf /var/lib/apt/lists/*

COPY package.json package-lock.json ./

RUN npm ci


FROM node:22-bookworm-slim AS builder

WORKDIR /app

COPY --from=deps /app/node_modules ./node_modules
COPY . .

ENV NEXT_TELEMETRY_DISABLED=1

RUN npx next build --webpack


FROM node:22-bookworm-slim AS runner

WORKDIR /app

RUN apt-get update && apt-get install -y --no-install-recommends \
    ca-certificates \
    && rm -rf /var/lib/apt/lists/*

ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV PORT=7860
ENV HOSTNAME=0.0.0.0

RUN mkdir -p /app/data && chown -R 1000:1000 /app

COPY --from=builder --chown=1000:1000 /app/public ./public
COPY --from=builder --chown=1000:1000 /app/.next/standalone ./
COPY --from=builder --chown=1000:1000 /app/.next/static ./.next/static

# Ensure dynamic native/WASM assets for OCR & image processing are present
COPY --from=deps --chown=1000:1000 /app/node_modules/better-sqlite3 ./node_modules/better-sqlite3
COPY --from=deps --chown=1000:1000 /app/node_modules/tesseract.js ./node_modules/tesseract.js
COPY --from=deps --chown=1000:1000 /app/node_modules/tesseract.js-core ./node_modules/tesseract.js-core
COPY --from=deps --chown=1000:1000 /app/node_modules/jimp ./node_modules/jimp

USER 1000

EXPOSE 7860

CMD ["node", "server.js"]

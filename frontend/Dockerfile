# Vite development server; this image is not the Vercel production build.
FROM node:22-bookworm-slim

WORKDIR /app
RUN chown node:node /app
USER node

COPY --chown=node:node package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY --chown=node:node index.html vite.config.js vercel.json ./
COPY --chown=node:node public/ ./public/
COPY --chown=node:node src/ ./src/

ENV VITE_API_BASE=http://localhost:8001
EXPOSE 5173
CMD ["npm", "run", "dev", "--", "--host", "0.0.0.0", "--port", "5173", "--strictPort"]

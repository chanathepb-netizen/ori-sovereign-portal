FROM node:22-alpine

WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts --no-audit --no-fund
COPY bin/ori-mcp.mjs ./bin/ori-mcp.mjs

CMD ["node", "bin/ori-mcp.mjs"]

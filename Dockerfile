FROM node:22-alpine

WORKDIR /app
COPY package.json ./
COPY bin/ori-mcp.mjs ./bin/ori-mcp.mjs

CMD ["node", "bin/ori-mcp.mjs"]

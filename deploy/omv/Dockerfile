FROM node:22-bookworm-slim
WORKDIR /app
COPY --chown=node:node . .
USER node
RUN npm ci --include=dev --no-audit --no-fund
ENV HOME=/home/node
CMD ["npm", "run", "start", "-w", "@mediathing/gateway"]

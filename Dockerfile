FROM node:20-bullseye

WORKDIR /app

COPY package*.json ./
COPY frontend/package*.json ./frontend/

RUN npm install
RUN npm install --prefix ./frontend --production=false

COPY . .

ARG VITE_BASE=/
ARG VITE_API_BASE=
ENV VITE_BASE=$VITE_BASE VITE_API_BASE=$VITE_API_BASE
RUN npm run build --prefix ./frontend

EXPOSE 5000

CMD ["node", "backend/server.js"]

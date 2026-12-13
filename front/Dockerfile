# Image de production du front : le site construit par Vite, servi par Caddy (voir Caddyfile).
#
# Construite par :   docker compose --profile prod up -d --build   (voir docs/deploiement.md)
#
# Construction en deux étapes ("multi-stage") :
# 1. une image Node.js construit le site (npm run build → dossier dist/) ;
# 2. seul le résultat est copié dans l'image finale de Caddy. Node.js, les dépendances et
#    le code source ne sont pas dans l'image finale : elle est légère et ne contient que le site.

# ----- Étape 1 : construction du site -----
FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build

# ----- Étape 2 : le serveur web -----
FROM caddy:2-alpine
COPY Caddyfile /etc/caddy/Caddyfile
COPY --from=build /app/dist /srv

# Aide-mémoire Bazardim

Les commandes de tous les jours, en développement et sur le serveur de production.
Pour l'installation complète du serveur : [`deploiement.md`](deploiement.md).

> 🖥️ = sur le Mac · 🌐 = sur le serveur (après `ssh bazardim`)

## Se connecter au serveur

```bash
ssh bazardim                     # 🖥️ raccourci défini dans ~/.ssh/config (clé id_ed25519_bazardim)
exit                             # 🌐 se déconnecter
```

Toutes les commandes Docker du serveur se lancent depuis le dossier du projet : `cd ~/bazardim`.

## Le site en production

```bash
docker compose --profile prod ps                       # 🌐 état des 3 conteneurs (api : "healthy")
docker compose --profile prod logs -f api              # 🌐 journal de l'API en direct (Ctrl + C pour quitter)
docker compose --profile prod logs -f web              # 🌐 journal de Caddy (certificat HTTPS, requêtes)
docker compose --profile prod logs --tail 50 api       # 🌐 les 50 dernières lignes seulement
docker compose --profile prod restart api              # 🌐 redémarrer l'API
docker compose --profile prod up -d --force-recreate api   # 🌐 relancer l'API après une modification de back/.env
curl https://bazardim.fr/api/health                    # 🖥️ ou 🌐 doit répondre {"status":"ok"}
```

## Mettre le site à jour

Après un `git push` sur `main` :

```bash
cd ~/bazardim && git pull && docker compose --profile prod up -d --build   # 🌐
```

Les données (base, photos, certificats) sont dans des volumes Docker : elles ne bougent pas.
⚠️ Si `back/database/schema.sql` a changé : sauvegarde d'abord, puis applique le changement à la main
(`ALTER TABLE ...`), car la base existante n'est pas modifiée automatiquement.

## La base de données

### Ouvrir la console PostgreSQL (psql)

```bash
docker exec -it bazardim_database psql -U bazardim -d bazardim    # 🖥️ base de développement
                                                                  # 🌐 base de production (même commande)
```

### Avec un logiciel graphique (TablePlus, DBeaver, extension PostgreSQL de VS Code)

|                    | Développement                               | Production                                                            |
| ------------------ | ------------------------------------------- | --------------------------------------------------------------------- |
| Préparation        | Docker Desktop lancé                        | 🖥️ `ssh -N -L 15432:localhost:5432 bazardim` (terminal laissé ouvert) |
| Hôte               | `localhost`                                 | `localhost`                                                           |
| Port               | `5432`                                      | `15432`                                                               |
| Utilisateur / base | `bazardim` / `bazardim`                     | `bazardim` / `bazardim`                                               |
| Mot de passe       | `POSTGRES_PASSWORD` du `.env` racine du Mac | 🖥️ `ssh bazardim 'grep POSTGRES_PASSWORD ~/bazardim/.env'`            |

### Commandes utiles dans psql

```sql
\dt                                                   -- liste des tables
\d orders                                             -- colonnes d'une table
SELECT id, username, email, role FROM users ORDER BY id;
SELECT id, title, price, sold_at FROM products ORDER BY id DESC LIMIT 10;
SELECT id, status, total_price, shipping_name, created_at FROM orders ORDER BY id DESC LIMIT 10;
SELECT id, name, status FROM licences WHERE status = 'pending';
\q                                                    -- quitter
```

⚠️ En production : **lecture seule**. Un `UPDATE` ou un `DELETE` agit immédiatement, sans retour en
arrière possible. Avant toute modification : une sauvegarde.

### Sauvegardes

```bash
./scripts/backup-database.sh                                   # 🌐 sauvegarde immédiate → backups/bazardim-<date>.dump
ls -lh backups/                                                # 🌐 liste des sauvegardes (les 7 dernières sont gardées)
crontab -l                                                     # 🌐 vérifier la sauvegarde automatique (chaque nuit à 3 h UTC)
scp bazardim:bazardim/backups/<fichier>.dump ~/Documents/      # 🖥️ copier une sauvegarde sur le Mac
./scripts/restore-database.sh backups/<fichier>.dump essai     # 🌐 restaurer dans une base d'essai pour vérifier
./scripts/restore-database.sh backups/<fichier>.dump           # 🌐 ⚠️ remplacer la vraie base (confirmation demandée)
```

## Les secrets (`.env`)

```bash
cut -d= -f1 .env back/.env       # 🌐 noms des variables, sans afficher les valeurs
nano back/.env                   # 🌐 modifier (Ctrl + O, Entrée pour enregistrer ; Ctrl + X pour quitter)
docker compose --profile prod up -d --force-recreate api    # 🌐 obligatoire pour que l'API lise la modification
```

Règles :

- dans les valeurs, uniquement des lettres, des chiffres, `-` et `_` (Docker interprète `$`, `#` et les guillemets) ;
- **ne jamais changer `POSTGRES_PASSWORD`** une fois la base créée : la base garde l'ancien mot de passe
  et l'API ne pourrait plus s'y connecter ;
- ne jamais relancer `db:reset` en production : il efface toute la base.

## Le serveur

```bash
sudo apt update && sudo apt upgrade -y    # 🌐 mises à jour du système (une fois par mois environ)
sudo reboot                               # 🌐 si "System restart required" ; les conteneurs redémarrent seuls
df -h /                                   # 🌐 espace disque restant
docker system df                          # 🌐 place prise par Docker
docker image prune -f                     # 🌐 supprimer les anciennes images après plusieurs mises à jour
sudo ufw status                           # 🌐 pare-feu : seuls SSH, 80 et 443 sont ouverts
```

## En développement (sur le Mac)

```bash
docker compose up -d                       # 🖥️ démarrer la base (Docker Desktop doit être lancé)
cd back && npm run dev                     # 🖥️ API sur http://localhost:3000 (premier terminal)
cd front && npm run dev                    # 🖥️ site sur http://localhost:5173 (second terminal)
npm test                                   # 🖥️ tests (dans back/ ou front/)
npm run lint && npm run format:check       # 🖥️ ce que vérifie la CI
npm run db:reset                           # 🖥️ dans back/ : base de développement remise à zéro + données de démo
stripe listen --forward-to localhost:3000/api/stripe/webhook   # 🖥️ webhook Stripe en local (facultatif)
```

| Adresse                            | Contenu                                 |
| ---------------------------------- | --------------------------------------- |
| https://bazardim.fr                | Le site en production                   |
| https://bazardim.fr/admin/licences | Modération (compte `admin@example.com`) |
| https://bazardim.fr/api/docs       | Documentation de l'API (Swagger)        |
| http://localhost:5173              | Le site en développement                |
| http://localhost:3000/api/docs     | Swagger en développement                |

## Dépannage rapide

| Symptôme                                | À regarder                                                                                        |
| --------------------------------------- | ------------------------------------------------------------------------------------------------- |
| Le site ne répond plus                  | 🌐 `docker compose --profile prod ps`, puis `logs web`                                            |
| « Erreur interne du serveur »           | 🌐 `docker compose --profile prod logs --tail 100 api`                                            |
| L'API redémarre en boucle               | 🌐 `logs api` : souvent une variable de `back/.env` invalide (message « Configuration invalide ») |
| Une commande payée reste « en attente » | Stripe → Webhooks → la destination : les livraisons sont-elles en échec ?                         |
| Images ou pages étranges en local       | Un autre conteneur occupe le port 5173 : `docker ps`                                              |

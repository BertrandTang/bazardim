# Mettre Bazardim en ligne

Ce guide installe Bazardim sur un serveur VPS (Ubuntu 24.04, chez OVHcloud), avec Docker.
Trois conteneurs tournent sur le serveur :

```
Internet ──HTTPS──▶ web (Caddy) ── /api, /uploads, /sitemap.xml ──▶ api (Express) ──▶ database (PostgreSQL)
                      └── le reste : les fichiers du site (build de Vite)
```

- **web** : Caddy obtient et renouvelle tout seul le certificat HTTPS (Let's Encrypt), sert le site
  et transmet les requêtes de l'API (voir [`front/Caddyfile`](../front/Caddyfile)).
- **api** : l'API Express (voir [`back/Dockerfile`](../back/Dockerfile)).
- **database** : PostgreSQL, joignable uniquement depuis le serveur lui-même.

Les commandes sont à taper **sur le serveur**, sauf indication contraire.

## 1. Avant de commencer : le DNS

Dans la zone DNS du domaine (OVHcloud → Web Cloud → Noms de domaine → Zone DNS) :

- enregistrement **A** du domaine nu (ex : `bazardim.fr`) → adresse IPv4 du serveur ;
- enregistrement **A** de `www` → la même adresse (ou un CNAME vers le domaine nu) ;
- supprimer les enregistrements **AAAA** de ces deux noms tant que l'IPv6 n'est pas configurée sur le serveur ;
- ne pas toucher aux enregistrements des e-mails (MX, TXT, `mail`, `autodiscover`…).

Pour vérifier depuis son ordinateur que le DNS est à jour : `dig +short bazardim.fr` doit afficher l'adresse du serveur.

## 2. Se connecter et sécuriser le serveur

Depuis son ordinateur :

```bash
ssh ubuntu@<adresse IP du serveur>
```

Puis, sur le serveur :

```bash
# Mises à jour du système
sudo apt update && sudo apt upgrade -y

# Pare-feu : on n'ouvre que SSH, HTTP et HTTPS
sudo ufw allow OpenSSH
sudo ufw allow 80,443/tcp
sudo ufw allow 443/udp
sudo ufw enable
```

La base (5432) et l'API (3000) ne sont publiées que sur `127.0.0.1` dans `docker-compose.yml` :
elles restent invisibles depuis Internet.

## 3. Installer Docker

```bash
curl -fsSL https://get.docker.com | sudo sh
sudo usermod -aG docker ubuntu     # permet d'utiliser docker sans sudo
exit                                # puis se reconnecter en SSH pour que ce droit soit pris en compte
```

## 4. Récupérer le code

```bash
git clone https://github.com/BertrandTang/bazardim.git
cd bazardim
```

## 5. Les fichiers de configuration (secrets)

Les secrets de production sont **nouveaux** : on ne réutilise jamais ceux du développement.
Pour générer une valeur aléatoire : `openssl rand -hex 32`.

**`.env` à la racine** (lu par Docker Compose) :

```bash
cp .env.example .env
nano .env
```

```ini
POSTGRES_PASSWORD=<valeur générée>
SITE_DOMAIN=bazardim.fr
```

**`back/.env`** (lu par l'API) :

```bash
cp back/.env.example back/.env
nano back/.env
```

```ini
NODE_ENV=production
PORT=3000
# DATABASE_URL est fourni par docker-compose.yml (adresse interne "database") : laisser vide.
DATABASE_URL=
JWT_SECRET=<valeur générée>
FRONT_URL=https://bazardim.fr
# Mot de passe des comptes de démonstration, dont admin@example.com : long et unique.
SEED_DEMO_PASSWORD=<mot de passe solide>
STRIPE_SECRET_KEY=sk_test_...
# Rempli à l'étape 8.
STRIPE_WEBHOOK_SECRET=
# E-mails (bienvenue, mot de passe oublié) via la boîte OVH du domaine. Voir l'étape 10.
SMTP_HOST=ssl0.ovh.net
SMTP_PORT=465
SMTP_USER=contact@bazardim.fr
SMTP_PASSWORD=<mot de passe de la boîte OVH>
EMAIL_FROM=Bazardim <contact@bazardim.fr>
```

> Les variables `SMTP_*` sont facultatives : sans elles, les e-mails sont seulement écrits dans les
> journaux. En production, les renseigner pour que les e-mails partent réellement (étape 10).

Puis on réserve ces deux fichiers à l'utilisateur `ubuntu` :

```bash
chmod 600 .env back/.env
```

L'API refuse de démarrer si une valeur manque ou est invalide (voir `back/src/config/config.js`),
par exemple si `FRONT_URL` n'est pas une adresse HTTPS en production.

## 6. Lancer le site

```bash
docker compose --profile prod up -d --build
docker compose --profile prod ps      # les trois conteneurs doivent être "running" (api : "healthy")
```

Au premier lancement, Caddy demande le certificat HTTPS. Si le DNS n'est pas encore à jour,
il réessaie tout seul : il suffit d'attendre.

## 7. Créer les tables et les données de démonstration (une seule fois)

```bash
docker compose --profile prod exec api node database/reset.js --production-confirmed
```

⚠️ Cette commande **efface toute la base** avant de la remplir : elle ne sert qu'à la toute
première installation. Sans l'option `--production-confirmed`, elle refuse de s'exécuter en production.

Le site est en ligne : https://bazardim.fr

## 8. Le webhook Stripe

Sur le serveur, Stripe prévient l'API qu'un paiement a abouti grâce à un webhook.

1. Tableau de bord Stripe, **en mode test** → Développeurs → Webhooks → ajouter une destination.
2. URL : `https://bazardim.fr/api/stripe/webhook` ; événement : `checkout.session.completed`.
3. Copier le secret de signature (`whsec_...`) dans `STRIPE_WEBHOOK_SECRET` de `back/.env`.
4. Relancer l'API pour qu'elle lise la nouvelle valeur :

```bash
docker compose --profile prod up -d --force-recreate api
```

Pour tester un paiement : carte `4242 4242 4242 4242`, date future, code au choix.

## 9. Sauvegarder la base chaque nuit

```bash
mkdir -p ~/bazardim/backups     # le journal de la tâche planifiée y est écrit
crontab -e
```

Ajouter cette ligne (sauvegarde à 3 h du matin, les 7 dernières sont gardées) :

```cron
0 3 * * * cd /home/ubuntu/bazardim && ./scripts/backup-database.sh >> backups/cron.log 2>&1
```

Une sauvegarde qui reste sur le même serveur disparaît avec lui : il faut aussi en copier
régulièrement une ailleurs, par exemple depuis son ordinateur :

```bash
scp ubuntu@<adresse IP du serveur>:bazardim/backups/<fichier>.dump .
```

## 10. Les e-mails (bienvenue et mot de passe oublié)

Le site envoie deux e-mails : un message de bienvenue à l'inscription et un lien de
réinitialisation pour « mot de passe oublié ». Sans configuration SMTP, ces e-mails ne sont
pas envoyés (ils sont seulement écrits dans les journaux).

1. Dans l'espace OVH, créer la boîte **contact@bazardim.fr** (offre Zimbra Starter incluse avec
   le domaine) et choisir son mot de passe.
2. Renseigner les variables `SMTP_*` et `EMAIL_FROM` du fichier `back/.env` (voir l'étape 5), avec
   les réglages OVH : `SMTP_HOST=ssl0.ovh.net`, `SMTP_PORT=465`.
3. Redémarrer l'API pour prendre en compte les nouvelles variables :

   ```bash
   docker compose --profile prod up -d api
   ```

4. Vérifier en demandant une réinitialisation depuis la page de connexion du site : l'e-mail
   doit arriver dans la boîte de réception (regarder aussi les indésirables la première fois).

## Après une réinitialisation de la base en production

`db:reset` remet les numéros de compte à zéro. Un cookie de connexion émis avant la réinitialisation
pour un ancien compte pointerait alors vers un nouveau compte portant le même numéro. Le code refuse
déjà ces jetons (un jeton antérieur à la création du compte est rejeté), mais par précaution on peut
aussi changer `JWT_SECRET` dans `back/.env` puis redémarrer l'API : tous les utilisateurs sont alors
déconnectés et doivent se reconnecter.

## Mettre à jour le site

Après un `git push` sur `main` :

```bash
cd ~/bazardim
git pull
docker compose --profile prod up -d --build
```

Les données (base, photos, certificats) sont dans des volumes Docker : elles survivent à la mise à jour.
⚠️ Si une mise à jour modifie `back/database/schema.sql`, la base existante n'est **pas** modifiée
automatiquement : il faut appliquer le changement à la main (`ALTER TABLE ...`), après une sauvegarde.

## En cas de problème

```bash
docker compose --profile prod ps                 # état des conteneurs
docker compose --profile prod logs -f web        # Caddy : certificat HTTPS, requêtes
docker compose --profile prod logs -f api        # API : erreurs, journal des requêtes
curl https://bazardim.fr/api/health              # doit répondre {"status":"ok"}
```

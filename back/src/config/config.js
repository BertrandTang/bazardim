import { fileURLToPath } from 'node:url';
import { z } from 'zod';

// Variables d'environnement attendues (fichier .env, voir .env.example).
// On les valide dès le démarrage : si l'une d'elles manque ou est invalide, le serveur
// refuse de démarrer avec un message clair, plutôt que de planter plus tard.
const environmentSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().positive().default(3000),
    DATABASE_URL: z.string().startsWith('postgres', 'doit être une URL PostgreSQL (postgres://...)'),
    JWT_SECRET: z.string().min(32, 'doit contenir au moins 32 caractères aléatoires'),
    // Adresse du front-end : seule origine autorisée à appeler l'API (CORS).
    FRONT_URL: z.string().default('http://localhost:5173'),
    // Dossier où sont enregistrées les images envoyées (par défaut : back/uploads/).
    UPLOAD_DIRECTORY: z.string().default(fileURLToPath(new URL('../../uploads/', import.meta.url))),
    // Clé secrète Stripe. Seules les clés de TEST sont acceptées : aucun vrai paiement possible.
    STRIPE_SECRET_KEY: z.string().startsWith('sk_test_', 'doit être une clé de test Stripe (sk_test_...)'),
    // Secret du webhook Stripe (facultatif en local : voir back/README.md).
    STRIPE_WEBHOOK_SECRET: z.string().startsWith('whsec_', 'doit commencer par whsec_').optional(),
    // Envoi d'e-mails (bienvenue, mot de passe oublié) par SMTP. Tout est facultatif :
    // sans serveur SMTP configuré, les e-mails sont écrits dans la console (pratique en local).
    // En production, remplir ces variables avec la boîte OVH (voir .env.example et docs/deploiement.md).
    SMTP_HOST: z.string().optional(),
    SMTP_PORT: z.coerce.number().int().positive().default(465),
    SMTP_USER: z.string().optional(),
    SMTP_PASSWORD: z.string().optional(),
    // Adresse affichée comme expéditeur (ex : "Bazardim <contact@bazardim.fr>").
    EMAIL_FROM: z.string().optional(),
  })
  // En production, FRONT_URL doit être la vraie adresse du site, en HTTPS : elle sert à CORS,
  // aux pages de retour de Stripe et au sitemap. Oublier de la définir casserait tout en silence.
  .refine((environment) => environment.NODE_ENV !== 'production' || environment.FRONT_URL.startsWith('https://'), {
    path: ['FRONT_URL'],
    message: 'doit être l’adresse HTTPS du site en production (ex : https://bazardim.fr)',
  });

const parsedEnvironment = environmentSchema.safeParse(process.env);

if (!parsedEnvironment.success) {
  const problems = parsedEnvironment.error.issues.map((issue) => `  - ${issue.path.join('.')} : ${issue.message}`);
  throw new Error(`Configuration invalide (fichier .env) :\n${problems.join('\n')}`);
}

export const config = {
  ...parsedEnvironment.data,
  isProduction: parsedEnvironment.data.NODE_ENV === 'production',
  isTest: parsedEnvironment.data.NODE_ENV === 'test',
};

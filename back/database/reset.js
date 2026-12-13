// Script lancé par `npm run db:reset` : recrée toutes les tables puis insère les données de démo.
// ⚠️ Toutes les données de la base de développement sont effacées.
import { config } from '../src/config/config.js';
import { closeDatabase, query } from '../src/config/database.js';
import { recreateSchema } from './recreateSchema.js';
import { seedDatabase } from './seed.js';

// Garde-fou : en production, ce script effacerait les vrais comptes et les vraies commandes.
// Il n'y est accepté qu'avec l'option --production-confirmed, à utiliser une seule fois,
// pour la toute première installation (voir docs/deploiement.md).
if (config.isProduction && !process.argv.includes('--production-confirmed')) {
  console.error('Refusé : en production, db:reset efface toutes les données. Voir docs/deploiement.md.');
  process.exit(1);
}

try {
  await recreateSchema(query);
  const { userCount, productCount } = await seedDatabase();
  console.log(`Base réinitialisée : ${userCount} utilisateurs et ${productCount} produits insérés.`);
} catch (error) {
  console.error('Échec de la réinitialisation de la base :', error.message);
  process.exitCode = 1;
} finally {
  await closeDatabase();
}

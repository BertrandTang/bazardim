import { query } from '../config/database.js';

/** Enregistre l'empreinte d'un jeton de réinitialisation pour un utilisateur. */
export async function insertPasswordResetToken({ tokenHash, userId, expiresAt }) {
  await query(
    `INSERT INTO password_reset_tokens (token_hash, user_id, expires_at)
     VALUES ($1, $2, $3)`,
    [tokenHash, userId, expiresAt],
  );
}

/**
 * Retrouve le jeton (par son empreinte) s'il existe ET n'est pas expiré.
 * Renvoie l'id de l'utilisateur concerné, ou null.
 */
export async function findValidPasswordResetToken(tokenHash) {
  const rows = await query(
    `SELECT user_id FROM password_reset_tokens
     WHERE token_hash = $1 AND expires_at > now()`,
    [tokenHash],
  );
  return rows[0]?.user_id ?? null;
}

/**
 * Supprime tous les jetons d'un utilisateur. Appelé après une demande (on n'en garde qu'un à la fois)
 * et après un changement de mot de passe réussi (un jeton ne sert qu'une fois).
 */
export async function deletePasswordResetTokensForUser(userId) {
  await query('DELETE FROM password_reset_tokens WHERE user_id = $1', [userId]);
}

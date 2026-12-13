import { createHash, randomBytes } from 'node:crypto';
import { config } from '../config/config.js';
import { HttpError } from '../utils/errors.js';
import { clearAuthCookie, findLoggedInUser, setAuthCookie } from '../middlewares/authentication.js';
import { hashPassword, verifyPassword } from '../utils/passwords.js';
import {
  findAccountByEmail,
  findCredentialsByEmail,
  findUserById,
  insertUser,
  updateUserById,
} from '../models/users.model.js';
import {
  deletePasswordResetTokensForUser,
  findValidPasswordResetToken,
  insertPasswordResetToken,
} from '../models/passwordResetTokens.model.js';
import { sendPasswordResetEmail, sendWelcomeEmail } from '../utils/email.js';
import {
  forgotPasswordSchema,
  loginSchema,
  registerSchema,
  resetPasswordSchema,
} from '../validators/auth.validator.js';

// Durée de validité d'un lien de réinitialisation : 1 heure.
const RESET_TOKEN_DURATION_MS = 60 * 60 * 1000;

/** Empreinte SHA-256 d'un jeton : c'est elle qu'on stocke, jamais le jeton en clair. */
function hashToken(token) {
  return createHash('sha256').update(token).digest('hex');
}

/** POST /api/auth/register — crée un compte puis connecte l'utilisateur. */
export async function register(request, response) {
  const { username, email, password } = registerSchema.parse(request.body);
  // Si l'email ou le pseudo existe déjà, PostgreSQL refuse l'insertion (contrainte UNIQUE)
  // et le gestionnaire d'erreurs répond 409 avec un message adapté.
  const user = await insertUser({ username, email, passwordHash: await hashPassword(password) });
  setAuthCookie(response, user.id);
  // E-mail de bienvenue : envoyé sans bloquer la réponse. S'il échoue, l'inscription réussit quand même.
  sendWelcomeEmail(user);
  response.status(201).json(user);
}

/** POST /api/auth/login — vérifie l'email et le mot de passe puis connecte l'utilisateur. */
export async function login(request, response) {
  const { email, password } = loginSchema.parse(request.body);
  const credentials = await findCredentialsByEmail(email);
  const isPasswordCorrect = credentials !== null && (await verifyPassword(password, credentials.password_hash));

  // Même message que l'email existe ou non : on ne révèle pas quels emails sont inscrits.
  if (!isPasswordCorrect) {
    throw new HttpError(401, 'Email ou mot de passe incorrect.');
  }

  setAuthCookie(response, credentials.id);
  response.json(await findUserById(credentials.id));
}

/**
 * POST /api/auth/forgot-password — envoie un lien de réinitialisation par e-mail.
 *
 * On répond TOUJOURS la même chose, que l'email existe ou non : sinon, un inconnu pourrait
 * deviner quelles adresses ont un compte (fuite de données personnelles).
 */
export async function forgotPassword(request, response) {
  const { email } = forgotPasswordSchema.parse(request.body);
  const account = await findAccountByEmail(email);

  if (account) {
    // Jeton aléatoire envoyé par e-mail ; seule son empreinte est stockée (usage unique, 1 heure).
    const token = randomBytes(32).toString('hex');
    const expiresAt = new Date(Date.now() + RESET_TOKEN_DURATION_MS);
    // On n'autorise qu'un seul lien valide à la fois : une nouvelle demande annule les précédentes.
    await deletePasswordResetTokensForUser(account.id);
    await insertPasswordResetToken({ tokenHash: hashToken(token), userId: account.id, expiresAt });
    const resetUrl = `${config.FRONT_URL}/reinitialiser-mot-de-passe?token=${token}`;
    await sendPasswordResetEmail(account, resetUrl);
  }

  response.json({
    message: 'Si un compte existe pour cet email, un lien de réinitialisation vient d’être envoyé.',
  });
}

/** POST /api/auth/reset-password — change le mot de passe à partir du jeton reçu par e-mail. */
export async function resetPassword(request, response) {
  const { token, password } = resetPasswordSchema.parse(request.body);
  const userId = await findValidPasswordResetToken(hashToken(token));

  if (!userId) {
    throw new HttpError(400, 'Lien de réinitialisation invalide ou expiré. Refaites une demande.');
  }

  await updateUserById(userId, { passwordHash: await hashPassword(password) });
  // Le jeton ne sert qu'une fois : on supprime tous les jetons de cet utilisateur.
  await deletePasswordResetTokensForUser(userId);
  response.status(204).end();
}

/** POST /api/auth/logout — supprime le cookie de connexion. */
export function logout(request, response) {
  clearAuthCookie(response);
  response.status(204).end();
}

/**
 * GET /api/auth/me — renvoie l'utilisateur connecté, ou null pour un visiteur.
 *
 * Le front appelle cette route à chaque ouverture du site pour savoir si quelqu'un est connecté.
 * Un visiteur n'est pas une erreur : on répond 200 avec null plutôt que 401
 * (sinon le navigateur affiche une erreur rouge dans la console à chaque visite).
 */
export async function getCurrentUser(request, response) {
  response.json(await findLoggedInUser(request));
}

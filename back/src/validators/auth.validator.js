import { z } from 'zod';
import { emailSchema, passwordSchema, usernameSchema } from './common.validator.js';

export const registerSchema = z.object({
  username: usernameSchema,
  email: emailSchema,
  password: passwordSchema,
});

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1),
});

/** Demande de réinitialisation : seulement l'email. */
export const forgotPasswordSchema = z.object({
  email: emailSchema,
});

/** Réinitialisation : le jeton reçu par e-mail (64 caractères hexadécimaux) et le nouveau mot de passe. */
export const resetPasswordSchema = z.object({
  token: z.string().regex(/^[a-f0-9]{64}$/, 'Lien de réinitialisation invalide.'),
  password: passwordSchema,
});

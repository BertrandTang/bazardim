import { beforeEach, describe, expect, it, vi } from 'vitest';
import { query } from '../src/config/database.js';
import { sendPasswordResetEmail, sendWelcomeEmail } from '../src/utils/email.js';
import { TEST_PASSWORD, anonymous, createLoggedInUser, useEmptyDatabase } from './helpers.js';

// L'envoi d'e-mails est simulé : les tests n'envoient jamais de vrai e-mail
// et peuvent vérifier ce qui aurait été envoyé (notamment le lien de réinitialisation).
vi.mock('../src/utils/email.js', () => ({
  sendWelcomeEmail: vi.fn(),
  sendPasswordResetEmail: vi.fn(),
  sendEmail: vi.fn(),
}));

useEmptyDatabase();

beforeEach(() => {
  vi.clearAllMocks();
});

/** Récupère le jeton du lien de réinitialisation passé au dernier appel de sendPasswordResetEmail. */
function lastResetToken() {
  const [, resetUrl] = sendPasswordResetEmail.mock.lastCall;
  return new URL(resetUrl).searchParams.get('token');
}

describe('POST /api/auth/register', () => {
  it('crée le compte, renvoie l’utilisateur sans mot de passe et dépose un cookie httpOnly', async () => {
    const response = await anonymous()
      .post('/api/auth/register')
      .send({ username: 'Collec92', email: '  Collec@Example.COM ', password: TEST_PASSWORD })
      .expect(201);

    expect(response.body).toMatchObject({ username: 'Collec92', email: 'collec@example.com', role: 'user' });
    expect(response.body).not.toHaveProperty('password_hash');
    expect(response.headers['set-cookie'][0]).toMatch(/bazardim_token=.+HttpOnly/);
  });

  it('refuse un email déjà utilisé (409)', async () => {
    await createLoggedInUser({ email: 'doublon@example.com' });
    const response = await anonymous()
      .post('/api/auth/register')
      .send({ username: 'autre', email: 'doublon@example.com', password: TEST_PASSWORD })
      .expect(409);
    expect(response.body.error).toBe('Un compte existe déjà avec cet email.');
  });

  it('refuse un pseudo déjà utilisé (409)', async () => {
    await createLoggedInUser({ username: 'pseudo' });
    const response = await anonymous()
      .post('/api/auth/register')
      .send({ username: 'pseudo', email: 'autre@example.com', password: TEST_PASSWORD })
      .expect(409);
    expect(response.body.error).toBe('Ce pseudo est déjà utilisé.');
  });

  it('détaille les champs invalides (400)', async () => {
    const response = await anonymous()
      .post('/api/auth/register')
      .send({ username: 'ab', email: 'pas-un-email', password: 'court' })
      .expect(400);
    const invalidFields = response.body.details.map((detail) => detail.field);
    expect(invalidFields).toEqual(['username', 'email', 'password']);
  });
});

describe('POST /api/auth/login', () => {
  it('connecte avec le bon mot de passe', async () => {
    await createLoggedInUser({ email: 'login@example.com', password: 'motdepasse' });
    const response = await anonymous()
      .post('/api/auth/login')
      .send({ email: 'login@example.com', password: 'motdepasse' })
      .expect(200);
    expect(response.body.email).toBe('login@example.com');
    expect(response.headers['set-cookie'][0]).toMatch(/bazardim_token=/);
  });

  it('renvoie le même message pour un mauvais mot de passe ou un email inconnu (401)', async () => {
    await createLoggedInUser({ email: 'login@example.com' });
    const wrongPassword = await anonymous()
      .post('/api/auth/login')
      .send({ email: 'login@example.com', password: 'mauvais' })
      .expect(401);
    const unknownEmail = await anonymous()
      .post('/api/auth/login')
      .send({ email: 'inconnu@example.com', password: 'mauvais' })
      .expect(401);
    expect(wrongPassword.body.error).toBe(unknownEmail.body.error);
  });
});

describe('GET /api/auth/me et POST /api/auth/logout', () => {
  it('renvoie l’utilisateur connecté', async () => {
    const { agent, user } = await createLoggedInUser();
    const response = await agent.get('/api/auth/me').expect(200);
    expect(response.body.id).toBe(user.id);
  });

  it('renvoie null pour un visiteur (sans cookie) : ce n’est pas une erreur', async () => {
    const response = await anonymous().get('/api/auth/me').expect(200);
    expect(response.body).toBeNull();
  });

  it('renvoie null avec un jeton falsifié, et une route protégée répond 401', async () => {
    const forgedCookie = 'bazardim_token=faux.jeton.signature';
    expect((await anonymous().get('/api/auth/me').set('Cookie', forgedCookie).expect(200)).body).toBeNull();
    const response = await anonymous().get('/api/likes').set('Cookie', forgedCookie).expect(401);
    expect(response.body.error).toContain('Session expirée');
  });

  it('refuse un jeton créé avant le compte (ancien compte du même numéro, base réinitialisée)', async () => {
    const { agent, user } = await createLoggedInUser();
    // On simule un compte créé après le jeton, comme après une réinitialisation de la base.
    await query("UPDATE users SET created_at = now() + interval '1 minute' WHERE id = $1", [user.id]);
    expect((await agent.get('/api/auth/me').expect(200)).body).toBeNull();
    const response = await agent.get('/api/likes').expect(401);
    expect(response.body.error).toContain('Session expirée');
  });

  it('déconnecte : le cookie est supprimé', async () => {
    const { agent } = await createLoggedInUser();
    await agent.post('/api/auth/logout').expect(204);
    expect((await agent.get('/api/auth/me').expect(200)).body).toBeNull();
  });
});

describe('E-mail de bienvenue', () => {
  it('est envoyé à l’inscription, avec l’adresse du nouveau compte', async () => {
    await anonymous()
      .post('/api/auth/register')
      .send({ username: 'Collec92', email: 'collec@example.com', password: TEST_PASSWORD })
      .expect(201);
    expect(sendWelcomeEmail).toHaveBeenCalledWith(expect.objectContaining({ email: 'collec@example.com' }));
  });
});

describe('Mot de passe oublié', () => {
  it('envoie un lien pour un email connu et répond un message générique', async () => {
    await createLoggedInUser({ email: 'oubli@example.com' });
    const response = await anonymous()
      .post('/api/auth/forgot-password')
      .send({ email: 'oubli@example.com' })
      .expect(200);
    expect(response.body.message).toMatch(/Si un compte existe/);
    expect(sendPasswordResetEmail).toHaveBeenCalledWith(
      expect.objectContaining({ email: 'oubli@example.com' }),
      expect.stringContaining('/reinitialiser-mot-de-passe?token='),
    );
  });

  it('répond le même message pour un email inconnu, sans envoyer d’e-mail', async () => {
    const response = await anonymous()
      .post('/api/auth/forgot-password')
      .send({ email: 'inconnu@example.com' })
      .expect(200);
    expect(response.body.message).toMatch(/Si un compte existe/);
    expect(sendPasswordResetEmail).not.toHaveBeenCalled();
  });

  it('réinitialise le mot de passe avec un jeton valide (puis le jeton ne sert plus)', async () => {
    const { user } = await createLoggedInUser({ email: 'reset@example.com' });
    await anonymous().post('/api/auth/forgot-password').send({ email: 'reset@example.com' }).expect(200);
    const token = lastResetToken();

    await anonymous().post('/api/auth/reset-password').send({ token, password: 'nouveau-mot-de-passe' }).expect(204);

    // L'ancien mot de passe ne marche plus, le nouveau oui.
    await anonymous().post('/api/auth/login').send({ email: 'reset@example.com', password: TEST_PASSWORD }).expect(401);
    const login = await anonymous()
      .post('/api/auth/login')
      .send({ email: 'reset@example.com', password: 'nouveau-mot-de-passe' })
      .expect(200);
    expect(login.body.id).toBe(user.id);

    // Un jeton ne sert qu'une fois.
    await anonymous().post('/api/auth/reset-password').send({ token, password: 'encore-un-autre' }).expect(400);
  });

  it('refuse un jeton inexistant, mal formé ou expiré (400)', async () => {
    await createLoggedInUser({ email: 'exp@example.com' });

    // Mal formé : refusé par la validation.
    await anonymous()
      .post('/api/auth/reset-password')
      .send({ token: 'pas-un-jeton', password: TEST_PASSWORD })
      .expect(400);

    // Bien formé mais inexistant.
    const fakeToken = 'a'.repeat(64);
    await anonymous().post('/api/auth/reset-password').send({ token: fakeToken, password: TEST_PASSWORD }).expect(400);

    // Jeton réel mais expiré : on force sa date d'expiration dans le passé.
    await anonymous().post('/api/auth/forgot-password').send({ email: 'exp@example.com' }).expect(200);
    const token = lastResetToken();
    await query("UPDATE password_reset_tokens SET expires_at = now() - interval '1 minute'");
    const response = await anonymous()
      .post('/api/auth/reset-password')
      .send({ token, password: 'nouveau-mot-de-passe' })
      .expect(400);
    expect(response.body.error).toMatch(/invalide ou expiré/);
  });
});

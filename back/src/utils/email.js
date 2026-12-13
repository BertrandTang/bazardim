import nodemailer from 'nodemailer';
import { config } from '../config/config.js';

// Un seul "transporteur" (connexion SMTP) est créé au démarrage et réutilisé pour tous les envois.
// S'il n'y a pas de serveur SMTP configuré (SMTP_HOST vide), on reste à null : les e-mails
// sont alors seulement écrits dans la console. Pratique en local et pendant les tests,
// sans avoir besoin d'une vraie boîte mail.
const transporter =
  config.SMTP_HOST && config.SMTP_USER && config.SMTP_PASSWORD
    ? nodemailer.createTransport({
        host: config.SMTP_HOST,
        port: config.SMTP_PORT,
        // Port 465 = connexion chiffrée dès le départ (SSL). Les autres ports passent par STARTTLS.
        secure: config.SMTP_PORT === 465,
        auth: { user: config.SMTP_USER, pass: config.SMTP_PASSWORD },
      })
    : null;

// Expéditeur affiché dans la boîte du destinataire, ex : "Bazardim <contact@bazardim.fr>".
const fromAddress = config.EMAIL_FROM || 'Bazardim <no-reply@bazardim.fr>';

/**
 * Envoie un e-mail, ou l'écrit dans la console si aucun serveur SMTP n'est configuré.
 * Ne lève jamais d'erreur : un e-mail raté (serveur SMTP indisponible) ne doit pas faire
 * échouer l'action en cours (une inscription, par exemple). L'erreur est seulement journalisée.
 *
 * @param {object} message
 * @param {string} message.to - Adresse du destinataire.
 * @param {string} message.subject - Objet de l'e-mail.
 * @param {string} message.text - Contenu en texte brut.
 */
export async function sendEmail({ to, subject, text }) {
  if (!transporter) {
    // Pas de SMTP : on montre le contenu dans les logs plutôt que de l'envoyer.
    if (!config.isTest) {
      console.info(`[email non envoyé — SMTP non configuré] À : ${to}\nObjet : ${subject}\n${text}`);
    }
    return;
  }

  try {
    await transporter.sendMail({ from: fromAddress, to, subject, text });
  } catch (error) {
    console.error(`Échec de l'envoi de l'e-mail à ${to} :`, error.message);
  }
}

/** E-mail de bienvenue envoyé juste après la création d'un compte. */
export function sendWelcomeEmail(user) {
  return sendEmail({
    to: user.email,
    subject: 'Bienvenue sur Bazardim !',
    text:
      `Bonjour ${user.username},\n\n` +
      'Votre compte Bazardim est créé. Vous pouvez dès maintenant acheter et vendre des figurines ' +
      'et statues de collection.\n\n' +
      `${config.FRONT_URL}\n\n` +
      'À bientôt,\nL’équipe Bazardim',
  });
}

/**
 * E-mail contenant le lien de réinitialisation du mot de passe.
 * @param {object} user - Destinataire ({ email, username }).
 * @param {string} resetUrl - Lien complet vers la page de réinitialisation (avec le jeton).
 */
export function sendPasswordResetEmail(user, resetUrl) {
  return sendEmail({
    to: user.email,
    subject: 'Réinitialisation de votre mot de passe Bazardim',
    text:
      `Bonjour ${user.username},\n\n` +
      'Vous avez demandé à réinitialiser votre mot de passe. Cliquez sur le lien ci-dessous ' +
      'pour en choisir un nouveau (valable 1 heure) :\n\n' +
      `${resetUrl}\n\n` +
      'Si vous n’êtes pas à l’origine de cette demande, ignorez cet e-mail : ' +
      'votre mot de passe actuel reste inchangé.\n\n' +
      'L’équipe Bazardim',
  });
}

import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Alert, Box, Button, Paper, Stack, TextField, Typography } from '@mui/material';
import PageMetadata from '../../components/PageMetadata/PageMetadata.jsx';
import { forgotPassword } from '../../services/api.js';

/** Page « Mot de passe oublié » : on saisit son email pour recevoir un lien de réinitialisation. */
export default function ForgotPassword() {
  const [email, setEmail] = useState('');
  // Message de confirmation (toujours le même, que l'email existe ou non).
  const [confirmation, setConfirmation] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const [isSending, setIsSending] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    setIsSending(true);
    setErrorMessage('');
    try {
      const { message } = await forgotPassword(email.trim().toLowerCase());
      setConfirmation(message);
    } catch (error) {
      setErrorMessage(error.message);
    } finally {
      setIsSending(false);
    }
  }

  return (
    <Box sx={{ display: 'flex', justifyContent: 'center', py: 6, px: 2 }}>
      <PageMetadata title="Mot de passe oublié" description="Réinitialisez votre mot de passe Bazardim." noIndex />
      <Paper elevation={3} sx={{ width: '100%', maxWidth: 420, p: 4, borderRadius: 4 }}>
        <Typography variant="h5" component="h1" gutterBottom>
          Mot de passe oublié
        </Typography>

        {confirmation ? (
          // Une fois la demande envoyée, on affiche seulement le message de confirmation.
          <Stack spacing={2}>
            <Alert severity="success">{confirmation}</Alert>
            <Typography variant="body2" align="center">
              <Link to="/auth">Retour à la connexion</Link>
            </Typography>
          </Stack>
        ) : (
          <>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 3 }}>
              Saisis ton adresse e-mail : si un compte existe, tu recevras un lien pour choisir un nouveau mot de passe.
            </Typography>
            <Box component="form" onSubmit={handleSubmit} noValidate>
              <Stack spacing={2.5}>
                <TextField
                  label="Email"
                  type="email"
                  autoComplete="email"
                  required
                  fullWidth
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                />
                {errorMessage && <Alert severity="error">{errorMessage}</Alert>}
                <Button type="submit" variant="contained" size="large" fullWidth disabled={isSending}>
                  {isSending ? 'Envoi…' : 'Envoyer le lien'}
                </Button>
                <Typography variant="body2" align="center">
                  <Link to="/auth">Retour à la connexion</Link>
                </Typography>
              </Stack>
            </Box>
          </>
        )}
      </Paper>
    </Box>
  );
}

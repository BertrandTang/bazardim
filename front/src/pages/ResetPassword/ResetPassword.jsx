import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Alert, Box, Button, Paper, Stack, Typography } from '@mui/material';
import PageMetadata from '../../components/PageMetadata/PageMetadata.jsx';
import PasswordField from '../../components/PasswordField/PasswordField.jsx';
import { resetPassword } from '../../services/api.js';

const MINIMUM_PASSWORD_LENGTH = 8;

/** Page de réinitialisation : ouverte depuis le lien reçu par e-mail (/reinitialiser-mot-de-passe?token=...). */
export default function ResetPassword() {
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token') ?? '';
  const navigate = useNavigate();

  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const [isSending, setIsSending] = useState(false);

  // Lien ouvert sans jeton (adresse tapée à la main) : on l'indique tout de suite.
  if (!token) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', py: 6, px: 2 }}>
        <PageMetadata title="Réinitialisation du mot de passe" noIndex />
        <Paper elevation={3} sx={{ width: '100%', maxWidth: 420, p: 4, borderRadius: 4 }}>
          <Typography variant="h5" component="h1" gutterBottom>
            Lien invalide
          </Typography>
          <Alert severity="error" sx={{ mb: 2 }}>
            Ce lien est incomplet. Refais une demande depuis « Mot de passe oublié ».
          </Alert>
          <Typography variant="body2" align="center">
            <Link to="/mot-de-passe-oublie">Mot de passe oublié</Link>
          </Typography>
        </Paper>
      </Box>
    );
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (password.length < MINIMUM_PASSWORD_LENGTH) {
      setErrorMessage(`Le mot de passe doit contenir au moins ${MINIMUM_PASSWORD_LENGTH} caractères.`);
      return;
    }
    if (password !== confirmPassword) {
      setErrorMessage('Les deux mots de passe ne correspondent pas.');
      return;
    }
    setIsSending(true);
    setErrorMessage('');
    try {
      await resetPassword(token, password);
      // Mot de passe changé : on envoie vers la connexion avec un message de succès.
      navigate('/auth', { replace: true, state: { notice: 'Mot de passe modifié. Vous pouvez vous connecter.' } });
    } catch (error) {
      setErrorMessage(error.message);
      setIsSending(false);
    }
  }

  return (
    <Box sx={{ display: 'flex', justifyContent: 'center', py: 6, px: 2 }}>
      <PageMetadata title="Nouveau mot de passe" description="Choisissez un nouveau mot de passe Bazardim." noIndex />
      <Paper elevation={3} sx={{ width: '100%', maxWidth: 420, p: 4, borderRadius: 4 }}>
        <Typography variant="h5" component="h1" gutterBottom>
          Nouveau mot de passe
        </Typography>
        <Box component="form" onSubmit={handleSubmit} noValidate>
          <Stack spacing={2.5}>
            <PasswordField
              label="Nouveau mot de passe"
              autoComplete="new-password"
              required
              fullWidth
              value={password}
              onChange={(event) => setPassword(event.target.value)}
            />
            <PasswordField
              label="Confirmer le mot de passe"
              autoComplete="new-password"
              required
              fullWidth
              value={confirmPassword}
              onChange={(event) => setConfirmPassword(event.target.value)}
            />
            {errorMessage && <Alert severity="error">{errorMessage}</Alert>}
            <Button type="submit" variant="contained" size="large" fullWidth disabled={isSending}>
              {isSending ? 'Enregistrement…' : 'Changer mon mot de passe'}
            </Button>
          </Stack>
        </Box>
      </Paper>
    </Box>
  );
}

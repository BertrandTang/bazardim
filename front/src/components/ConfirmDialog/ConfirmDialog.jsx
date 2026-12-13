import { Button, Dialog, DialogActions, DialogContent, DialogContentText, DialogTitle } from '@mui/material';

/**
 * Fenêtre de confirmation réutilisable (pop-up), à la place de window.confirm du navigateur :
 * elle s'intègre au design du site et reste accessible (focus piégé, touche Échap pour fermer).
 *
 * @param {object} props
 * @param {boolean} props.open - La fenêtre est-elle affichée ?
 * @param {string} props.title - Titre de la fenêtre (la question).
 * @param {React.ReactNode} props.children - Texte explicatif affiché dans la fenêtre.
 * @param {string} [props.confirmLabel] - Texte du bouton de confirmation (« Confirmer » par défaut).
 * @param {string} [props.confirmColor] - Couleur Material UI du bouton (« error » pour une suppression).
 * @param {Function} props.onConfirm - Appelée au clic sur le bouton de confirmation.
 * @param {Function} props.onClose - Appelée au clic sur « Annuler » ou à la fermeture.
 */
export default function ConfirmDialog({
  open,
  title,
  children,
  confirmLabel = 'Confirmer',
  confirmColor = 'primary',
  onConfirm,
  onClose,
}) {
  return (
    <Dialog open={open} onClose={onClose} aria-labelledby="confirm-dialog-title">
      <DialogTitle id="confirm-dialog-title">{title}</DialogTitle>
      <DialogContent>
        <DialogContentText component="div">{children}</DialogContentText>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Annuler</Button>
        <Button variant="contained" color={confirmColor} onClick={onConfirm} autoFocus>
          {confirmLabel}
        </Button>
      </DialogActions>
    </Dialog>
  );
}

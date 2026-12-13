import { fireEvent, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { PRODUCTS } from './fixtures.js';
import { addFakeMessage } from './fakeApi.js';
import { loginAs, renderWithProviders } from './renderWithProviders.jsx';
import ImageUploadField from '../src/components/ImageUploadField/ImageUploadField.jsx';
import NavBar from '../src/components/NavBar/NavBar.jsx';
import PasswordField from '../src/components/PasswordField/PasswordField.jsx';
import ProductCard from '../src/components/ProductCard/ProductCard.jsx';
import ProductForm from '../src/components/ProductForm/ProductForm.jsx';
import RequireAuth from '../src/components/RequireAuth/RequireAuth.jsx';

const vegeta = PRODUCTS[0]; // produit 1, 59.99 €, vendu par l'utilisateur 1

describe('ProductCard', () => {
  it('affiche le produit et ses liens', async () => {
    await renderWithProviders(<ProductCard product={vegeta} />);
    expect(screen.getByRole('heading', { name: vegeta.title })).toBeInTheDocument();
    expect(screen.getByText('59,99 €')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /CollectionneurDu92/ })).toHaveAttribute('href', '/user/1');
  });

  it('applique le cadrage vertical choisi par le vendeur à la photo', async () => {
    await renderWithProviders(<ProductCard product={{ ...vegeta, image_position_y: 20 }} />);
    expect(screen.getByRole('img', { name: vegeta.title })).toHaveStyle({ objectPosition: '50% 20%' });
  });

  it('envoie un visiteur vers la connexion quand il clique sur le cœur', async () => {
    const { user } = await renderWithProviders(<ProductCard product={vegeta} />);
    await user.click(screen.getByRole('button', { name: 'Ajouter aux favoris' }));
    expect(screen.getByTestId('current-location')).toHaveTextContent('/auth');
  });

  it('ajoute aux favoris et au panier', async () => {
    loginAs(2);
    const { user } = await renderWithProviders(<ProductCard product={vegeta} />);

    const likeButton = screen.getByRole('button', { name: 'Ajouter aux favoris' });
    await user.click(likeButton);
    expect(screen.getByRole('button', { name: 'Retirer des favoris' })).toHaveAttribute('aria-pressed', 'true');

    // Pièce unique : une fois ajoutée, le bouton indique qu'elle est déjà dans le panier.
    await user.click(screen.getByRole('button', { name: 'AJOUTER' }));
    expect(screen.getByRole('button', { name: 'DANS LE PANIER' })).toBeDisabled();
    expect(screen.getByText('Ajouté au panier')).toBeInTheDocument(); // annoncé aux lecteurs d'écran
  });

  it('affiche le badge "Vendu" et pas de bouton AJOUTER pour une annonce vendue', async () => {
    await renderWithProviders(<ProductCard product={{ ...vegeta, sold_at: '2026-11-23T10:00:00Z' }} />);
    expect(screen.getByText('Vendu')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'AJOUTER' })).not.toBeInTheDocument();
  });

  it('affiche Modifier / Supprimer dans la version propriétaire', async () => {
    const handleEdit = vi.fn();
    const handleDelete = vi.fn();
    const { user } = await renderWithProviders(
      <ProductCard product={vegeta} onEdit={handleEdit} onDelete={handleDelete} />,
    );

    expect(screen.queryByRole('button', { name: 'AJOUTER' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Modifier' }));
    await user.click(screen.getByRole('button', { name: 'Supprimer' }));
    expect(handleEdit).toHaveBeenCalledWith(vegeta);
    expect(handleDelete).toHaveBeenCalledWith(vegeta);
  });
});

describe('ProductForm', () => {
  it('affiche les erreurs sous les champs concernés (champ en rouge), la photo dans la bannière', async () => {
    const handleSubmit = vi.fn();
    const { user } = await renderWithProviders(
      <ProductForm submitLabel="Publier" onSubmit={handleSubmit} onCancel={vi.fn()} />,
    );

    await user.click(screen.getByRole('button', { name: 'Publier' }));
    // Chaque champ obligatoire affiche son erreur sous lui, et est marqué invalide (bordure/label rouges).
    expect(screen.getByText('Le personnage est obligatoire.')).toBeInTheDocument();
    expect(screen.getByText('La description est obligatoire.')).toBeInTheDocument();
    expect(screen.getByText('Le prix doit être supérieur à 0.')).toBeInTheDocument();
    expect(screen.getByLabelText(/Personnage/)).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByLabelText(/Prix/)).toHaveAttribute('aria-invalid', 'true');
    // La photo manquante n'est pas un champ texte : elle reste dans la bannière.
    expect(screen.getByRole('alert')).toHaveTextContent('Ajoutez une photo de votre annonce.');
    expect(handleSubmit).not.toHaveBeenCalled();

    // En corrigeant un champ, son erreur disparaît.
    await user.type(screen.getByLabelText(/Personnage/), 'Luffy');
    expect(screen.queryByText('Le personnage est obligatoire.')).not.toBeInTheDocument();
  });

  it('convertit les valeurs saisies en champs de produit, au format de l’API', async () => {
    loginAs(1); // il faut être connecté pour envoyer une image
    const handleSubmit = vi.fn();
    const { user } = await renderWithProviders(
      <ProductForm submitLabel="Publier" onSubmit={handleSubmit} onCancel={vi.fn()} />,
    );

    await user.type(screen.getByLabelText(/Personnage/), '  Luffy  ');
    await user.type(screen.getByLabelText(/Édition/), 'Gear 5');
    // Aperçu du titre, calculé pendant la saisie.
    expect(screen.getByText('Figurine – Luffy (Gear 5 Ver.)')).toBeInTheDocument();
    await user.type(screen.getByLabelText(/Description/), 'Très belle figurine');
    await user.type(screen.getByLabelText(/Prix/), '49.9');
    await user.type(screen.getByLabelText(/Tags/), 'shf, bandai, ');
    // user.upload simule le choix d'un fichier sur l'appareil.
    await user.upload(
      screen.getByLabelText('Choisir une image'),
      new File(['photo'], 'luffy.png', { type: 'image/png' }),
    );
    expect(screen.getByRole('img', { name: /Aperçu/ })).toHaveAttribute('src', expect.stringMatching(/^\/uploads\//));
    await user.click(screen.getByRole('button', { name: 'Publier' }));

    expect(handleSubmit).toHaveBeenCalledWith(
      expect.objectContaining({
        character_name: 'Luffy',
        version: 'Gear 5',
        price: 49.9,
        tags: ['shf', 'bandai'],
        has_box: true,
        category: 'FIGURINE',
        scale: '1/8',
        image_url: expect.stringMatching(/^\/uploads\/.*luffy\.png$/),
      }),
    );
    // Le titre n'est jamais envoyé : l'API le calcule.
    expect(handleSubmit.mock.calls[0][0]).not.toHaveProperty('title');
  });

  it('règle le cadrage de la photo au clavier et l’envoie avec l’annonce', async () => {
    const handleSubmit = vi.fn().mockResolvedValue();
    const { user } = await renderWithProviders(
      <ProductForm initialProduct={vegeta} submitLabel="Enregistrer" onSubmit={handleSubmit} onCancel={vi.fn()} />,
    );
    const framingSlider = screen.getByRole('slider', { name: 'Cadrage de la photo' });
    expect(framingSlider).toHaveValue('50');

    // Flèche vers le bas : la partie visible descend d'un cran ; l'aperçu suit.
    framingSlider.focus();
    await user.keyboard('{ArrowDown}{ArrowDown}');
    expect(screen.getByRole('img', { name: /Aperçu/ })).toHaveStyle({ objectPosition: '50% 48%' });

    await user.click(screen.getByRole('button', { name: 'Enregistrer' }));
    expect(handleSubmit.mock.calls[0][0]).toMatchObject({ image_position_y: 48 });
  });

  it('affiche l’erreur générale renvoyée par l’API (sans détail par champ)', async () => {
    const handleSubmit = vi
      .fn()
      .mockRejectedValue(new Error('Cette annonce est vendue : elle ne peut plus être modifiée.'));
    const { user } = await renderWithProviders(
      <ProductForm initialProduct={vegeta} submitLabel="Enregistrer" onSubmit={handleSubmit} onCancel={vi.fn()} />,
    );
    await user.click(screen.getByRole('button', { name: 'Enregistrer' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Cette annonce est vendue');
    // Le bouton est de nouveau utilisable pour corriger et renvoyer.
    expect(screen.getByRole('button', { name: 'Enregistrer' })).toBeEnabled();
  });

  it('place le détail d’erreur de l’API sous le champ concerné (EAN en rouge)', async () => {
    const apiError = Object.assign(new Error('Données invalides.'), {
      details: [{ field: 'ean_code', message: 'Le code EAN doit contenir 8 ou 13 chiffres' }],
    });
    const handleSubmit = vi.fn().mockRejectedValue(apiError);
    const { user } = await renderWithProviders(
      <ProductForm initialProduct={vegeta} submitLabel="Enregistrer" onSubmit={handleSubmit} onCancel={vi.fn()} />,
    );
    await user.click(screen.getByRole('button', { name: 'Enregistrer' }));
    expect(screen.getByText('Le code EAN doit contenir 8 ou 13 chiffres')).toBeInTheDocument();
    expect(screen.getByLabelText(/Code EAN/)).toHaveAttribute('aria-invalid', 'true');
    // Rattachée à un champ : pas de bannière d'erreur générale.
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('pré-remplit le formulaire avec le produit à modifier', async () => {
    await renderWithProviders(
      <ProductForm initialProduct={vegeta} submitLabel="Enregistrer" onSubmit={vi.fn()} onCancel={vi.fn()} />,
    );
    expect(screen.getByLabelText(/Personnage/)).toHaveValue(vegeta.character_name);
    expect(screen.getByText(`Figurine – ${vegeta.character_name} (${vegeta.version} Ver.)`)).toBeInTheDocument();
    expect(screen.getByLabelText(/Tags/)).toHaveValue('articulée, shf, bandai, premium');
  });
});

describe('NavBar', () => {
  it('lance une recherche en ajoutant ?q= à l’adresse', async () => {
    const { user } = await renderWithProviders(<NavBar />, { route: '/cart' });
    await user.type(screen.getByRole('searchbox', { name: 'Rechercher un produit' }), 'luffy{Enter}');
    expect(screen.getByTestId('current-location')).toHaveTextContent('/?q=luffy');
  });

  it('donne accès à la page « Comment ça marche ? »', async () => {
    await renderWithProviders(<NavBar />);
    expect(screen.getByRole('link', { name: 'COMMENT ÇA MARCHE ?' })).toHaveAttribute('href', '/comment-ca-marche');
  });

  it('propose Connexion et Inscription à un visiteur', async () => {
    await renderWithProviders(<NavBar />);
    expect(screen.getByRole('link', { name: 'Connexion' })).toHaveAttribute('href', '/auth');
    expect(screen.getByRole('link', { name: 'Inscription' })).toHaveAttribute('href', '/signup');
  });

  it('affiche le lien « MODÉRATION » seulement aux administrateurs', async () => {
    loginAs(1);
    const { unmount } = await renderWithProviders(<NavBar />);
    expect(screen.queryByRole('link', { name: 'MODÉRATION' })).not.toBeInTheDocument();
    unmount();

    loginAs(8); // administrateur
    await renderWithProviders(<NavBar />);
    expect(screen.getByRole('link', { name: 'MODÉRATION' })).toHaveAttribute('href', '/admin/licences');
  });

  it('ouvre le menu des catégories au clavier et le ferme avec Échap', async () => {
    const { user } = await renderWithProviders(<NavBar />);
    const categoriesButton = screen.getByRole('button', { name: 'CATEGORIES' });

    categoriesButton.focus();
    await user.keyboard('{Enter}');
    expect(categoriesButton).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('link', { name: 'Statues' })).toBeVisible();

    await user.keyboard('{Escape}');
    expect(categoriesButton).toHaveAttribute('aria-expanded', 'false');
    expect(categoriesButton).toHaveFocus();
  });

  it('affiche une pastille avec le nombre de messages non lus', async () => {
    addFakeMessage({ sender_id: 2, recipient_id: 1, product_id: 1, content: 'Bonjour' });
    addFakeMessage({ sender_id: 2, recipient_id: 1, product_id: 1, content: 'Toujours là ?' });
    loginAs(1);
    await renderWithProviders(<NavBar />);
    const messagesLink = screen.getByRole('link', { name: 'Messages (2 non lus)' });
    expect(messagesLink).toHaveTextContent('2');
  });

  it('affiche Messages, Profil et Déconnexion quand l’utilisateur est connecté', async () => {
    loginAs(1);
    const { user } = await renderWithProviders(<NavBar />);
    // Sans message non lu : pas de pastille.
    expect(screen.getByRole('link', { name: 'Messages' })).toHaveAttribute('href', '/messages');
    expect(screen.getByRole('link', { name: 'Profil' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Déconnexion' }));
    expect(screen.getByRole('link', { name: 'Connexion' })).toBeInTheDocument();
  });
});

describe('RequireAuth', () => {
  it('redirige vers la connexion si personne n’est connecté', async () => {
    await renderWithProviders(
      <RequireAuth>
        <p>Page privée</p>
      </RequireAuth>,
      { route: '/profile', path: '/profile' },
    );
    expect(screen.queryByText('Page privée')).not.toBeInTheDocument();
    expect(screen.getByTestId('current-location')).toHaveTextContent('/auth');
  });

  it('affiche la page si l’utilisateur est connecté', async () => {
    loginAs(1);
    await renderWithProviders(
      <RequireAuth>
        <p>Page privée</p>
      </RequireAuth>,
    );
    expect(screen.getByText('Page privée')).toBeInTheDocument();
  });
});

describe('PasswordField', () => {
  it('affiche puis masque le mot de passe avec le bouton œil', async () => {
    const { user } = await renderWithProviders(<PasswordField label="Mot de passe" />);
    const passwordInput = screen.getByLabelText('Mot de passe');
    expect(passwordInput).toHaveAttribute('type', 'password');

    await user.click(screen.getByRole('button', { name: 'Afficher le mot de passe' }));
    expect(passwordInput).toHaveAttribute('type', 'text');

    await user.click(screen.getByRole('button', { name: 'Masquer le mot de passe' }));
    expect(passwordInput).toHaveAttribute('type', 'password');
  });
});

describe('ImageUploadField', () => {
  /** Simule le choix d'un fichier (sans tenir compte de l'attribut accept, pour tester nos propres vérifications). */
  function chooseFile(file) {
    fireEvent.change(screen.getByLabelText('Choisir une image'), { target: { files: [file] } });
  }

  it('refuse un fichier qui n’est pas une image JPEG, PNG ou WebP', async () => {
    const handleChange = vi.fn();
    await renderWithProviders(<ImageUploadField label="Photo" imageUrl="" onChange={handleChange} />);
    chooseFile(new File(['texte'], 'notes.pdf', { type: 'application/pdf' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Format non accepté');
    expect(handleChange).not.toHaveBeenCalled();
  });

  it('refuse une image de plus de 2 Mo', async () => {
    const handleChange = vi.fn();
    await renderWithProviders(<ImageUploadField label="Photo" imageUrl="" onChange={handleChange} />);
    chooseFile(new File([new Uint8Array(2 * 1024 * 1024 + 1)], 'enorme.jpg', { type: 'image/jpeg' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Image trop lourde : 2 Mo maximum.');
    expect(handleChange).not.toHaveBeenCalled();
  });

  it('affiche le refus de l’API (ex : visiteur non connecté)', async () => {
    const handleChange = vi.fn();
    const { user } = await renderWithProviders(<ImageUploadField label="Photo" imageUrl="" onChange={handleChange} />);
    await user.upload(screen.getByLabelText('Choisir une image'), new File(['photo'], 'a.png', { type: 'image/png' }));
    expect(screen.getByRole('alert')).toHaveTextContent('Vous devez être connecté.');
  });
});

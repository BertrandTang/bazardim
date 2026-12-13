// Fausse API utilisée par les tests du front, à la place de src/services/api.js (voir setup.js).
//
// Pourquoi ? Les tests du front doivent vérifier l'interface, sans dépendre d'un serveur lancé
// ni d'une base de données. Ce fichier exporte les MÊMES fonctions que src/services/api.js,
// mais elles lisent et modifient des données gardées en mémoire (copiées de fixtures.js).
// Les règles importantes de la vraie API sont reproduites (connexion, droits du propriétaire...).
// La vraie API est testée de son côté, dans back/tests/.
import { randomUUID } from 'node:crypto';
import { buildProductTitle } from '../src/utils/productTitle.js';
import { computeServiceFee } from '../src/utils/serviceFee.js';
import { PRODUCTS, TEST_PASSWORD, USERS } from './fixtures.js';

export class ApiError extends Error {
  constructor(status, message, details = []) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

/**
 * Reproduit quelques règles de validation de l'API qui renvoient un détail par champ,
 * pour tester l'affichage des erreurs sous les champs du formulaire de produit.
 */
function validateProductFields(productFields) {
  const details = [];
  if (productFields.price > 1_000_000) {
    details.push({ field: 'price', message: 'Trop grand : nombre doit être <=1000000' });
  }
  if (productFields.ean_code && !/^(\d{8}|\d{13})$/.test(productFields.ean_code)) {
    details.push({ field: 'ean_code', message: 'Le code EAN doit contenir 8 ou 13 chiffres' });
  }
  if (details.length > 0) {
    throw new ApiError(400, 'Données invalides.', details);
  }
}

// État de la fausse base de données, remis à zéro avant chaque test (resetFakeApi).
let database;

/** Remet les données d'origine : appelé avant chaque test dans setup.js. */
export function resetFakeApi() {
  // structuredClone fait une copie complète : les tests ne modifient jamais fixtures.js.
  database = {
    // Chaque compte reçoit le mot de passe de test.
    users: USERS.map((user) => ({ ...user, password: TEST_PASSWORD })),
    // Au départ, toutes les annonces sont en vente (sold_at vide).
    products: PRODUCTS.map((product) => ({ ...product, sold_at: null })),
    likes: [], // { userId, productId }
    messages: [],
    orders: [],
    // Licences des données de test : toutes validées au départ (comme les licences de démo).
    licences: [...new Set(PRODUCTS.map((product) => product.licence_name).filter(Boolean))].map((name, index) => ({
      id: index + 1,
      name,
      status: 'approved',
      aliases: [],
    })),
    loggedInUserId: null,
  };
}

/** Simule un utilisateur déjà connecté (cookie de connexion présent) avant d'afficher un composant. */
export function setLoggedInUser(userId) {
  database.loggedInUserId = userId;
}

/** Ajoute un message directement dans la fausse base (pour préparer un test). */
export function addFakeMessage(message) {
  database.messages.push({
    id: database.messages.length + 1,
    is_read: false,
    created_at: new Date().toISOString(),
    ...message,
  });
}

// ----- Outils internes -----

/** Ce que l'API renvoie pour un compte : jamais le mot de passe. */
function toAccount(user) {
  return {
    id: user.id,
    username: user.username,
    email: user.email,
    profile_image_url: user.profile_image_url,
    role: user.role,
  };
}

function getLoggedInUser() {
  const user = database.users.find((candidate) => candidate.id === database.loggedInUserId);
  if (!user) {
    throw new ApiError(401, 'Vous devez être connecté.');
  }
  return user;
}

function findProduct(productId) {
  const product = database.products.find((candidate) => candidate.id === Number(productId));
  if (!product) {
    throw new ApiError(404, 'Produit introuvable.');
  }
  return product;
}

function checkOwner(product, user) {
  if (product.owner_id !== user.id && user.role !== 'admin') {
    throw new ApiError(403, 'Vous ne pouvez modifier que vos propres annonces.');
  }
}

function nextId(items) {
  return Math.max(0, ...items.map((item) => item.id)) + 1;
}

/** Message complété avec les pseudos et le titre de l'annonce, comme le renvoie l'API. */
function toMessageResponse(message) {
  const findUsername = (userId) => database.users.find((user) => user.id === userId)?.username;
  return {
    ...message,
    sender_username: findUsername(message.sender_id),
    recipient_username: findUsername(message.recipient_id),
    product_title: database.products.find((product) => product.id === message.product_id)?.title ?? null,
  };
}

// ----- Comptes et connexion -----

export async function fetchCurrentUser() {
  const user = database.users.find((candidate) => candidate.id === database.loggedInUserId);
  return user ? toAccount(user) : null;
}

export async function login(email, password) {
  const user = database.users.find((candidate) => candidate.email === email && candidate.password === password);
  if (!user) {
    throw new ApiError(401, 'Email ou mot de passe incorrect.');
  }
  database.loggedInUserId = user.id;
  return toAccount(user);
}

export async function register({ username, email, password }) {
  if (database.users.some((user) => user.email === email)) {
    throw new ApiError(409, 'Un compte existe déjà avec cet email.');
  }
  const user = { id: nextId(database.users), username, email, password, profile_image_url: null, role: 'user' };
  database.users.push(user);
  database.loggedInUserId = user.id;
  return toAccount(user);
}

export async function logout() {
  database.loggedInUserId = null;
  return null;
}

/** Demande de réinitialisation : réponse générique ; on garde un faux jeton pour le compte trouvé. */
export async function forgotPassword(email) {
  const user = database.users.find((candidate) => candidate.email === email);
  if (user) {
    database.resetTokens = database.resetTokens ?? {};
    database.resetTokens[`token-${user.id}`] = user.id;
  }
  return { message: 'Si un compte existe pour cet email, un lien de réinitialisation vient d’être envoyé.' };
}

/** Réinitialisation : change le mot de passe si le jeton est connu (puis le jeton ne sert plus). */
export async function resetPassword(token, password) {
  const userId = database.resetTokens?.[token];
  if (!userId) {
    throw new ApiError(400, 'Lien de réinitialisation invalide ou expiré. Refaites une demande.');
  }
  const user = database.users.find((candidate) => candidate.id === userId);
  user.password = password;
  delete database.resetTokens[token];
  return null;
}

export async function fetchPublicProfile(userId) {
  const user = database.users.find((candidate) => candidate.id === Number(userId));
  if (!user) {
    throw new ApiError(404, 'Utilisateur introuvable.');
  }
  return { id: user.id, username: user.username, profile_image_url: user.profile_image_url };
}

export async function updateAccount(changes) {
  const user = getLoggedInUser();
  const isChangingEmail = changes.email !== undefined && changes.email !== user.email;
  if ((isChangingEmail || changes.new_password) && changes.current_password !== user.password) {
    throw new ApiError(403, 'Mot de passe actuel incorrect.');
  }
  user.username = changes.username ?? user.username;
  user.email = changes.email ?? user.email;
  user.profile_image_url = changes.profile_image_url ?? user.profile_image_url;
  user.password = changes.new_password ?? user.password;
  return toAccount(user);
}

export async function deleteAccount(currentPassword) {
  const user = getLoggedInUser();
  if (currentPassword !== user.password) {
    throw new ApiError(403, 'Mot de passe actuel incorrect.');
  }
  database.users = database.users.filter((candidate) => candidate.id !== user.id);
  database.loggedInUserId = null;
  return null;
}

/** Vrai si le compte existe encore (pour vérifier une suppression dans un test). */
export function fakeUserExists(userId) {
  return database.users.some((user) => user.id === userId);
}

// ----- Images -----

let uploadedImageCount = 0;

/** Simule l'envoi d'une image : renvoie une fausse adresse "/uploads/...". */
export async function uploadImage(imageFile) {
  getLoggedInUser();
  uploadedImageCount += 1;
  return { image_url: `/uploads/fausse-image-${uploadedImageCount}-${imageFile.name}` };
}

// ----- Annonces -----

export async function fetchProducts() {
  return structuredClone(database.products);
}

// ----- Licences (version simplifiée de l'API : comparaison sans majuscules ni espaces autour) -----

const simplify = (text) => text.trim().toLowerCase();

/** Nom officiel de la licence saisie : licence existante, synonyme, ou nouvelle licence « en attente ». */
function resolveLicenceName(licenceName) {
  if (!licenceName) {
    return licenceName;
  }
  const existing = database.licences.find(
    (licence) => simplify(licence.name) === simplify(licenceName) || licence.aliases.includes(simplify(licenceName)),
  );
  if (existing) {
    return existing.name;
  }
  database.licences.push({ id: nextId(database.licences), name: licenceName, status: 'pending', aliases: [] });
  return licenceName;
}

function findLicence(licenceId) {
  const licence = database.licences.find((candidate) => candidate.id === licenceId);
  if (!licence) {
    throw new ApiError(404, 'Licence introuvable.');
  }
  return licence;
}

function checkAdmin() {
  if (getLoggedInUser().role !== 'admin') {
    throw new ApiError(403, 'Réservé aux administrateurs.');
  }
}

export async function fetchLicences() {
  return database.licences
    .filter((licence) => licence.status === 'approved')
    .map((licence) => licence.name)
    .sort();
}

export async function fetchAdminLicences() {
  checkAdmin();
  return database.licences
    .map((licence) => ({
      ...structuredClone(licence),
      product_count: database.products.filter((product) => product.licence_name === licence.name).length,
    }))
    .sort((first, second) => (first.status === 'pending' ? -1 : 1) - (second.status === 'pending' ? -1 : 1));
}

export async function updateLicence(licenceId, changes) {
  checkAdmin();
  const licence = findLicence(licenceId);
  if (changes.name) {
    database.products
      .filter((product) => product.licence_name === licence.name)
      .forEach((product) => (product.licence_name = changes.name));
    licence.aliases.push(simplify(licence.name));
    licence.name = changes.name;
  }
  if (changes.status) {
    licence.status = changes.status;
  }
  return structuredClone(licence);
}

export async function mergeLicence(licenceId, targetLicenceId) {
  checkAdmin();
  const source = findLicence(licenceId);
  const target = findLicence(targetLicenceId);
  database.products
    .filter((product) => product.licence_name === source.name)
    .forEach((product) => (product.licence_name = target.name));
  target.aliases.push(simplify(source.name), ...source.aliases);
  database.licences = database.licences.filter((licence) => licence.id !== source.id);
  return null;
}

export async function addLicenceAlias(licenceId, alias) {
  checkAdmin();
  const licence = findLicence(licenceId);
  if (database.licences.some((candidate) => candidate.aliases.includes(simplify(alias)))) {
    throw new ApiError(409, 'Ce synonyme existe déjà.');
  }
  licence.aliases.push(simplify(alias));
  return { normalized_alias: simplify(alias), licence_id: licence.id };
}

export async function deleteLicenceAlias(licenceId, alias) {
  checkAdmin();
  const licence = findLicence(licenceId);
  licence.aliases = licence.aliases.filter((candidate) => candidate !== alias);
  return null;
}

/** Ajoute directement une licence en attente (pour préparer un test). */
export function addFakePendingLicence(name) {
  database.licences.push({ id: nextId(database.licences), name, status: 'pending', aliases: [] });
}

export async function createProduct(productFields) {
  const user = getLoggedInUser();
  validateProductFields(productFields);
  productFields = {
    ...productFields,
    licence_name: resolveLicenceName(productFields.licence_name),
    // Comme l'API : le titre est calculé, jamais repris du formulaire.
    title: buildProductTitle(productFields),
  };
  const product = { ...productFields, id: nextId(database.products), owner_id: user.id, owner_username: user.username };
  database.products.push(product);
  return structuredClone(product);
}

export async function updateProduct(productId, productFields) {
  const product = findProduct(productId);
  checkOwner(product, getLoggedInUser());
  validateProductFields(productFields);
  if (product.sold_at) {
    throw new ApiError(409, 'Cette annonce est vendue : elle ne peut plus être modifiée.');
  }
  Object.assign(product, productFields);
  if (productFields.character_name !== undefined) {
    product.title = buildProductTitle(product);
  }
  if (productFields.licence_name !== undefined) {
    product.licence_name = resolveLicenceName(productFields.licence_name);
  }
  return structuredClone(product);
}

export async function deleteProduct(productId) {
  const product = findProduct(productId);
  checkOwner(product, getLoggedInUser());
  database.products = database.products.filter((candidate) => candidate.id !== product.id);
  return null;
}

// ----- Favoris -----

export async function fetchLikedProducts() {
  const user = getLoggedInUser();
  const likedIds = database.likes.filter((like) => like.userId === user.id).map((like) => like.productId);
  return database.products.filter((product) => likedIds.includes(product.id));
}

export async function likeProduct(productId) {
  const user = getLoggedInUser();
  findProduct(productId);
  database.likes.push({ userId: user.id, productId });
  return null;
}

export async function unlikeProduct(productId) {
  const user = getLoggedInUser();
  database.likes = database.likes.filter((like) => !(like.userId === user.id && like.productId === productId));
  return null;
}

// ----- Commandes et paiement -----

/** Marque une commande comme payée et ses produits comme vendus (simule la confirmation de Stripe). */
export function markFakeOrderAsPaid(orderId) {
  const order = database.orders.find((candidate) => candidate.id === orderId);
  order.status = 'paid';
  order.paid_at = new Date().toISOString();
  for (const item of order.items) {
    findProduct(item.product_id).sold_at = order.paid_at;
  }
}

/** Marque directement une annonce comme vendue (pour préparer un test). */
export function markFakeProductAsSold(productId) {
  findProduct(productId).sold_at = new Date().toISOString();
}

export async function createOrder({
  product_ids: productIds,
  shipping_name: shippingName,
  shipping_phone: shippingPhone,
  shipping_address: shippingAddress,
}) {
  const user = getLoggedInUser();
  if (productIds.length === 0) {
    throw new ApiError(400, 'Le panier est vide.');
  }
  const orderItems = productIds.map((productId) => {
    const product = findProduct(productId);
    if (product.sold_at) {
      throw new ApiError(409, `« ${product.title} » vient d’être vendu, retirez-le de votre panier.`);
    }
    if (product.owner_id === user.id) {
      throw new ApiError(400, `Vous ne pouvez pas acheter votre propre annonce (« ${product.title} »).`);
    }
    database.lastOrderItemId = (database.lastOrderItemId ?? 0) + 1;
    return {
      id: database.lastOrderItemId,
      product_id: product.id,
      product_title: product.title,
      price: product.price,
      shipped_at: null,
    };
  });
  const itemsTotalInCents = orderItems.reduce((total, item) => total + Math.round(item.price * 100), 0);
  const serviceFee = computeServiceFee(itemsTotalInCents / 100);
  const order = {
    // Comme la vraie API : l'identifiant exposé est un UUID public, pas un entier qui se suit.
    id: randomUUID(),
    buyer_id: user.id,
    status: 'pending',
    service_fee: serviceFee,
    total_price: (itemsTotalInCents + Math.round(serviceFee * 100)) / 100,
    shipping_name: shippingName,
    shipping_phone: shippingPhone,
    shipping_address: shippingAddress,
    created_at: new Date().toISOString(),
    paid_at: null,
    items: orderItems,
  };
  database.orders.push(order);
  // Numéro interne seulement pour fabriquer une fausse URL Stripe lisible dans les tests.
  database.lastOrderNumber = (database.lastOrderNumber ?? 0) + 1;
  return {
    order_id: order.id,
    checkout_url: `https://checkout.stripe.com/c/pay/fausse-session-${database.lastOrderNumber}`,
  };
}

/** Dernière commande créée (utile aux tests, puisque l'identifiant est un UUID non prévisible). */
export function getLastFakeOrder() {
  return structuredClone(database.orders.at(-1));
}

/** Comme l'API : seules les commandes payées sont listées. */
export async function fetchOrders() {
  const user = getLoggedInUser();
  return structuredClone(database.orders.filter((order) => order.buyer_id === user.id && order.status === 'paid'));
}

/** Ventes : pour chaque annonce de l'utilisateur dans une commande payée, l'acheteur. */
export async function fetchSales() {
  const user = getLoggedInUser();
  const sales = [];
  for (const order of database.orders.filter((candidate) => candidate.status === 'paid')) {
    for (const item of order.items) {
      if (findProduct(item.product_id).owner_id === user.id) {
        const buyer = database.users.find((candidate) => candidate.id === order.buyer_id);
        sales.push({
          order_item_id: item.id,
          product_id: item.product_id,
          buyer_id: order.buyer_id,
          buyer_username: buyer.username,
          shipping_name: order.shipping_name,
          shipping_phone: order.shipping_phone,
          shipping_address: order.shipping_address,
          paid_at: order.paid_at,
          shipped_at: item.shipped_at,
        });
      }
    }
  }
  return sales;
}

/** Le vendeur marque un article vendu comme expédié (mêmes règles que l'API). */
export async function markItemAsShipped(orderItemId) {
  const user = getLoggedInUser();
  const order = database.orders.find((candidate) => candidate.items.some((item) => item.id === orderItemId));
  const item = order?.items.find((candidate) => candidate.id === orderItemId);
  if (!item || findProduct(item.product_id).owner_id !== user.id) {
    throw new ApiError(404, 'Vente introuvable.');
  }
  if (item.shipped_at) {
    throw new ApiError(409, 'Cet article est déjà marqué comme expédié.');
  }
  item.shipped_at = new Date().toISOString();
  return { order_item_id: item.id, shipped_at: item.shipped_at };
}

export async function fetchOrder(orderId) {
  const user = getLoggedInUser();
  // L'identifiant est un UUID (texte) : on compare directement, sans conversion en nombre.
  const order = database.orders.find((candidate) => candidate.id === orderId && candidate.buyer_id === user.id);
  if (!order) {
    throw new ApiError(404, 'Commande introuvable.');
  }
  return structuredClone(order);
}

// ----- Messagerie -----

export async function fetchReceivedMessages() {
  const user = getLoggedInUser();
  return database.messages.filter((message) => message.recipient_id === user.id).map(toMessageResponse);
}

export async function fetchSentMessages() {
  const user = getLoggedInUser();
  return database.messages.filter((message) => message.sender_id === user.id).map(toMessageResponse);
}

export async function fetchUnreadMessageCount() {
  const user = getLoggedInUser();
  const count = database.messages.filter((message) => message.recipient_id === user.id && !message.is_read).length;
  return { count };
}

export async function sendMessage({ recipient_id: recipientId, product_id: productId, content }) {
  const user = getLoggedInUser();
  if (recipientId === user.id) {
    throw new ApiError(400, 'Vous ne pouvez pas vous envoyer un message.');
  }
  const message = {
    id: nextId(database.messages),
    sender_id: user.id,
    recipient_id: recipientId,
    product_id: productId,
    content,
    is_read: false,
    created_at: new Date().toISOString(),
  };
  database.messages.push(message);
  return toMessageResponse(message);
}

export async function markMessageAsRead(messageId) {
  const message = database.messages.find((candidate) => candidate.id === messageId);
  message.is_read = true;
  return null;
}

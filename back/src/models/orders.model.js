import { query, withTransaction } from '../config/database.js';

// Une commande avec ses articles. json_agg regroupe les articles (order_items) de chaque commande
// dans un tableau JSON "items" ; FILTER ignore la ligne vide d'une commande sans article.
const ORDER_SELECT = `
  SELECT
    orders.public_id AS id,
    orders.buyer_id,
    orders.status,
    orders.total_price,
    orders.service_fee,
    orders.shipping_name,
    orders.shipping_phone,
    orders.shipping_address,
    orders.stripe_session_id,
    orders.created_at,
    orders.paid_at,
    COALESCE(
      json_agg(
        json_build_object(
          'product_id', order_items.product_id,
          'product_title', order_items.product_title,
          'price', order_items.price,
          'shipped_at', order_items.shipped_at
        )
        ORDER BY order_items.id
      ) FILTER (WHERE order_items.id IS NOT NULL),
      '[]'
    ) AS items
  FROM orders
  LEFT JOIN order_items ON order_items.order_id = orders.id`;

/**
 * Crée une commande "en attente de paiement" et ses articles, dans une transaction
 * (soit tout est enregistré, soit rien). Retourne l'id interne (entier, privé) et
 * l'identifiant public (UUID) de la commande.
 */
export async function insertOrder({ buyerId, shipping, totalPrice, serviceFee, lines }) {
  return withTransaction(async (transactionQuery) => {
    const rows = await transactionQuery(
      `INSERT INTO orders (buyer_id, shipping_name, shipping_phone, shipping_address, total_price, service_fee)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING id, public_id`,
      [buyerId, shipping.name, shipping.phone, shipping.address, totalPrice, serviceFee],
    );
    const { id, public_id: publicId } = rows[0];

    for (const line of lines) {
      await transactionQuery(
        `INSERT INTO order_items (order_id, product_id, product_title, price)
         VALUES ($1, $2, $3, $4)`,
        [id, line.productId, line.productTitle, line.price],
      );
    }
    return { id, publicId };
  });
}

/** Retient l'identifiant de la session de paiement Stripe de la commande. */
export async function setOrderStripeSession(orderId, stripeSessionId) {
  await query('UPDATE orders SET stripe_session_id = $1 WHERE id = $2', [stripeSessionId, orderId]);
}

/**
 * Marque comme payée la commande liée à cette session Stripe (si elle ne l'est pas déjà),
 * puis marque ses produits comme vendus. Les deux se font dans une transaction :
 * on ne peut pas avoir une commande payée dont les produits seraient encore en vente.
 */
export async function markOrderAsPaid(stripeSessionId) {
  await withTransaction(async (transactionQuery) => {
    const paidOrders = await transactionQuery(
      `UPDATE orders SET status = 'paid', paid_at = now()
       WHERE stripe_session_id = $1 AND status = 'pending'
       RETURNING id`,
      [stripeSessionId],
    );
    // Commande déjà payée (ou inconnue) : rien d'autre à faire.
    if (paidOrders.length === 0) {
      return;
    }
    await transactionQuery(
      `UPDATE products SET sold_at = now()
       WHERE sold_at IS NULL
         AND id IN (SELECT product_id FROM order_items WHERE order_id = $1)`,
      [paidOrders[0].id],
    );
  });
}

export async function deleteOrderById(orderId) {
  await query('DELETE FROM orders WHERE id = $1', [orderId]);
}

/** Commande à partir de son identifiant public (UUID), celui exposé dans les URL. */
export async function findOrderByPublicId(publicId) {
  const rows = await query(`${ORDER_SELECT} WHERE orders.public_id = $1 GROUP BY orders.id`, [publicId]);
  return rows[0] ?? null;
}

/**
 * Commandes payées d'un acheteur, de la plus récente à la plus ancienne.
 * Une commande « en attente » (paiement abandonné sur Stripe) n'est pas montrée :
 * comme sur la plupart des sites marchands, une commande n'existe pour l'acheteur qu'une fois payée.
 * Son panier, lui, est resté intact : il peut recommander.
 */
export async function findOrdersByBuyer(buyerId) {
  return query(
    `${ORDER_SELECT} WHERE orders.buyer_id = $1 AND orders.status = 'paid'
     GROUP BY orders.id ORDER BY orders.created_at DESC, orders.id DESC`,
    [buyerId],
  );
}

/**
 * Ventes d'un vendeur : pour chacune de ses annonces vendues (commande payée), qui l'a achetée, quand,
 * à qui et où l'expédier (nom, téléphone, adresse) et si elle a déjà été expédiée.
 * LEFT JOIN sur users : si l'acheteur a supprimé son compte (buyer_id vide), la vente reste listée,
 * avec un pseudo vide.
 */
export async function findSalesBySeller(sellerId) {
  return query(
    `SELECT
       order_items.id AS order_item_id,
       order_items.product_id,
       orders.buyer_id,
       users.username AS buyer_username,
       orders.shipping_name,
       orders.shipping_phone,
       orders.shipping_address,
       orders.paid_at,
       order_items.shipped_at
     FROM order_items
     JOIN orders ON orders.id = order_items.order_id
     JOIN products ON products.id = order_items.product_id
     LEFT JOIN users ON users.id = orders.buyer_id
     WHERE products.owner_id = $1 AND orders.status = 'paid'
     ORDER BY orders.paid_at DESC`,
    [sellerId],
  );
}

/**
 * Une ligne de commande avec ce qu'il faut pour vérifier qui peut la marquer comme expédiée :
 * le vendeur de l'annonce (owner_id), le statut de la commande et la date d'expédition.
 */
export async function findOrderItemForShipping(orderItemId) {
  const rows = await query(
    `SELECT order_items.id, order_items.shipped_at, orders.status, products.owner_id
     FROM order_items
     JOIN orders ON orders.id = order_items.order_id
     JOIN products ON products.id = order_items.product_id
     WHERE order_items.id = $1`,
    [orderItemId],
  );
  return rows[0] ?? null;
}

/** Enregistre la date d'expédition d'une ligne de commande et la renvoie. */
export async function markOrderItemAsShipped(orderItemId) {
  const rows = await query(
    'UPDATE order_items SET shipped_at = now() WHERE id = $1 RETURNING id AS order_item_id, shipped_at',
    [orderItemId],
  );
  return rows[0];
}

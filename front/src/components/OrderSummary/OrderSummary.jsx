import { Link } from 'react-router-dom';
import { formatDate } from '../../utils/formatDate.js';
import { formatPrice } from '../../utils/productHelpers.js';
import './OrderSummary.css';

// Texte affiché pour chaque statut de commande renvoyé par l'API.
const STATUS_LABELS = {
  pending: 'En attente de paiement',
  paid: 'Payée',
};

/**
 * Récapitulatif d'une commande : date, statut, articles, adresse et total.
 * Utilisé sur la page de confirmation et dans l'onglet "Mes commandes" du profil.
 */
export default function OrderSummary({ order }) {
  // L'identifiant est un UUID (long) : on n'en montre que le début, en majuscules, comme référence lisible.
  const reference = String(order.id).slice(0, 8).toUpperCase();
  return (
    <article className="order-summary">
      <header className="order-summary-header">
        <h2>
          Commande n° {reference} du {formatDate(order.created_at)}
        </h2>
        <span className={`order-status ${order.status}`}>{STATUS_LABELS[order.status] ?? order.status}</span>
      </header>

      <ul className="order-summary-items">
        {order.items.map((item, index) => (
          // L'annonce a pu être supprimée depuis (product_id vide) : on garde le titre copié à l'achat.
          <li key={item.product_id ?? `deleted-${index}`}>
            <span>
              {item.product_id ? (
                <Link to={`/product/${item.product_id}`}>{item.product_title}</Link>
              ) : (
                item.product_title
              )}
              {/* Suivi de l'envoi, une fois la commande payée : chaque vendeur expédie de son côté. */}
              {order.status === 'paid' && (
                <span className={item.shipped_at ? 'order-item-shipping shipped' : 'order-item-shipping'}>
                  {item.shipped_at ? `Expédié le ${formatDate(item.shipped_at)}` : 'En préparation'}
                </span>
              )}
            </span>
            <span>{formatPrice(item.price)}</span>
          </li>
        ))}
      </ul>

      {/* Les commandes passées avant l'ajout des frais de service en ont 0 € : on n'affiche pas la ligne. */}
      {order.service_fee > 0 && (
        <p className="order-summary-fee">Frais de service : {formatPrice(order.service_fee)}</p>
      )}
      <p className="order-summary-address">
        Livraison : {order.shipping_name}, {order.shipping_address}
      </p>
      <p className="order-summary-total">
        Total : <strong>{formatPrice(order.total_price)}</strong>
      </p>
    </article>
  );
}

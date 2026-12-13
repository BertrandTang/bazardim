// Filtres et tri de la liste des annonces (barre ProductFilters, au-dessus de la liste).

/**
 * Ordres de tri proposés. `compare` est donnée à .toSorted() : un résultat négatif place `first` avant `second`.
 * Les identifiants sont attribués dans l'ordre de création : le plus grand est l'annonce la plus récente.
 */
export const SORT_OPTIONS = [
  { value: 'recent', label: 'Plus récentes', compare: (first, second) => second.id - first.id },
  { value: 'prix-croissant', label: 'Prix croissant', compare: (first, second) => first.price - second.price },
  { value: 'prix-decroissant', label: 'Prix décroissant', compare: (first, second) => second.price - first.price },
];

// Paramètres d'URL des filtres (ex : /figurines?fabricant=Banpresto&prix_max=50&tri=prix-croissant).
export const FILTER_PARAMS = ['fabricant', 'prix_min', 'prix_max', 'tri'];

/**
 * Lit les filtres dans l'URL et les applique à une liste de produits (filtre puis tri).
 * Garder les filtres dans l'URL permet de partager ou de mettre en favori une recherche.
 */
export function applyProductFilters(products, searchParams) {
  const manufacturer = (searchParams.get('fabricant') ?? '').toLowerCase();
  // Number('') vaut 0 : un champ vide ne filtre donc rien. Sans prix maximum, aucune limite (Infinity).
  const minimumPrice = Number(searchParams.get('prix_min')) || 0;
  const maximumPrice = Number(searchParams.get('prix_max')) || Infinity;
  const sortOption = SORT_OPTIONS.find((option) => option.value === searchParams.get('tri')) ?? SORT_OPTIONS[0];

  return products
    .filter(
      (product) =>
        (!manufacturer || product.manufacturer?.toLowerCase() === manufacturer) &&
        product.price >= minimumPrice &&
        product.price <= maximumPrice,
    )
    .toSorted(sortOption.compare);
}

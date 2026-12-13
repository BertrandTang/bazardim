import { useSearchParams } from 'react-router-dom';
import Button from '@mui/material/Button';
import MenuItem from '@mui/material/MenuItem';
import TextField from '@mui/material/TextField';
import { FILTER_PARAMS, SORT_OPTIONS } from '../../utils/productFilters.js';
import './ProductFilters.css';

/**
 * Barre de filtres au-dessus de la liste des annonces : fabricant, prix minimum et maximum, tri.
 * `products` sert à proposer la liste des fabricants présents.
 */
export default function ProductFilters({ products }) {
  const [searchParams, setSearchParams] = useSearchParams();

  // Fabricants présents, sans doublon de majuscules ("Megahouse" / "MegaHouse"), par ordre alphabétique.
  const manufacturersByLowercase = new Map();
  for (const product of products) {
    if (product.manufacturer && !manufacturersByLowercase.has(product.manufacturer.toLowerCase())) {
      manufacturersByLowercase.set(product.manufacturer.toLowerCase(), product.manufacturer);
    }
  }
  const manufacturers = [...manufacturersByLowercase.values()].sort((first, second) =>
    first.localeCompare(second, 'fr'),
  );

  /** Met à jour un paramètre de l'URL en gardant les autres (licence, recherche...). Vide = paramètre retiré. */
  function updateParam(name, value) {
    // replace : on ne crée pas une entrée d'historique à chaque chiffre tapé.
    setSearchParams(
      (previousParams) => {
        const nextParams = new URLSearchParams(previousParams);
        if (value) {
          nextParams.set(name, value);
        } else {
          nextParams.delete(name);
        }
        return nextParams;
      },
      { replace: true },
    );
  }

  function clearFilters() {
    setSearchParams(
      (previousParams) => {
        const nextParams = new URLSearchParams(previousParams);
        FILTER_PARAMS.forEach((name) => nextParams.delete(name));
        return nextParams;
      },
      { replace: true },
    );
  }

  const hasActiveFilter = FILTER_PARAMS.some((name) => searchParams.has(name));

  return (
    <div className="product-filters" role="search" aria-label="Filtrer et trier les annonces">
      <TextField
        select
        size="small"
        label="Fabricant"
        className="product-filters-manufacturer"
        value={searchParams.get('fabricant') ?? ''}
        onChange={(event) => updateParam('fabricant', event.target.value)}
      >
        <MenuItem value="">Tous</MenuItem>
        {manufacturers.map((manufacturer) => (
          <MenuItem key={manufacturer} value={manufacturer}>
            {manufacturer}
          </MenuItem>
        ))}
      </TextField>
      <TextField
        size="small"
        type="number"
        label="Prix min (€)"
        className="product-filters-price"
        slotProps={{ htmlInput: { min: 0 } }}
        value={searchParams.get('prix_min') ?? ''}
        onChange={(event) => updateParam('prix_min', event.target.value)}
      />
      <TextField
        size="small"
        type="number"
        label="Prix max (€)"
        className="product-filters-price"
        slotProps={{ htmlInput: { min: 0 } }}
        value={searchParams.get('prix_max') ?? ''}
        onChange={(event) => updateParam('prix_max', event.target.value)}
      />
      <TextField
        select
        size="small"
        label="Trier par"
        className="product-filters-sort"
        value={searchParams.get('tri') ?? SORT_OPTIONS[0].value}
        onChange={(event) => updateParam('tri', event.target.value === SORT_OPTIONS[0].value ? '' : event.target.value)}
      >
        {SORT_OPTIONS.map((option) => (
          <MenuItem key={option.value} value={option.value}>
            {option.label}
          </MenuItem>
        ))}
      </TextField>
      {hasActiveFilter && (
        <Button size="small" onClick={clearFilters}>
          Effacer les filtres
        </Button>
      )}
    </div>
  );
}

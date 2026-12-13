import { describe, expect, it } from 'vitest';
import { formatPrice, getImageObjectPosition, getProductImage } from '../src/utils/productHelpers.js';

describe('getImageObjectPosition', () => {
  it('centre la photo par défaut et applique le cadrage vertical choisi', () => {
    expect(getImageObjectPosition({})).toBe('50% 50%');
    expect(getImageObjectPosition({ image_position_y: 0 })).toBe('50% 0%');
    expect(getImageObjectPosition({ image_position_y: 20 })).toBe('50% 20%');
  });
});

describe('getProductImage', () => {
  it('garde une image utilisable (URL http(s) ou chemin du site)', () => {
    expect(getProductImage({ id: 1, image_url: 'https://exemple.com/a.jpg' })).toBe('https://exemple.com/a.jpg');
    expect(getProductImage({ id: 1, image_url: '/img/img_3.jpg' })).toBe('/img/img_3.jpg');
  });

  it('choisit toujours la même image de démo quand l’image est absente ou inutilisable', () => {
    const product = { id: 7, image_url: null };
    expect(getProductImage(product)).toBe('/img/img_8.jpg');
    expect(getProductImage(product)).toBe(getProductImage(product));
    expect(getProductImage({ id: 11, image_url: 'pas-une-url.jpg' })).toBe('/img/img_1.jpg');
  });
});

describe('formatPrice', () => {
  // Format français : virgule décimale, et espace pour séparer les milliers.
  // (L'espace inséré par Intl est une espace insécable, d'où le \s dans les expressions.)
  it('affiche deux décimales, une virgule et le symbole euro', () => {
    expect(formatPrice(59.9)).toMatch(/^59,90\s€$/);
    expect(formatPrice('12')).toMatch(/^12,00\s€$/);
  });

  it('sépare les milliers par une espace', () => {
    expect(formatPrice(10000)).toMatch(/^10\s000,00\s€$/);
  });
});

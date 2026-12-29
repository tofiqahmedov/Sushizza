import type { Product } from '../shared/types.ts';

const IMG_ET_BREAD = '/src/assets/images/et_doner_bread_1798572738167.jpg';
const IMG_ET_DURUM = '/src/assets/images/et_doner_durum_1798572739125.jpg';
const IMG_ET_PLATE = '/src/assets/images/et_doner_plate_1798572739068.jpg';
const IMG_TOYUQ_BREAD = '/src/assets/images/toyuq_doner_bread_1798572739625.jpg';
const IMG_TOYUQ_LAVASH = '/src/assets/images/doner_lavash_wrap_1798557423610.jpg';
const IMG_TOYUQ_PLATE = '/src/assets/images/toyuq_doner_plate_1798572739882.jpg';
const IMG_DRINKS = '/src/assets/images/cold_drinks_ayran_1798572741800.jpg';

export const LEGACY_STARTER_PRODUCT_IDS = new Set([
  'prod-philadelphia',
  'prod-pepperoni',
  'prod-dragon',
  'prod-doner',
]);

interface MenuSeedRow {
  id: string;
  name: string;
  category: 'Ət dönər' | 'Toyuq dönər' | 'Sərin içkilər';
  price: number;
  imageUrl: string;
}

const KASSAP_MENU_SEED: MenuSeedRow[] = [
  // Ət dönər (12)
  { id: 'kd-et-corekde', name: 'Ət çörəkdə', category: 'Ət dönər', price: 3.5, imageUrl: IMG_ET_BREAD },
  { id: 'kd-et-tombik', name: 'Ət tombik', category: 'Ət dönər', price: 4.0, imageUrl: IMG_ET_BREAD },
  { id: 'kd-et-tombik-kasarli', name: 'Ət tombik kaşarlı', category: 'Ət dönər', price: 4.5, imageUrl: IMG_ET_BREAD },
  { id: 'kd-et-boyuk-corekde', name: 'Ət böyük çörəkdə', category: 'Ət dönər', price: 4.0, imageUrl: IMG_ET_BREAD },
  { id: 'kd-et-lavasda', name: 'Ət lavaşda', category: 'Ət dönər', price: 4.5, imageUrl: IMG_ET_DURUM },
  { id: 'kd-et-saurma-lavasda', name: 'Ət şaurma lavaşda', category: 'Ət dönər', price: 4.5, imageUrl: IMG_ET_DURUM },
  { id: 'kd-et-basdirma', name: 'Ət basdırma', category: 'Ət dönər', price: 5.5, imageUrl: IMG_ET_BREAD },
  { id: 'kd-et-hatay', name: 'Ət hatay üslulu', category: 'Ət dönər', price: 6.0, imageUrl: IMG_ET_DURUM },
  { id: 'kd-et-zurna', name: 'Ət zurna dürüm (40sm)', category: 'Ət dönər', price: 6.5, imageUrl: IMG_ET_DURUM },
  { id: 'kd-et-porsion', name: 'Ət porsion', category: 'Ət dönər', price: 8.0, imageUrl: IMG_ET_PLATE },
  { id: 'kd-et-plov-ustu', name: 'Ət plov üstü', category: 'Ət dönər', price: 9.0, imageUrl: IMG_ET_PLATE },
  { id: 'kd-et-iskender', name: 'Ət iskəndər', category: 'Ət dönər', price: 9.0, imageUrl: IMG_ET_PLATE },

  // Toyuq dönər (15)
  { id: 'kd-toyuq-corekde', name: 'Çörəkdə dönər', category: 'Toyuq dönər', price: 2.5, imageUrl: IMG_TOYUQ_BREAD },
  { id: 'kd-toyuq-boyuk', name: 'Böyük dönər', category: 'Toyuq dönər', price: 3.5, imageUrl: IMG_TOYUQ_BREAD },
  { id: 'kd-toyuq-tombik', name: 'Tombik dönər', category: 'Toyuq dönər', price: 3.5, imageUrl: IMG_TOYUQ_BREAD },
  { id: 'kd-toyuq-basdirma', name: 'Toyuq basdırma', category: 'Toyuq dönər', price: 4.0, imageUrl: IMG_TOYUQ_BREAD },
  { id: 'kd-toyuq-corekde-saurma', name: 'Çörəkdə şaurma', category: 'Toyuq dönər', price: 3.0, imageUrl: IMG_TOYUQ_BREAD },
  { id: 'kd-toyuq-tombik-kasarli', name: 'Tombik kaşarlı', category: 'Toyuq dönər', price: 4.0, imageUrl: IMG_TOYUQ_BREAD },
  { id: 'kd-toyuq-lavas', name: 'Lavaş dönər', category: 'Toyuq dönər', price: 3.5, imageUrl: IMG_TOYUQ_LAVASH },
  { id: 'kd-toyuq-lavas-saurma', name: 'Lavaş şaurma', category: 'Toyuq dönər', price: 3.5, imageUrl: IMG_TOYUQ_LAVASH },
  { id: 'kd-toyuq-hatay', name: 'Hatay üsulu dürüm', category: 'Toyuq dönər', price: 5.0, imageUrl: IMG_TOYUQ_LAVASH },
  { id: 'kd-toyuq-antakya', name: 'Antakya üsulu dürüm', category: 'Toyuq dönər', price: 5.0, imageUrl: IMG_TOYUQ_LAVASH },
  { id: 'kd-toyuq-zurna', name: 'Zurna dürüm (40 sm)', category: 'Toyuq dönər', price: 5.0, imageUrl: IMG_TOYUQ_LAVASH },
  { id: 'kd-toyuq-tahin', name: 'Tahin souslu dürüm', category: 'Toyuq dönər', price: 5.0, imageUrl: IMG_TOYUQ_LAVASH },
  { id: 'kd-toyuq-kasarli-durum', name: 'Kaşarlı dürüm', category: 'Toyuq dönər', price: 4.0, imageUrl: IMG_TOYUQ_LAVASH },
  { id: 'kd-toyuq-porsion', name: 'Porsion dönər', category: 'Toyuq dönər', price: 7.0, imageUrl: IMG_TOYUQ_PLATE },
  { id: 'kd-toyuq-plovustu', name: 'Plovüstü dönər', category: 'Toyuq dönər', price: 7.0, imageUrl: IMG_TOYUQ_PLATE },

  // Sərin içkilər (6)
  { id: 'kd-drink-cfs-05', name: 'Cola/fanta/sprite 0.5L', category: 'Sərin içkilər', price: 2.0, imageUrl: IMG_DRINKS },
  { id: 'kd-drink-cfs-1l', name: 'Cola/fanta/sprite 1L', category: 'Sərin içkilər', price: 2.5, imageUrl: IMG_DRINKS },
  { id: 'kd-drink-cfs-banka', name: 'Cola/fanta/sprite banka', category: 'Sərin içkilər', price: 2.0, imageUrl: IMG_DRINKS },
  { id: 'kd-drink-su-05', name: 'Su 0.5L', category: 'Sərin içkilər', price: 0.6, imageUrl: IMG_DRINKS },
  { id: 'kd-drink-su-1l', name: 'Su 1L', category: 'Sərin içkilər', price: 1.0, imageUrl: IMG_DRINKS },
  { id: 'kd-drink-ayran', name: 'Ayran', category: 'Sərin içkilər', price: 1.0, imageUrl: IMG_DRINKS },
];

export function createKassapCatalogProducts(baseTimeMs = Date.now()): Product[] {
  return KASSAP_MENU_SEED.map((item, idx) => ({
    id: item.id,
    name: item.name,
    category: item.category,
    price: item.price,
    discountType: 'none',
    discountValue: 0,
    ingredients: '',
    imageUrl: item.imageUrl,
    imageUrls: [item.imageUrl],
    addons: [],
    createdAt: new Date(baseTimeMs - idx * 1000).toISOString(),
  }));
}

export function hasLegacyStarterProducts(products: Pick<Product, 'id'>[]): boolean {
  return products.some((p) => LEGACY_STARTER_PRODUCT_IDS.has(p.id));
}

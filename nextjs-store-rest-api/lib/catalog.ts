// El catálogo no guarda ningún secreto, así que lo pueden importar los componentes de cliente.
// Es la única fuente de los nombres y los precios de la tienda.

export const CURRENCY = "USD";

// Lo máximo de un producto por pedido. Lo comparten el carrito y el servidor: así el carrito
// nunca arma un pedido que el servidor rechace.
export const MAX_QUANTITY = 99;

export type Product = {
  id: string;
  name: string;
  description: string;
  price: number;
  emoji: string;
};

export const products: Product[] = [
  {
    id: "cafe-molido",
    name: "Café molido 500 g",
    description: "Café de altura, tostado medio y molido para colar.",
    price: 8.5,
    emoji: "☕",
  },
  {
    id: "chocolate-oscuro",
    name: "Chocolate oscuro 70 %",
    description: "Tableta de 100 g hecha con cacao venezolano.",
    price: 4,
    emoji: "🍫",
  },
  {
    id: "miel-de-abejas",
    name: "Miel de abejas 250 g",
    description: "Miel pura de flores silvestres, en frasco de vidrio.",
    price: 6.25,
    emoji: "🍯",
  },
  {
    id: "taza-de-ceramica",
    name: "Taza de cerámica",
    description: "Taza esmaltada de 350 ml, hecha a mano.",
    price: 12,
    emoji: "🍵",
  },
];

export function findProduct(id: string): Product | undefined {
  return products.find((product) => product.id === id);
}

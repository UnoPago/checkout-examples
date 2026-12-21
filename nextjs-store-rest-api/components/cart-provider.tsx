"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { z } from "zod";
import { findProduct } from "@/lib/catalog";

const STORAGE_KEY = "carrito";
const MAX_QUANTITY = 99;

// El carrito vive solo en el navegador: el servidor no tiene nada que guardar hasta que existe
// un pedido. Cada línea es un producto y su cantidad, nunca un precio: el precio lo pone el
// servidor desde el catálogo.
const storedCartSchema = z.array(
  z.object({
    productId: z.string(),
    quantity: z.number().int().min(1).max(MAX_QUANTITY),
  }),
);

export type CartLine = z.infer<typeof storedCartSchema>[number];

type Cart = {
  lines: CartLine[];
  // false hasta leer localStorage: antes, el carrito vacío no es el del comprador.
  loaded: boolean;
  lineCount: number;
  add: (productId: string) => void;
  setQuantity: (productId: string, quantity: number) => void;
  remove: (productId: string) => void;
  clear: () => void;
};

const CartContext = createContext<Cart | null>(null);

// Un carrito guardado que no se puede leer se descarta, y también la línea de un producto que
// ya no está en el catálogo.
function readStoredCart(): CartLine[] {
  const stored = localStorage.getItem(STORAGE_KEY);
  if (stored === null) return [];
  let data: unknown;
  try {
    data = JSON.parse(stored);
  } catch {
    return [];
  }
  const parsed = storedCartSchema.safeParse(data);
  if (!parsed.success) return [];
  return parsed.data.filter((line) => findProduct(line.productId) !== undefined);
}

export function CartProvider({ children }: { children: ReactNode }) {
  const [lines, setLines] = useState<CartLine[]>([]);
  const [loaded, setLoaded] = useState(false);

  // Lee localStorage después de montar, así el render del servidor y el primero del navegador
  // coinciden.
  useEffect(() => {
    setLines(readStoredCart());
    setLoaded(true);
  }, []);

  useEffect(() => {
    if (loaded) localStorage.setItem(STORAGE_KEY, JSON.stringify(lines));
  }, [lines, loaded]);

  const add = (productId: string) =>
    setLines((current) =>
      current.some((line) => line.productId === productId)
        ? current.map((line) =>
            line.productId === productId
              ? { ...line, quantity: Math.min(line.quantity + 1, MAX_QUANTITY) }
              : line,
          )
        : [...current, { productId, quantity: 1 }],
    );

  const setQuantity = (productId: string, quantity: number) => {
    const allowed = Math.min(Math.max(quantity, 1), MAX_QUANTITY);
    setLines((current) =>
      current.map((line) => (line.productId === productId ? { ...line, quantity: allowed } : line)),
    );
  };

  const remove = (productId: string) =>
    setLines((current) => current.filter((line) => line.productId !== productId));

  const clear = () => setLines([]);

  const cart: Cart = {
    lines,
    loaded,
    lineCount: lines.length,
    add,
    setQuantity,
    remove,
    clear,
  };

  return <CartContext value={cart}>{children}</CartContext>;
}

export function useCart(): Cart {
  const cart = useContext(CartContext);
  if (!cart) throw new Error("useCart solo funciona dentro de <CartProvider>.");
  return cart;
}

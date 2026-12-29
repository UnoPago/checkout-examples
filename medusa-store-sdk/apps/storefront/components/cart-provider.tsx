"use client";

import type { HttpTypes } from "@medusajs/types";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { errorMessage, medusa } from "@/lib/medusa";

const STORAGE_KEY = "cart_id";

// Además de lo que Medusa devuelve siempre, el total de cada línea.
const CART_FIELDS = "+items.total";

const LOAD_FAILED = "No pudimos conectar con la tienda. Revisa que Medusa esté corriendo.";
const UPDATE_FAILED = "No pudimos cambiar tu carrito. Intenta de nuevo.";

type Cart = {
  // La región dice en qué moneda vende la tienda y con qué proveedores cobra.
  region: HttpTypes.StoreRegion | null;
  // El carrito vive en Medusa: el navegador solo guarda su id.
  cart: HttpTypes.StoreCart | null;
  // false hasta leer localStorage y preguntarle a Medusa.
  loaded: boolean;
  error: string | null;
  lineCount: number;
  add: (variantId: string) => Promise<void>;
  setQuantity: (lineId: string, quantity: number) => Promise<void>;
  remove: (lineId: string) => Promise<void>;
  refresh: () => Promise<HttpTypes.StoreCart | null>;
  forget: () => void;
};

const CartContext = createContext<Cart | null>(null);

// El id del carrito guardado. /pedidos/confirmar lo lee para completar el carrito, aunque el
// webhook ya lo haya convertido en un pedido.
export function readCartId(): string | null {
  return localStorage.getItem(STORAGE_KEY);
}

// Un carrito que ya es un pedido no se puede cambiar, y tampoco uno que Medusa ya no tiene: el
// siguiente producto empieza un carrito nuevo.
async function retrieveOpenCart(cartId: string): Promise<HttpTypes.StoreCart | null> {
  try {
    const { cart } = await medusa().store.cart.retrieve(cartId, { fields: CART_FIELDS });
    return cart.completed_at ? null : cart;
  } catch (error) {
    if (!(error instanceof Error && "status" in error && error.status === 404)) throw error;
    localStorage.removeItem(STORAGE_KEY);
    return null;
  }
}

export function CartProvider({ children }: { children: ReactNode }) {
  const [region, setRegion] = useState<HttpTypes.StoreRegion | null>(null);
  const [cart, setCart] = useState<HttpTypes.StoreCart | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Lee localStorage después de montar, así el render del servidor y el primero del navegador
  // coinciden.
  useEffect(() => {
    let active = true;
    async function load() {
      try {
        // La tienda de ejemplo tiene una sola región, la que crea `pnpm seed`.
        const { regions } = await medusa().store.region.list();
        const cartId = readCartId();
        const storedCart = cartId ? await retrieveOpenCart(cartId) : null;
        if (!active) return;
        setRegion(regions[0] ?? null);
        setCart(storedCart);
      } catch (cause) {
        if (active) setError(errorMessage(cause, LOAD_FAILED));
      }
      if (active) setLoaded(true);
    }
    load();
    return () => {
      active = false;
    };
  }, []);

  // Cada cambio va a Medusa, que responde con el carrito y sus totales recalculados. Si el
  // carrito tenía una sesión de pago, Medusa la borra, y el proveedor cancela la de UnoPago.
  async function change(request: () => Promise<HttpTypes.StoreCart>) {
    setError(null);
    try {
      setCart(await request());
    } catch (cause) {
      setError(errorMessage(cause, UPDATE_FAILED));
    }
  }

  const add = (variantId: string) =>
    change(async () => {
      let cartId = cart?.id;
      if (!cartId) {
        if (!region) throw new Error("La tienda no tiene una región.");
        const created = await medusa().store.cart.create({ region_id: region.id });
        cartId = created.cart.id;
        localStorage.setItem(STORAGE_KEY, cartId);
      }
      const updated = await medusa().store.cart.createLineItem(
        cartId,
        { variant_id: variantId, quantity: 1 },
        { fields: CART_FIELDS },
      );
      return updated.cart;
    });

  const setQuantity = (lineId: string, quantity: number) =>
    change(async () => {
      if (!cart) throw new Error("No hay un carrito.");
      const updated = await medusa().store.cart.updateLineItem(
        cart.id,
        lineId,
        { quantity },
        { fields: CART_FIELDS },
      );
      return updated.cart;
    });

  const remove = (lineId: string) =>
    change(async () => {
      if (!cart) throw new Error("No hay un carrito.");
      await medusa().store.cart.deleteLineItem(cart.id, lineId);
      const updated = await medusa().store.cart.retrieve(cart.id, { fields: CART_FIELDS });
      return updated.cart;
    });

  // Vuelve a leer el carrito, con su sesión de pago como esté ahora.
  async function refresh() {
    const cartId = readCartId();
    const current = cartId ? await retrieveOpenCart(cartId) : null;
    setCart(current);
    return current;
  }

  // El carrito ya es un pedido.
  function forget() {
    localStorage.removeItem(STORAGE_KEY);
    setCart(null);
  }

  const value: Cart = {
    region,
    cart,
    loaded,
    error,
    lineCount: cart?.items?.length ?? 0,
    add,
    setQuantity,
    remove,
    refresh,
    forget,
  };

  return <CartContext value={value}>{children}</CartContext>;
}

export function useCart(): Cart {
  const cart = useContext(CartContext);
  if (!cart) throw new Error("useCart solo funciona dentro de <CartProvider>.");
  return cart;
}

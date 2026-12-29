"use client";

import { useState } from "react";
import { useCart } from "@/components/cart-provider";

export function AddToCartButton({ variantId }: { variantId: string }) {
  const { cart, add } = useCart();
  const [adding, setAdding] = useState(false);
  const quantity = cart?.items?.find((item) => item.variant_id === variantId)?.quantity ?? 0;

  async function addOne() {
    setAdding(true);
    await add(variantId);
    setAdding(false);
  }

  // El encabezado cuenta líneas, no unidades: la cantidad junto al botón muestra que otra
  // unidad del mismo producto sí entró.
  return (
    <div className="add-to-cart">
      <button type="button" className="button" disabled={adding} onClick={addOne}>
        Agregar al carrito
      </button>
      {quantity > 0 && <span>{quantity} en el carrito</span>}
    </div>
  );
}

"use client";

import { useCart } from "@/components/cart-provider";

export function AddToCartButton({ productId }: { productId: string }) {
  const { lines, add } = useCart();
  const quantity = lines.find((line) => line.productId === productId)?.quantity ?? 0;

  // El encabezado cuenta líneas, no unidades: la cantidad junto al botón muestra que otra
  // unidad del mismo producto sí entró.
  return (
    <div className="add-to-cart">
      <button type="button" className="button" onClick={() => add(productId)}>
        Agregar al carrito
      </button>
      {quantity > 0 && <span>{quantity} en el carrito</span>}
    </div>
  );
}

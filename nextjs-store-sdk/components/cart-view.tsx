"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { z } from "zod";
import { useCart } from "@/components/cart-provider";
import { CURRENCY, findProduct } from "@/lib/catalog";

const priceFormat = new Intl.NumberFormat("es-VE", { style: "currency", currency: CURRENCY });

// Solo los campos que lee la pantalla.
const createdOrderSchema = z.object({ orderId: z.string() });
const errorResponseSchema = z.object({ message: z.string() });

const ORDER_FAILED = "No pudimos crear tu pedido. Intenta de nuevo.";

export function CartView() {
  const router = useRouter();
  const { lines, loaded, setQuantity, remove, clear } = useCart();
  const [placingOrder, setPlacingOrder] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function placeOrder() {
    setPlacingOrder(true);
    setError(null);
    try {
      // Cada línea lleva solo el producto y la cantidad: el nombre y el precio los pone el
      // servidor desde el catálogo.
      const response = await fetch("/api/orders", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ items: lines }),
      });
      const body: unknown = await response.json();
      const created = createdOrderSchema.safeParse(body);
      if (response.ok && created.success) {
        // El carrito ya es un pedido: se vacía, y el pedido se paga en su propia pantalla.
        clear();
        router.push(`/pedidos/${created.data.orderId}/pagar`);
        return;
      }
      // Los 400 y 502 de la tienda traen un mensaje en español para el comprador.
      const failure = errorResponseSchema.safeParse(body);
      setError(failure.success ? failure.data.message : ORDER_FAILED);
    } catch {
      setError(ORDER_FAILED);
    }
    setPlacingOrder(false);
  }

  // Antes de leer localStorage no se sabe qué hay en el carrito.
  if (!loaded) return null;

  if (lines.length === 0) {
    // Con el pedido creado, el carrito queda vacío mientras se abre la pantalla de pago.
    if (placingOrder) {
      return (
        <section className="panel">
          <p>Abriendo el pago de tu pedido…</p>
        </section>
      );
    }
    return (
      <section className="panel">
        <h2>Tu carrito está vacío</h2>
        <p>Agrega productos desde el catálogo.</p>
        <Link href="/">Ver el catálogo</Link>
      </section>
    );
  }

  // El proveedor ya descartó las líneas de productos que no están en el catálogo.
  const rows = lines.flatMap((line) => {
    const product = findProduct(line.productId);
    return product ? [{ product, quantity: line.quantity }] : [];
  });
  const subtotal = rows.reduce((sum, row) => sum + row.product.price * row.quantity, 0);

  return (
    <>
      <section className="panel">
        <ul className="order-lines">
          {rows.map(({ product, quantity }) => (
            <li key={product.id} className="order-line cart-line">
              <span className="cart-line-name">{product.name}</span>
              <span className="cart-line-controls">
                <button
                  type="button"
                  className="button button-secondary"
                  aria-label={`Una unidad menos de ${product.name}`}
                  disabled={placingOrder || quantity <= 1}
                  onClick={() => setQuantity(product.id, quantity - 1)}
                >
                  −
                </button>
                <span className="cart-line-quantity">{quantity}</span>
                <button
                  type="button"
                  className="button button-secondary"
                  aria-label={`Una unidad más de ${product.name}`}
                  disabled={placingOrder}
                  onClick={() => setQuantity(product.id, quantity + 1)}
                >
                  +
                </button>
                <button
                  type="button"
                  className="button button-secondary"
                  aria-label={`Quitar ${product.name} del carrito`}
                  disabled={placingOrder}
                  onClick={() => remove(product.id)}
                >
                  Quitar
                </button>
              </span>
              <span className="cart-line-amount">
                {priceFormat.format(product.price * quantity)}
              </span>
            </li>
          ))}
        </ul>
        <div className="order-total">
          <span>Subtotal</span>
          <span>{priceFormat.format(subtotal)}</span>
        </div>
      </section>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      <button type="button" className="button" disabled={placingOrder} onClick={placeOrder}>
        {placingOrder ? "Creando tu pedido…" : "Ir a pagar"}
      </button>
    </>
  );
}

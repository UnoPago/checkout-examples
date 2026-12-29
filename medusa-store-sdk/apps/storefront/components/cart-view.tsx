"use client";

import Link from "next/link";
import { useState } from "react";
import { useCart } from "@/components/cart-provider";
import { formatPrice } from "@/lib/medusa";

export function CartView() {
  const { cart, loaded, error, setQuantity, remove } = useCart();
  const [updating, setUpdating] = useState(false);

  async function update(action: () => Promise<void>) {
    setUpdating(true);
    await action();
    setUpdating(false);
  }

  // Antes de leer localStorage y preguntarle a Medusa no se sabe qué hay en el carrito.
  if (!loaded) return null;

  const items = cart?.items ?? [];
  if (!cart || items.length === 0) {
    return (
      <>
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <section className="panel">
          <h2>Tu carrito está vacío</h2>
          <p>Agrega productos desde el catálogo.</p>
          <Link href="/">Ver el catálogo</Link>
        </section>
      </>
    );
  }

  return (
    <>
      <section className="panel">
        <ul className="order-lines">
          {items.map((item) => {
            const name = item.product_title ?? item.title;
            return (
              <li key={item.id} className="order-line cart-line">
                <span className="cart-line-name">{name}</span>
                <span className="cart-line-controls">
                  <button
                    type="button"
                    className="button button-secondary"
                    aria-label={`Una unidad menos de ${name}`}
                    disabled={updating || item.quantity <= 1}
                    onClick={() => update(() => setQuantity(item.id, item.quantity - 1))}
                  >
                    −
                  </button>
                  <span className="cart-line-quantity">{item.quantity}</span>
                  <button
                    type="button"
                    className="button button-secondary"
                    aria-label={`Una unidad más de ${name}`}
                    disabled={updating}
                    onClick={() => update(() => setQuantity(item.id, item.quantity + 1))}
                  >
                    +
                  </button>
                  <button
                    type="button"
                    className="button button-secondary"
                    aria-label={`Quitar ${name} del carrito`}
                    disabled={updating}
                    onClick={() => update(() => remove(item.id))}
                  >
                    Quitar
                  </button>
                </span>
                <span className="cart-line-amount">
                  {formatPrice(item.total ?? item.unit_price * item.quantity, cart.currency_code)}
                </span>
              </li>
            );
          })}
        </ul>
        <div className="order-total">
          <span>Total</span>
          <span>{formatPrice(cart.total, cart.currency_code)}</span>
        </div>
      </section>
      {error && (
        <>
          <p className="form-error" role="alert">
            {error}
          </p>
          {/* Medusa no deja cambiar un carrito con un pago en curso o ya hecho. */}
          <p>
            <Link href="/pedidos/confirmar">¿Ya pagaste este carrito? Confirma tu pedido</Link>
          </p>
        </>
      )}
      <Link className="button" href="/pagar">
        Ir a pagar
      </Link>
    </>
  );
}

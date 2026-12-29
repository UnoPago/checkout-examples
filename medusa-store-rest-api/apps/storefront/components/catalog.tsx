"use client";

import type { HttpTypes } from "@medusajs/types";
import { useEffect, useState } from "react";
import { AddToCartButton } from "@/components/add-to-cart-button";
import { useCart } from "@/components/cart-provider";
import { errorMessage, formatPrice, medusa } from "@/lib/medusa";

export function Catalog() {
  const { region, loaded, error: cartError } = useCart();
  const [products, setProducts] = useState<HttpTypes.StoreProduct[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Medusa calcula el precio de cada variante para una región: sin region_id no hay precio.
  useEffect(() => {
    if (!region) return;
    let active = true;
    medusa()
      .store.product.list({
        region_id: region.id,
        fields: "*variants.calculated_price,+metadata",
        order: "title",
      })
      .then(({ products }) => {
        if (active) setProducts(products);
      })
      .catch((cause) => {
        if (active) setError(errorMessage(cause, "No pudimos cargar el catálogo."));
      });
    return () => {
      active = false;
    };
  }, [region]);

  const message = error ?? cartError;
  if (message) {
    return (
      <p className="form-error" role="alert">
        {message}
      </p>
    );
  }
  if (loaded && !region) {
    return (
      <section className="panel">
        <h2>La tienda todavía no tiene datos</h2>
        <p>
          Corre <code>pnpm seed</code> para crear la región y el catálogo.
        </p>
      </section>
    );
  }
  if (!products) return null;

  return (
    <ul className="product-grid">
      {products.flatMap((product) => {
        // Cada producto de la tienda de ejemplo tiene una sola variante.
        const variant = product.variants?.[0];
        const price = variant?.calculated_price;
        if (!variant || typeof price?.calculated_amount !== "number" || !price.currency_code) {
          return [];
        }
        const emoji = product.metadata?.emoji;
        return [
          <li key={product.id} className="product-card">
            {typeof emoji === "string" && (
              <span className="product-emoji" aria-hidden="true">
                {emoji}
              </span>
            )}
            <h2>{product.title}</h2>
            <p className="product-description">{product.description}</p>
            <p className="product-price">
              {formatPrice(price.calculated_amount, price.currency_code)}
            </p>
            <AddToCartButton variantId={variant.id} />
          </li>,
        ];
      })}
    </ul>
  );
}

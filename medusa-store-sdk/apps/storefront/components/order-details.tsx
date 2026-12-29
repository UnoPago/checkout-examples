"use client";

import type { HttpTypes } from "@medusajs/types";
import Link from "next/link";
import { useEffect, useState } from "react";
import { OrderLines } from "@/components/order-lines";
import { errorMessage, medusa } from "@/lib/medusa";

export function OrderDetails({ orderId }: { orderId: string }) {
  const [order, setOrder] = useState<HttpTypes.StoreOrder | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    medusa()
      .store.order.retrieve(orderId)
      .then(({ order }) => {
        if (active) setOrder(order);
      })
      .catch((cause) => {
        if (active) setError(errorMessage(cause, "No encontramos este pedido."));
      });
    return () => {
      active = false;
    };
  }, [orderId]);

  if (error) {
    return (
      <section className="panel">
        <h2>{error}</h2>
        <Link href="/">Volver al catálogo</Link>
      </section>
    );
  }
  if (!order) return null;

  // Medusa crea el pedido cuando UnoPago confirma el pago, así que nace pagado: lo que
  // registró como pagado cubre el total.
  const paid = order.summary.paid_total >= order.total;

  return (
    <>
      <section className="panel" role="status">
        {paid ? (
          <>
            <h2>Pago confirmado</h2>
            <p>Recibimos tu pago. Gracias por tu compra.</p>
          </>
        ) : (
          <>
            <h2>Pedido recibido</h2>
            <p>Todavía no vemos su pago completo.</p>
          </>
        )}
        <p>Pedido n.º {order.display_id}</p>
      </section>
      <OrderLines items={order.items ?? []} total={order.total} currencyCode={order.currency_code} />
      <Link href="/">Volver al catálogo</Link>
    </>
  );
}

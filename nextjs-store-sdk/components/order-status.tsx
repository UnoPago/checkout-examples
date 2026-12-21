"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { z } from "zod";

const POLL_INTERVAL_MS = 3_000;
const POLL_DURATION_MS = 5 * 60_000;

// Solo el campo que lee la pantalla.
const orderResponseSchema = z.object({
  status: z.enum(["PENDING", "PAID", "EXPIRED", "CANCELED"]),
});

type Status = z.infer<typeof orderResponseSchema>["status"];

export function OrderStatus({ orderId, initialStatus }: { orderId: string; initialStatus: Status }) {
  const [status, setStatus] = useState(initialStatus);
  const [pollingStopped, setPollingStopped] = useState(false);

  // Mientras el pedido está pendiente, le pregunta a la tienda, no a UnoPago: el pedido solo
  // cambia cuando llega el webhook.
  useEffect(() => {
    if (status !== "PENDING") return;
    let active = true;
    const deadline = Date.now() + POLL_DURATION_MS;
    const interval = setInterval(async () => {
      if (Date.now() > deadline) {
        clearInterval(interval);
        setPollingStopped(true);
        return;
      }
      try {
        const response = await fetch(`/api/orders/${orderId}`, { cache: "no-store" });
        if (!response.ok) return;
        const order = orderResponseSchema.safeParse(await response.json());
        if (active && order.success) setStatus(order.data.status);
      } catch {
        // Un fallo de red se reintenta en la siguiente vuelta.
      }
    }, POLL_INTERVAL_MS);
    return () => {
      active = false;
      clearInterval(interval);
    };
  }, [orderId, status]);

  return (
    <section className="panel" role="status">
      {status === "PENDING" && (
        <>
          <h2>Estamos confirmando tu pago</h2>
          {pollingStopped ? (
            <p>Si ya pagaste, recarga la página en unos minutos.</p>
          ) : (
            <p>Esta pantalla se actualiza sola cuando se confirme.</p>
          )}
          <Link href={`/pedidos/${orderId}/pagar`}>¿Todavía no pagaste? Ir a pagar</Link>
        </>
      )}
      {status === "PAID" && (
        <>
          <h2>Pago confirmado</h2>
          <p>Recibimos tu pago. Gracias por tu compra.</p>
        </>
      )}
      {status === "EXPIRED" && (
        <>
          <h2>La sesión de pago venció</h2>
          <p>Este pedido ya no se puede pagar.</p>
          <Link href="/">Volver al catálogo</Link>
        </>
      )}
      {status === "CANCELED" && (
        <>
          <h2>La sesión de pago se canceló</h2>
          <p>Este pedido ya no se puede pagar.</p>
          <Link href="/">Volver al catálogo</Link>
        </>
      )}
    </section>
  );
}

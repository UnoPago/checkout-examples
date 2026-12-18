"use client";

import Link from "next/link";
import { useState } from "react";
import { CheckoutEmbed } from "@/components/checkout-embed";

// Los dos modos pagan la misma sesión: el pedido tiene una sola, con url e iframeUrl, así que
// cambiar de modo nunca crea otra.
export function PaymentModePicker({
  orderId,
  url,
  iframeUrl,
}: {
  orderId: string;
  url: string;
  iframeUrl: string;
}) {
  const [embedded, setEmbedded] = useState(false);
  const [sessionClosed, setSessionClosed] = useState(false);

  if (sessionClosed) {
    return (
      <section className="panel">
        <h2>Este pedido ya no se puede pagar</h2>
        <p>La sesión de pago venció o se canceló.</p>
        <Link href="/">Volver al catálogo</Link>
      </section>
    );
  }

  return (
    <section className="panel">
      <h2>¿Cómo quieres pagar?</h2>
      <div className="payment-modes">
        <a className="button" href={url}>
          Pagar en la página de UnoPago
        </a>
        <button
          type="button"
          className="button button-secondary"
          disabled={embedded}
          onClick={() => setEmbedded(true)}
        >
          Pagar aquí
        </button>
      </div>
      {embedded && (
        <CheckoutEmbed
          orderId={orderId}
          iframeUrl={iframeUrl}
          onClosed={() => setSessionClosed(true)}
        />
      )}
    </section>
  );
}

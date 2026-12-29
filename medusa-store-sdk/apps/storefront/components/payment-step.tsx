"use client";

import type { HttpTypes } from "@medusajs/types";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useCart } from "@/components/cart-provider";
import { OrderLines } from "@/components/order-lines";
import { errorMessage, medusa, UNOPAGO_PROVIDER_ID } from "@/lib/medusa";

// @unopago/checkout-sdk/embed corre en el navegador. Con ssr: false, Next.js deja el módulo
// de CheckoutEmbed, y con él esa importación, fuera del render del servidor.
const CheckoutEmbed = dynamic(
  () => import("@/components/checkout-embed").then((module) => module.CheckoutEmbed),
  {
    ssr: false,
    loading: () => (
      <div className="checkout-embed">
        <p>Cargando el pago…</p>
      </div>
    ),
  },
);

// Lo que el proveedor guardó de la sesión de UnoPago en el data de la sesión de pago de
// Medusa. El storefront puede leer ese data; por eso no lleva ningún secreto.
type CheckoutSession = { url: string; iframeUrl: string };

// La sesión de checkout de este carrito que todavía se puede pagar, si tiene una.
function payableSession(cart: HttpTypes.StoreCart): CheckoutSession | null {
  const paymentSession = cart.payment_collection?.payment_sessions?.find(
    (session) => session.provider_id === UNOPAGO_PROVIDER_ID && session.status === "pending",
  );
  const data = paymentSession?.data;
  if (
    typeof data?.url !== "string" ||
    typeof data.iframeUrl !== "string" ||
    typeof data.expiresAt !== "string"
  ) {
    return null;
  }
  // Después de expiresAt la sesión está vencida y nadie puede pagarla.
  if (Date.parse(data.expiresAt) <= Date.now()) return null;
  return { url: data.url, iframeUrl: data.iframeUrl };
}

type State =
  | { step: "loading" }
  | { step: "empty" }
  | { step: "failed"; message: string }
  | { step: "ready"; cart: HttpTypes.StoreCart; session: CheckoutSession };

const PAYMENT_FAILED = "No pudimos preparar tu pago. Intenta de nuevo.";

export function PaymentStep() {
  const { loaded, refresh } = useCart();
  const [state, setState] = useState<State>({ step: "loading" });
  const [embedded, setEmbedded] = useState(false);
  const [sessionClosed, setSessionClosed] = useState(false);
  const started = useRef(false);

  // Deja el carrito con una sesión de checkout por pagar. Con `fresh`, pide una nueva aunque
  // la que tiene parezca vigente.
  async function preparePayment(fresh: boolean) {
    setState({ step: "loading" });
    setEmbedded(false);
    setSessionClosed(false);
    try {
      const cart = await refresh();
      if (!cart?.items?.length) {
        setState({ step: "empty" });
        return;
      }
      // Volver a esta pantalla no crea otra sesión: los dos modos de pago y cada visita usan
      // la misma, con su url y su iframeUrl.
      const current = fresh ? null : payableSession(cart);
      if (current) {
        setState({ step: "ready", cart, session: current });
        return;
      }
      // Medusa crea su sesión de pago y le pide al proveedor la sesión de checkout de UnoPago.
      // Si el carrito tenía otra sesión de pago, Medusa la borra primero, y el proveedor
      // cancela su sesión de UnoPago.
      await medusa().store.payment.initiatePaymentSession(cart, {
        provider_id: UNOPAGO_PROVIDER_ID,
      });
      const updated = await refresh();
      const created = updated ? payableSession(updated) : null;
      if (!updated || !created) throw new Error("El carrito quedó sin una sesión de checkout.");
      setState({ step: "ready", cart: updated, session: created });
    } catch (cause) {
      setState({ step: "failed", message: errorMessage(cause, PAYMENT_FAILED) });
    }
  }

  // Una sola vez por visita, aunque React monte el componente dos veces en desarrollo.
  useEffect(() => {
    if (!loaded || started.current) return;
    started.current = true;
    preparePayment(false);
  });

  if (state.step === "loading") {
    return (
      <section className="panel">
        <p>Preparando tu pago…</p>
      </section>
    );
  }

  if (state.step === "empty") {
    return (
      <section className="panel">
        <h2>Tu carrito está vacío</h2>
        <p>Agrega productos desde el catálogo.</p>
        <Link href="/">Ver el catálogo</Link>
      </section>
    );
  }

  if (state.step === "failed") {
    return (
      <>
        <p className="form-error" role="alert">
          {state.message}
        </p>
        <div className="payment-modes">
          <button type="button" className="button" onClick={() => preparePayment(false)}>
            Intentar de nuevo
          </button>
          {/* Medusa no cambia la sesión de pago de un carrito con un pago en curso o ya hecho. */}
          <Link className="button button-secondary" href="/pedidos/confirmar">
            ¿Ya pagaste? Confirma tu pedido
          </Link>
        </div>
      </>
    );
  }

  const { cart, session } = state;

  return (
    <>
      <OrderLines items={cart.items ?? []} total={cart.total} currencyCode={cart.currency_code} />
      {sessionClosed ? (
        <section className="panel">
          <h2>Esta sesión de pago ya no se puede pagar</h2>
          <p>Venció o se canceló. Tu carrito sigue igual.</p>
          <button type="button" className="button" onClick={() => preparePayment(true)}>
            Pedir un pago nuevo
          </button>
        </section>
      ) : (
        <section className="panel">
          <h2>¿Cómo quieres pagar?</h2>
          <div className="payment-modes">
            <a className="button" href={session.url}>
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
            <CheckoutEmbed iframeUrl={session.iframeUrl} onClosed={() => setSessionClosed(true)} />
          )}
        </section>
      )}
    </>
  );
}

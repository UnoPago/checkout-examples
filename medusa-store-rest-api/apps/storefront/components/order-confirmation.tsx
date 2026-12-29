"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useEffectEvent, useState } from "react";
import { readCartId, useCart } from "@/components/cart-provider";
import { medusa } from "@/lib/medusa";

const POLL_INTERVAL_MS = 3_000;
const POLL_DURATION_MS = 5 * 60_000;

// confirming: Medusa todavía no ve el pago. stopped: pasaron cinco minutos. closed: el
// carrito no tiene una sesión de pago que se pueda pagar. empty: no hay un carrito.
type State = "confirming" | "stopped" | "closed" | "empty";

export function OrderConfirmation() {
  const router = useRouter();
  const { forget } = useCart();
  const [state, setState] = useState<State>("confirming");

  const onOrderPlaced = useEffectEvent((orderId: string) => {
    // El carrito ya es un pedido: el navegador lo olvida.
    forget();
    router.replace(`/pedidos/${orderId}`);
  });

  useEffect(() => {
    const cartId = readCartId();
    if (!cartId) {
      setState("empty");
      return;
    }
    let active = true;
    let timer: ReturnType<typeof setTimeout>;
    const deadline = Date.now() + POLL_DURATION_MS;

    // Completar el carrito le pregunta a Medusa si el pago ya se hizo: el proveedor lee la
    // sesión de UnoPago y, solo si está PAID, Medusa registra el pago y crea el pedido. Si el
    // webhook llegó antes, el pedido ya existe y Medusa lo devuelve.
    async function completeCart(cartId: string) {
      try {
        const result = await medusa().store.cart.complete(cartId);
        if (!active) return;
        if (result.type === "order") {
          onOrderPlaced(result.order.id);
          return;
        }
      } catch {
        // Mientras el pago no se confirma, Medusa responde con un error. Un fallo de red
        // también se reintenta en la siguiente vuelta.
      }
      try {
        const { cart } = await medusa().store.cart.retrieve(cartId);
        if (!active) return;
        // Al preguntar, Medusa actualizó su sesión de pago con el estado de la de UnoPago:
        // "pending" mientras se puede pagar o el banco confirma el cobro, "canceled" si
        // venció o se canceló.
        const statuses = cart.payment_collection?.payment_sessions?.map((s) => s.status) ?? [];
        if (!statuses.some((status) => ["pending", "authorized", "captured"].includes(status))) {
          setState("closed");
          return;
        }
      } catch {
        // Se reintenta en la siguiente vuelta.
      }
      if (!active) return;
      if (Date.now() > deadline) {
        setState("stopped");
        return;
      }
      timer = setTimeout(() => completeCart(cartId), POLL_INTERVAL_MS);
    }

    // El primer intento espera un instante: así, cuando React monta el componente dos veces
    // en desarrollo, solo corre uno.
    timer = setTimeout(() => completeCart(cartId), 0);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, []);

  return (
    <section className="panel" role="status">
      {(state === "confirming" || state === "stopped") && (
        <>
          <h2>Estamos confirmando tu pago</h2>
          {state === "stopped" ? (
            <p>Si ya pagaste, recarga la página en unos minutos.</p>
          ) : (
            <p>Esta pantalla se actualiza sola cuando se confirme.</p>
          )}
          <Link href="/pagar">¿Todavía no pagaste? Ir a pagar</Link>
        </>
      )}
      {state === "closed" && (
        <>
          <h2>Este carrito no tiene un pago por confirmar</h2>
          <p>Su sesión de pago venció o se canceló, o todavía no empezaste a pagar.</p>
          <Link href="/pagar">Ir a pagar</Link>
        </>
      )}
      {state === "empty" && (
        <>
          <h2>No hay un pago por confirmar</h2>
          <p>Agrega productos desde el catálogo.</p>
          <Link href="/">Ver el catálogo</Link>
        </>
      )}
    </section>
  );
}

"use client";

import { mountCheckoutEmbed } from "@unopago/checkout-sdk/embed";
import { useRouter } from "next/navigation";
import { useEffect, useEffectEvent, useRef, useState } from "react";

export function CheckoutEmbed({ iframeUrl, onClosed }: { iframeUrl: string; onClosed: () => void }) {
  const router = useRouter();
  const containerRef = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false);

  // success es solo una señal para la interfaz: el pago lo confirma Medusa, al completar el
  // carrito en /pedidos/confirmar o al recibir el webhook.
  const onSuccess = useEffectEvent(() => router.push("/pedidos/confirmar"));
  // useEffectEvent lee el onClosed actual sin volver a montar el iframe.
  const onSessionClosed = useEffectEvent(onClosed);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    // mountCheckoutEmbed crea el iframe dentro del contenedor, agrega el listener de sus
    // mensajes antes de cargar la URL, solo confía en los que vienen de ese iframe y le
    // ajusta la altura. Lo documenta
    // documentacion.unopago.com/desarrolladores/checkout/sdk/insertar.
    const embed = mountCheckoutEmbed(container, {
      // La iframeUrl va firmada: se pasa tal como la devolvió la sesión.
      iframeUrl,
      onReady: () => setReady(true),
      // El checkout embebido nunca navega: lo hace la tienda cuando el pago se confirma.
      onSuccess: () => onSuccess(),
      // La sesión venció o se canceló y ya no se puede pagar. Pueden llegar tarde: el checkout
      // se entera cuando vuelve a leer la sesión.
      onExpired: () => onSessionClosed(),
      onCanceled: () => onSessionClosed(),
    });

    // unmount quita el listener y el iframe.
    return () => embed.unmount();
  }, [iframeUrl]);

  // El SDK pone el iframe en un div vacío que React nunca llena: así ninguno de los dos toca
  // los nodos del otro.
  return (
    <div className="checkout-embed">
      {!ready && <p>Cargando el pago…</p>}
      <div ref={containerRef} />
    </div>
  );
}

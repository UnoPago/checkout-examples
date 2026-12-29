"use client";

import { useRouter } from "next/navigation";
import { useEffect, useEffectEvent, useRef, useState } from "react";

// El origen del checkout de UnoPago: de ahí vienen los mensajes del iframe.
const CHECKOUT_ORIGIN = "https://checkout.unopago.com";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

// El iframe y sus mensajes, a mano, como los documenta
// documentacion.unopago.com/desarrolladores/checkout/checkout-embebido.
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

    // Los mismos atributos del ejemplo de esa página: no dice cuáles son obligatorios.
    const iframe = document.createElement("iframe");
    iframe.id = "unopago-checkout";
    iframe.title = "Pago";
    iframe.style.width = "100%";
    iframe.style.border = "0";

    function onMessage(event: MessageEvent) {
      // Solo se confía en un mensaje que viene del origen del checkout, de este iframe y con
      // la marca de UnoPago.
      if (event.origin !== CHECKOUT_ORIGIN) return;
      if (event.source !== iframe.contentWindow) return;
      const message: unknown = event.data;
      if (!isRecord(message) || message.source !== "unopago-checkout") return;

      switch (message.type) {
        case "ready":
          setReady(true);
          break;
        case "resize":
          // La altura del contenido, en píxeles.
          if (typeof message.height === "number") iframe.style.height = `${message.height}px`;
          break;
        case "success":
          // El checkout embebido nunca navega: lo hace la tienda.
          onSuccess();
          break;
        case "expired":
        case "canceled":
          // La sesión venció o se canceló y ya no se puede pagar. Pueden llegar tarde: el
          // checkout se entera cuando vuelve a leer la sesión.
          onSessionClosed();
          break;
        // Un type que la tienda no conoce se ignora: el iframe puede enviar mensajes nuevos.
      }
    }

    // El listener se agrega antes de darle al iframe su src, para no perder ningún mensaje.
    window.addEventListener("message", onMessage);
    // La iframeUrl va firmada: se pasa tal como la devolvió la sesión.
    iframe.src = iframeUrl;
    container.append(iframe);

    return () => {
      window.removeEventListener("message", onMessage);
      iframe.remove();
    };
  }, [iframeUrl]);

  // El iframe va en un div vacío que React nunca llena: así React no toca un nodo que no
  // creó.
  return (
    <div className="checkout-embed">
      {!ready && <p>Cargando el pago…</p>}
      <div ref={containerRef} />
    </div>
  );
}

"use client";

import { useRouter } from "next/navigation";
import { useEffect, useEffectEvent, useRef } from "react";
import { z } from "zod";

// Todos los mensajes del checkout traen source: "unopago-checkout". Solo se leen los campos
// que usa la tienda.
const checkoutMessageSchema = z.object({
  source: z.literal("unopago-checkout"),
  type: z.string(),
});
const resizeMessageSchema = z.object({ height: z.number().nonnegative() });

export function CheckoutEmbed({
  orderId,
  iframeUrl,
  onClosed,
}: {
  orderId: string;
  iframeUrl: string;
  onClosed: () => void;
}) {
  const router = useRouter();
  const iframeRef = useRef<HTMLIFrameElement>(null);

  // success es solo una señal para la interfaz: el pedido pasa a PAID en el webhook.
  const onSuccess = useEffectEvent(() => router.push(`/pedidos/${orderId}`));
  // useEffectEvent lee el onClosed actual sin volver a montar el iframe.
  const onSessionClosed = useEffectEvent(onClosed);

  useEffect(() => {
    const iframe = iframeRef.current;
    if (!iframe) return;
    // Los mensajes válidos vienen del origen de la propia iframeUrl.
    const checkoutOrigin = new URL(iframeUrl).origin;

    const onMessage = (event: MessageEvent) => {
      // Cualquier página puede mandarle mensajes a esta ventana: solo cuentan los del iframe.
      if (event.origin !== checkoutOrigin) return;
      if (event.source !== iframe.contentWindow) return;
      const message = checkoutMessageSchema.safeParse(event.data);
      if (!message.success) return;

      switch (message.data.type) {
        case "resize": {
          const resize = resizeMessageSchema.safeParse(event.data);
          if (resize.success) iframe.style.height = `${resize.data.height}px`;
          break;
        }
        case "success":
          onSuccess();
          break;
        case "expired":
        case "canceled":
          onSessionClosed();
          break;
        // ready, y cualquier type que no conozcas: nada. El iframe puede mandar mensajes nuevos.
      }
    };

    // El listener va antes del src, para no perder ningún mensaje del iframe.
    window.addEventListener("message", onMessage);
    iframe.src = iframeUrl;
    return () => window.removeEventListener("message", onMessage);
  }, [iframeUrl]);

  // El botón de copiar del comprobante usa el portapapeles, y un iframe de otro origen solo
  // lo puede usar si esta página le da el permiso con allow.
  return (
    <iframe
      ref={iframeRef}
      title="Pago"
      className="checkout-frame"
      allow="clipboard-write"
      referrerPolicy="no-referrer"
    />
  );
}

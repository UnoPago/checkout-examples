// Solo para el servidor: usa la llave de API. Crea la sesión de checkout con el cliente de
// @unopago/checkout-sdk, el punto de entrada del SDK para Node.

import { CheckoutClient } from "@unopago/checkout-sdk";
import { CURRENCY } from "@/lib/catalog";
import { requireEnv } from "@/lib/env";

// Una sola sesión por pedido. Con iframeAllowedOrigins la sesión trae url e iframeUrl, así que
// los dos modos de pago usan la misma: cambiar de modo nunca crea otra.
export async function createCheckoutSession(order: {
  id: string;
  items: { name: string; unitPrice: number; quantity: number }[];
}) {
  // El cliente se crea cuando una petición lo necesita, nunca al importar el módulo: así
  // `next build` pasa sin .env.local.
  const checkout = new CheckoutClient({ apiKey: requireEnv("UNOPAGO_API_KEY") });
  const origin = new URL(requireEnv("APP_URL")).origin;

  return checkout.checkoutSessions.create({
    // El id del pedido. Si la petición se repite con el mismo externalId, UnoPago devuelve la
    // sesión que ya existe en vez de crear otra.
    externalId: order.id,
    currency: CURRENCY,
    // Cada amount es un precio unitario neto: el total lo calcula UnoPago.
    items: order.items.map((item) => ({
      description: item.name,
      quantity: item.quantity,
      amount: item.unitPrice,
    })),
    // Adónde va el comprador después de pagar en la página de UnoPago, y la salida de esa
    // página mientras no ha pagado. El checkout embebido no las usa.
    successUrl: `${origin}/pedidos/${order.id}`,
    cancelUrl: `${origin}/pedidos/${order.id}/pagar`,
    // El único origen que puede insertar el checkout en un iframe: el de esta tienda.
    iframeAllowedOrigins: [origin],
  });
}

// La sesión que devuelve el SDK, con sus tipos.
export type CheckoutSession = Awaited<ReturnType<typeof createCheckoutSession>>;

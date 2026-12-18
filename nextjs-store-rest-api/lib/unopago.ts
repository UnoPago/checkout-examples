// Solo para el servidor: usa la llave de API. Llama a la API REST de UnoPago con fetch, sin
// el SDK.

import { z } from "zod";
import { requireEnv } from "@/lib/env";

const CHECKOUT_SESSIONS_URL = "https://api.unopago.com/v1/checkout-sessions";

// Solo los campos que lee la tienda: si la API agrega campos, el ejemplo sigue funcionando.
const checkoutSessionSchema = z.object({
  id: z.string(),
  status: z.string(),
  url: z.string(),
  iframeUrl: z.string().nullable(),
  expiresAt: z.string(),
});

const apiErrorSchema = z.object({ message: z.string() });

export type CheckoutSession = z.infer<typeof checkoutSessionSchema>;

// Una respuesta de la API que no es 2xx. `message` es el `message` de la API.
export class UnoPagoApiError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = "UnoPagoApiError";
    this.status = status;
  }
}

export async function createCheckoutSession(input: {
  externalId: string;
  currency: string;
  items: { description: string; quantity: number; amount: number }[];
  successUrl: string;
  cancelUrl: string;
  iframeAllowedOrigins: string[];
}): Promise<CheckoutSession> {
  const apiKey = requireEnv("UNOPAGO_API_KEY");
  const response = await fetch(CHECKOUT_SESSIONS_URL, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(input),
  });
  const body: unknown = await response.json().catch(() => null);

  if (!response.ok) {
    const error = apiErrorSchema.safeParse(body);
    const message = error.success ? error.data.message : "la respuesta no trae message";
    throw new UnoPagoApiError(response.status, message);
  }
  return checkoutSessionSchema.parse(body);
}

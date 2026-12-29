// Las tres llamadas a la API de UnoPago que hace el proveedor, con fetch y sin dependencias.
// Los endpoints, los campos y los estados son los de
// documentacion.unopago.com/desarrolladores/checkout/sesiones.

const API_URL = "https://api.unopago.com";

const STATUSES = ["OPEN", "PROCESSING", "PAID", "FAILED", "EXPIRED", "CANCELED"] as const;

// Solo los campos de la sesión que lee el proveedor.
export type CheckoutSession = {
  id: string;
  status: (typeof STATUSES)[number];
  // El total de los ítems, antes de descuentos e impuestos.
  subtotal: number;
  // La página de pago hospedada.
  url: string;
  // La versión para insertar en un iframe, o null si la sesión no tiene iframeAllowedOrigins.
  iframeUrl: string | null;
  expiresAt: string;
  // Los pagos aplicados a la sesión. Vacío hasta el primer pago.
  payments: unknown[];
};

export type CreateCheckoutSessionInput = {
  externalId: string;
  currency: "VES" | "USD" | "EUR";
  items: { description: string; quantity: number; amount: number }[];
  successUrl: string;
  cancelUrl: string;
  iframeAllowedOrigins: string[];
};

// Todos los errores de la API tienen el mismo cuerpo, con `code` y `message`. Lo documenta
// documentacion.unopago.com/desarrolladores/conceptos/errores.
export class UnoPagoApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string | null,
    message: string,
  ) {
    super(message);
    this.name = "UnoPagoApiError";
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isCheckoutSession(value: unknown): value is CheckoutSession {
  return (
    isRecord(value) &&
    typeof value.id === "string" &&
    (STATUSES as readonly unknown[]).includes(value.status) &&
    typeof value.subtotal === "number" &&
    typeof value.url === "string" &&
    (typeof value.iframeUrl === "string" || value.iframeUrl === null) &&
    typeof value.expiresAt === "string" &&
    Array.isArray(value.payments)
  );
}

async function request(
  apiKey: string,
  method: "GET" | "POST",
  path: string,
  body?: unknown,
): Promise<CheckoutSession> {
  const response = await fetch(`${API_URL}${path}`, {
    method,
    headers: {
      // La llave de API va en cada petición, y solo desde el servidor.
      Authorization: `Bearer ${apiKey}`,
      ...(body === undefined ? {} : { "Content-Type": "application/json" }),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });

  // Casi todas las respuestas son JSON. El 429 de demasiadas peticiones desde una misma
  // dirección IP trae texto, y el 413 de un cuerpo demasiado grande, otro cuerpo.
  const text = await response.text();
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    data = null;
  }

  if (!response.ok) {
    const error = isRecord(data) ? data : {};
    throw new UnoPagoApiError(
      response.status,
      typeof error.code === "string" ? error.code : null,
      typeof error.message === "string" ? error.message : text,
    );
  }
  if (!isCheckoutSession(data)) {
    throw new Error("La respuesta de UnoPago no tiene la forma de una sesión de checkout.");
  }
  return data;
}

// POST /v1/checkout-sessions. Repetirla con el mismo externalId devuelve la sesión que ya
// existe; si la venta es otra, la API responde 409.
export function createCheckoutSession(apiKey: string, input: CreateCheckoutSessionInput) {
  return request(apiKey, "POST", "/v1/checkout-sessions", input);
}

// GET /v1/checkout-sessions/{id}. Un id que no es de una sesión de tu cuenta responde 404.
export function getCheckoutSession(apiKey: string, id: string) {
  return request(apiKey, "GET", `/v1/checkout-sessions/${encodeURIComponent(id)}`);
}

// POST /v1/checkout-sessions/{id}/cancel. Solo se cancela una sesión OPEN: cualquier otro
// estado, salvo CANCELED, responde 409.
export function cancelCheckoutSession(apiKey: string, id: string) {
  return request(apiKey, "POST", `/v1/checkout-sessions/${encodeURIComponent(id)}/cancel`);
}

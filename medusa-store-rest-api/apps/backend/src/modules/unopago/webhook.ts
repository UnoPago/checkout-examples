// Verifica la firma de una entrega de UnoPago y lee su evento, sin dependencias. Sigue
// documentacion.unopago.com/desarrolladores/webhooks/verificar-la-firma.

import crypto from "node:crypto";

// Una entrega cuya hora está a más de 5 minutos de la actual se rechaza, para que nadie
// pueda repetir una petición capturada.
const TOLERANCE_SECONDS = 300;

// El header es `Webhook-Signature: t=<segundos Unix>,v1=<firma en hexadecimal>`.
export function isValidSignature(header: string, rawBody: string | Buffer, secret: string): boolean {
  const parts: Record<string, string | undefined> = Object.fromEntries(
    header.split(",").map((part) => part.split("=")),
  );
  const { t, v1 } = parts;
  if (!t || !v1) return false;
  if (Math.abs(Date.now() / 1000 - Number(t)) > TOLERANCE_SECONDS) return false;

  // v1 es el HMAC-SHA256 de `<t>.<cuerpo crudo>`, con el secreto del endpoint como llave. Se
  // calcula sobre los bytes que llegaron: volver a convertir el JSON en texto no siempre da
  // los mismos.
  const expected = crypto
    .createHmac("sha256", secret)
    .update(`${t}.`)
    .update(rawBody)
    .digest("hex");
  // Las firmas se comparan con una función de tiempo constante, no con ===.
  return (
    v1.length === expected.length && crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(v1))
  );
}

// Solo los campos de una entrega que lee el proveedor. Los eventos checkout_session_* traen
// la sesión completa en data.checkoutSession.
export type CheckoutSessionEvent = {
  eventType: string;
  checkoutSession: {
    // El externalId con el que se creó la sesión, o null si no tenía.
    externalId: string | null;
    subtotal: number;
  };
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

// Lee el evento de un cuerpo ya verificado. Devuelve null si no es un evento de una sesión de
// checkout: el endpoint puede recibir otros, y UnoPago puede agregar eventos nuevos.
export function parseCheckoutSessionEvent(rawBody: string | Buffer): CheckoutSessionEvent | null {
  let body: unknown;
  try {
    body = JSON.parse(rawBody.toString());
  } catch {
    return null;
  }
  if (!isRecord(body) || typeof body.eventType !== "string" || !isRecord(body.data)) return null;
  const session = body.data.checkoutSession;
  if (
    !isRecord(session) ||
    !(typeof session.externalId === "string" || session.externalId === null) ||
    typeof session.subtotal !== "number"
  ) {
    return null;
  }
  return {
    eventType: body.eventType,
    checkoutSession: { externalId: session.externalId, subtotal: session.subtotal },
  };
}

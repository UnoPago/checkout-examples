// Solo para el servidor: usa el secreto del endpoint. Es la verificación que muestra
// documentacion.unopago.com/desarrolladores/webhooks/verificar-la-firma.

import { createHmac, timingSafeEqual } from "node:crypto";

// Una entrega cuyo `t` está a más de 5 minutos de la hora actual se rechaza: así nadie puede
// repetir una petición capturada.
const TOLERANCE_SECONDS = 300;

// `header` es el Webhook-Signature, `t=<segundos Unix>,v1=<firma>`, y `rawBody` el cuerpo tal
// como llegó. La firma es el HMAC-SHA256 en hexadecimal de `<t>.<rawBody>`.
export function isValidWebhookSignature(
  header: string,
  rawBody: string,
  secret: string,
): boolean {
  const fields = new Map<string, string>();
  for (const part of header.split(",")) {
    const separator = part.indexOf("=");
    if (separator > 0) fields.set(part.slice(0, separator), part.slice(separator + 1));
  }
  const t = fields.get("t");
  const v1 = fields.get("v1");
  if (!t || !v1 || !/^\d+$/.test(t)) return false;
  if (Math.abs(Date.now() / 1000 - Number(t)) > TOLERANCE_SECONDS) return false;

  const expected = createHmac("sha256", secret).update(`${t}.${rawBody}`).digest("hex");
  const expectedBytes = Buffer.from(expected);
  const receivedBytes = Buffer.from(v1);
  // timingSafeEqual compara sin revelar dónde difieren, pero lanza un error si los largos no
  // coinciden: por eso se comparan antes.
  return (
    receivedBytes.length === expectedBytes.length &&
    timingSafeEqual(expectedBytes, receivedBytes)
  );
}

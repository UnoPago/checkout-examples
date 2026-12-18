import { z } from "zod";
import { requireEnv } from "@/lib/env";
import { applyCheckoutEvent, type ApplyResult } from "@/lib/orders";
import { isValidWebhookSignature } from "@/lib/webhook-signature";

// El sobre que traen todas las entregas. Solo los campos que lee la tienda.
const envelopeSchema = z.object({ id: z.string(), eventType: z.string(), data: z.unknown() });

// Los únicos eventos que cambian un pedido. checkout_session_partially_paid y cualquier otro
// tipo se responden igual con 200: UnoPago puede agregar eventos nuevos.
const checkoutEventTypeSchema = z.enum([
  "checkout_session_paid",
  "checkout_session_expired",
  "checkout_session_canceled",
]);

// externalId es null en una sesión creada sin él, por ejemplo por otra integración de tu cuenta.
const checkoutEventDataSchema = z.object({
  checkoutSession: z.object({ externalId: z.string().nullable() }),
});

// UnoPago reintenta una entrega que recibe un 5xx y toma cualquier otro código que no sea 2xx
// como definitivo. Por eso solo un fallo al guardar responde 500, y una entrega que no cambia
// nada responde 200.
export async function POST(request: Request) {
  // La firma se calcula sobre el cuerpo crudo, antes de JSON.parse: volver a convertir el
  // JSON en texto no siempre da los mismos caracteres.
  const rawBody = await request.text();

  let secret: string;
  try {
    secret = requireEnv("UNOPAGO_WEBHOOK_SECRET");
  } catch (error) {
    console.error("No se pudo verificar el webhook:", error);
    return new Response(null, { status: 500 });
  }

  const signature = request.headers.get("Webhook-Signature") ?? "";
  if (!isValidWebhookSignature(signature, rawBody, secret)) {
    console.warn(
      "Webhook rechazado: la firma no coincide con UNOPAGO_WEBHOOK_SECRET o su hora está a más de 5 minutos de la actual.",
    );
    return new Response(null, { status: 400 });
  }

  let envelope: z.infer<typeof envelopeSchema>;
  try {
    envelope = envelopeSchema.parse(JSON.parse(rawBody));
  } catch {
    console.warn("Webhook rechazado: el cuerpo no es una entrega de UnoPago.");
    return new Response(null, { status: 400 });
  }
  const { id: eventId, eventType } = envelope;

  // El pedido cambia según el tipo de evento, nunca según los campos de la sesión: una entrega
  // tardía puede traer la sesión ya en otro estado.
  const checkoutEventType = checkoutEventTypeSchema.safeParse(eventType);
  if (!checkoutEventType.success) {
    console.log(`Webhook ${eventId} (${eventType}): ignored`);
    return new Response(null, { status: 200 });
  }

  const checkoutEventData = checkoutEventDataSchema.safeParse(envelope.data);
  if (!checkoutEventData.success) {
    console.warn(`Webhook ${eventId} (${eventType}) rechazado: no trae data.checkoutSession.`);
    return new Response(null, { status: 400 });
  }

  const orderId = checkoutEventData.data.checkoutSession.externalId;
  if (orderId === null) {
    console.log(`Webhook ${eventId} (${eventType}), sesión sin externalId: unknown_order`);
    return new Response(null, { status: 200 });
  }

  let result: ApplyResult;
  try {
    result = await applyCheckoutEvent({ eventId, orderId, eventType: checkoutEventType.data });
  } catch (error) {
    console.error(
      `No se pudo guardar el webhook ${eventId} (${eventType}), pedido ${orderId}:`,
      error,
    );
    return new Response(null, { status: 500 });
  }
  console.log(`Webhook ${eventId} (${eventType}), pedido ${orderId}: ${result}`);
  return new Response(null, { status: 200 });
}

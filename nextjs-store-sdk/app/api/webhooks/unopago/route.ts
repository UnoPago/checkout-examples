import { verifyCheckoutWebhookSignature } from "@unopago/checkout-sdk/webhooks";
import { requireEnv } from "@/lib/env";
import { applyCheckoutEvent, type ApplyResult } from "@/lib/orders";

// UnoPago reintenta una entrega que no recibe respuesta o que recibe 408, 429 o un 5xx, y toma
// cualquier otro código que no sea 2xx como definitivo. Por eso solo un fallo al guardar
// responde 500, y una entrega que no cambia nada responde 200.
export async function POST(request: Request) {
  // El SDK calcula la firma sobre el cuerpo crudo, así que se lee como texto y nunca con
  // request.json(): volver a convertir el JSON en texto no siempre da los mismos caracteres.
  const rawBody = await request.text();

  let secret: string;
  try {
    secret = requireEnv("UNOPAGO_WEBHOOK_SECRET");
  } catch (error) {
    console.error("No se pudo verificar el webhook:", error);
    return new Response(null, { status: 500 });
  }

  // Verifica la firma, rechaza una entrega cuya hora está a más de 300 segundos de la actual
  // y devuelve el evento con tipos. Es la función de
  // documentacion.unopago.com/desarrolladores/checkout/sdk/webhooks.
  let event: ReturnType<typeof verifyCheckoutWebhookSignature>;
  try {
    event = verifyCheckoutWebhookSignature({
      payload: rawBody,
      header: request.headers.get("Webhook-Signature") ?? "",
      secret,
    });
  } catch (error) {
    // Lanza InvalidWebhookSignatureError con una firma incorrecta, un header mal formado o una
    // hora vencida o del futuro; SyntaxError si el cuerpo no es JSON; y ZodError si no tiene
    // la forma de una entrega. Las tres se rechazan igual.
    const errorName = error instanceof Error ? error.name : "error";
    console.warn(
      `Webhook rechazado (${errorName}): la firma no coincide con UNOPAGO_WEBHOOK_SECRET, su hora está a más de 5 minutos de la actual o el cuerpo no es una entrega de UnoPago.`,
    );
    return new Response(null, { status: 400 });
  }

  // Un tipo de evento que esta versión del SDK no conoce: se confirma y se ignora, porque
  // UnoPago puede agregar eventos nuevos.
  if (!event.known) {
    console.log("Webhook de un tipo que esta versión del SDK no conoce: ignored");
    return new Response(null, { status: 200 });
  }

  // El pedido cambia según el tipo de evento, nunca según los campos de la sesión: una entrega
  // tardía puede traer la sesión ya en otro estado.
  switch (event.eventType) {
    case "checkout_session_paid":
    case "checkout_session_expired":
    case "checkout_session_canceled":
      break;
    default:
      // checkout_session_partially_paid y los settlement_* no cambian un pedido.
      console.log(`Webhook ${event.id} (${event.eventType}): ignored`);
      return new Response(null, { status: 200 });
  }

  // externalId es el id del pedido: la tienda lo envió al crear la sesión. Una sesión sin él
  // no es de esta tienda.
  const orderId = event.data.checkoutSession.externalId;
  if (orderId === null) {
    console.log(`Webhook ${event.id} (${event.eventType}), sesión sin externalId: unknown_order`);
    return new Response(null, { status: 200 });
  }

  let result: ApplyResult;
  try {
    result = await applyCheckoutEvent({
      eventId: event.id,
      orderId,
      eventType: event.eventType,
    });
  } catch (error) {
    console.error(
      `No se pudo guardar el webhook ${event.id} (${event.eventType}), pedido ${orderId}:`,
      error,
    );
    return new Response(null, { status: 500 });
  }
  console.log(`Webhook ${event.id} (${event.eventType}), pedido ${orderId}: ${result}`);
  return new Response(null, { status: 200 });
}

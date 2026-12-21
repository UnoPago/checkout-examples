import { CheckoutApiError } from "@unopago/checkout-sdk";
import { z } from "zod";
import { CURRENCY, findProduct, MAX_QUANTITY } from "@/lib/catalog";
import { saveOrder, type Order, type OrderItem } from "@/lib/orders";
import { createCheckoutSession, type CheckoutSession } from "@/lib/unopago";

// El navegador solo dice qué producto y cuántos. El nombre y el precio salen del catálogo:
// un precio que manda el navegador lo puede editar el comprador.
const orderRequestSchema = z.object({
  items: z
    .array(
      z.object({
        productId: z.string(),
        quantity: z.number().int().min(1).max(MAX_QUANTITY),
      }),
    )
    .min(1)
    .max(20),
});

const PAYMENT_UNAVAILABLE = "No pudimos iniciar el pago. Intenta de nuevo en unos minutos.";

export async function POST(request: Request) {
  const body: unknown = await request.json().catch(() => null);
  const parsed = orderRequestSchema.safeParse(body);
  if (!parsed.success) {
    return Response.json(
      { message: "El carrito no es válido. Revisa los productos y las cantidades." },
      { status: 400 },
    );
  }

  const items: OrderItem[] = [];
  for (const line of parsed.data.items) {
    const product = findProduct(line.productId);
    if (!product) {
      return Response.json(
        { message: "Uno de los productos del carrito ya no está en el catálogo." },
        { status: 400 },
      );
    }
    items.push({
      productId: product.id,
      name: product.name,
      unitPrice: product.price,
      quantity: line.quantity,
    });
  }

  const orderId = crypto.randomUUID();
  const total = items.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0);
  const subtotal = Math.round(total * 100) / 100;

  let session: CheckoutSession;
  try {
    session = await createCheckoutSession({ id: orderId, items });
  } catch (error) {
    // CheckoutApiError es una respuesta de la API que no es 2xx. Al crear una sesión, lo que
    // falla es la petición o la configuración de tu cuenta: el mensaje es para ti, no para el
    // comprador.
    if (error instanceof CheckoutApiError) {
      console.error(
        `UnoPago no creó la sesión del pedido ${orderId}: ${error.status} ${error.message}`,
      );
    } else {
      // Una variable de entorno que falta, un fallo de red o una respuesta que el SDK no
      // reconoce. El SDK no reintenta: eso lo decides tú.
      console.error(`No se pudo crear la sesión del pedido ${orderId}:`, error);
    }
    return Response.json({ message: PAYMENT_UNAVAILABLE }, { status: 502 });
  }

  // La sesión se pidió con un origen, así que un iframeUrl null significa que la API cambió.
  const { iframeUrl } = session;
  if (iframeUrl === null) {
    console.error(`UnoPago devolvió la sesión ${session.id} del pedido ${orderId} sin iframeUrl.`);
    return Response.json({ message: PAYMENT_UNAVAILABLE }, { status: 502 });
  }

  const order: Order = {
    id: orderId,
    status: "PENDING",
    items,
    currency: CURRENCY,
    subtotal,
    checkoutSession: {
      id: session.id,
      url: session.url,
      iframeUrl,
      expiresAt: session.expiresAt,
    },
    createdAt: new Date().toISOString(),
    paidAt: null,
  };
  try {
    await saveOrder(order);
  } catch (error) {
    // La sesión ya existe en UnoPago: sin el pedido guardado nadie llega a ella, y vence sola.
    console.error(`No se pudo guardar el pedido ${orderId}:`, error);
    return Response.json({ message: PAYMENT_UNAVAILABLE }, { status: 502 });
  }

  return Response.json({ orderId }, { status: 201 });
}

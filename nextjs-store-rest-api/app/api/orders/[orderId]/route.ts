import { getOrder } from "@/lib/orders";

export const dynamic = "force-dynamic";

// Sin inicio de sesión: el id del pedido es lo único que da acceso, así que la respuesta
// solo trae lo que la pantalla del pedido necesita para seguir su estado.
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ orderId: string }> },
) {
  const { orderId } = await params;
  const order = await getOrder(orderId);
  if (!order) {
    return Response.json({ message: "No encontramos ese pedido." }, { status: 404 });
  }
  return Response.json({ id: order.id, status: order.status, paidAt: order.paidAt });
}

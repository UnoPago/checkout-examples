import { notFound, redirect } from "next/navigation";
import { PaymentModePicker } from "@/components/payment-mode-picker";
import { CURRENCY } from "@/lib/catalog";
import { getOrder } from "@/lib/orders";

export const dynamic = "force-dynamic";

const priceFormat = new Intl.NumberFormat("es-VE", { style: "currency", currency: CURRENCY });

export default async function PayOrderPage({ params }: { params: Promise<{ orderId: string }> }) {
  const { orderId } = await params;
  const order = await getOrder(orderId);
  if (!order) notFound();
  // Un pedido pagado, vencido o cancelado ya no se paga: su pantalla dice en qué quedó.
  if (order.status !== "PENDING") redirect(`/pedidos/${order.id}`);

  return (
    <>
      <h1>Pagar tu pedido</h1>
      <section className="panel">
        <ul className="order-lines">
          {order.items.map((item, index) => (
            <li key={index} className="order-line">
              <span>
                {item.quantity} × {item.name}
              </span>
              <span>{priceFormat.format(item.unitPrice * item.quantity)}</span>
            </li>
          ))}
        </ul>
        <div className="order-total">
          <span>Subtotal</span>
          <span>{priceFormat.format(order.subtotal)}</span>
        </div>
      </section>
      <PaymentModePicker
        orderId={order.id}
        url={order.checkoutSession.url}
        iframeUrl={order.checkoutSession.iframeUrl}
      />
    </>
  );
}

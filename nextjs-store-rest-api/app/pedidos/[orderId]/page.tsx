import { notFound } from "next/navigation";
import { OrderStatus } from "@/components/order-status";
import { CURRENCY } from "@/lib/catalog";
import { getOrder } from "@/lib/orders";

export const dynamic = "force-dynamic";

const priceFormat = new Intl.NumberFormat("es-VE", { style: "currency", currency: CURRENCY });

// Es la successUrl de la sesión. Llegar aquí no cambia el pedido: solo el webhook lo marca
// pagado.
export default async function OrderPage({ params }: { params: Promise<{ orderId: string }> }) {
  const { orderId } = await params;
  const order = await getOrder(orderId);
  if (!order) notFound();

  return (
    <>
      <h1>Tu pedido</h1>
      <OrderStatus orderId={order.id} initialStatus={order.status} />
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
    </>
  );
}

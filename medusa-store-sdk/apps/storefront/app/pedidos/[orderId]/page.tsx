import { OrderDetails } from "@/components/order-details";

export default async function OrderPage({ params }: { params: Promise<{ orderId: string }> }) {
  const { orderId } = await params;

  return (
    <>
      <h1>Tu pedido</h1>
      <OrderDetails orderId={orderId} />
    </>
  );
}

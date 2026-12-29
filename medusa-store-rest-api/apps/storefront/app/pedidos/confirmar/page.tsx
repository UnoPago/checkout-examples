import { OrderConfirmation } from "@/components/order-confirmation";

// Es la successUrl de la sesión, y adonde la tienda navega cuando el checkout embebido avisa
// `success`. Llegar aquí no prueba el pago: lo confirma Medusa al completar el carrito.
export default function ConfirmOrderPage() {
  return (
    <>
      <h1>Tu pedido</h1>
      <OrderConfirmation />
    </>
  );
}

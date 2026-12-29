import { PaymentStep } from "@/components/payment-step";

// Es también la cancelUrl de la sesión: la salida de la página de UnoPago mientras el
// comprador no ha pagado.
export default function PayPage() {
  return (
    <>
      <h1>Pagar tu pedido</h1>
      <PaymentStep />
    </>
  );
}

import { formatPrice } from "@/lib/medusa";

// Las líneas de un carrito o de un pedido de Medusa: los dos traen estos campos.
type Line = {
  id: string;
  title: string;
  product_title?: string | null;
  quantity: number;
  unit_price: number;
  total?: number | null;
};

export function OrderLines({
  items,
  total,
  currencyCode,
}: {
  items: Line[];
  total: number;
  currencyCode: string;
}) {
  return (
    <section className="panel">
      <ul className="order-lines">
        {items.map((item) => (
          <li key={item.id} className="order-line">
            <span>
              {item.quantity} × {item.product_title ?? item.title}
            </span>
            <span>{formatPrice(item.total ?? item.unit_price * item.quantity, currencyCode)}</span>
          </li>
        ))}
      </ul>
      <div className="order-total">
        <span>Total</span>
        <span>{formatPrice(total, currencyCode)}</span>
      </div>
    </section>
  );
}

import { AddToCartButton } from "@/components/add-to-cart-button";
import { CURRENCY, products } from "@/lib/catalog";

const priceFormat = new Intl.NumberFormat("es-VE", { style: "currency", currency: CURRENCY });

export default function CatalogPage() {
  return (
    <>
      <h1>Catálogo</h1>
      <ul className="product-grid">
        {products.map((product) => (
          <li key={product.id} className="product-card">
            <span className="product-emoji" aria-hidden="true">
              {product.emoji}
            </span>
            <h2>{product.name}</h2>
            <p className="product-description">{product.description}</p>
            <p className="product-price">{priceFormat.format(product.price)}</p>
            <AddToCartButton productId={product.id} />
          </li>
        ))}
      </ul>
    </>
  );
}

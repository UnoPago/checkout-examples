"use client";

import Link from "next/link";
import { useCart } from "@/components/cart-provider";

export function SiteHeader() {
  const { lineCount } = useCart();

  return (
    <header className="site-header">
      <nav className="site-nav">
        <Link href="/">Tienda de ejemplo</Link>
        <Link href="/carrito">{lineCount > 0 ? `Carrito (${lineCount})` : "Carrito"}</Link>
      </nav>
    </header>
  );
}

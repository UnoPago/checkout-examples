import type { Metadata } from "next";
import type { ReactNode } from "react";
import { CartProvider } from "@/components/cart-provider";
import { SiteHeader } from "@/components/site-header";
import "./globals.css";

export const metadata: Metadata = {
  title: "Tienda de ejemplo · UnoPago Checkout",
  description: "Una tienda en Next.js que cobra con UnoPago Checkout a través del SDK de checkout.",
};

export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html lang="es">
      <body>
        <CartProvider>
          <SiteHeader />
          <main className="page">{children}</main>
        </CartProvider>
      </body>
    </html>
  );
}

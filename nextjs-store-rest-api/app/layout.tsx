import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = {
  title: "Tienda de ejemplo · UnoPago Checkout",
  description: "Una tienda en Next.js que cobra con UnoPago Checkout a través de la API REST.",
};

export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html lang="es">
      <body>
        <main className="page">{children}</main>
      </body>
    </html>
  );
}

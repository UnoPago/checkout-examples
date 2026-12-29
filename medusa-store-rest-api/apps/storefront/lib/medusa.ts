import Medusa from "@medusajs/js-sdk";

// El id del proveedor de UnoPago en Medusa: `pp_`, su identifier y su id en medusa-config.ts.
export const UNOPAGO_PROVIDER_ID = "pp_unopago_unopago";

function requirePublicEnv(name: string, value: string | undefined): string {
  if (!value) {
    throw new Error(
      `Falta la variable de entorno ${name}: copia .env.example como .env.local, complétala y reinicia el storefront.`,
    );
  }
  return value;
}

let client: Medusa | undefined;

// El storefront habla con Medusa desde el navegador, con el SDK de JavaScript de Medusa y la
// llave publicable. Nunca habla con UnoPago: de eso se encarga el backend.
export function medusa(): Medusa {
  // Next.js copia cada variable NEXT_PUBLIC_ en el código del navegador, y solo cuando se lee
  // con su nombre completo: por eso no hay un process.env[name].
  client ??= new Medusa({
    baseUrl: requirePublicEnv(
      "NEXT_PUBLIC_MEDUSA_BACKEND_URL",
      process.env.NEXT_PUBLIC_MEDUSA_BACKEND_URL,
    ),
    publishableKey: requirePublicEnv(
      "NEXT_PUBLIC_MEDUSA_PUBLISHABLE_KEY",
      process.env.NEXT_PUBLIC_MEDUSA_PUBLISHABLE_KEY,
    ),
  });
  return client;
}

// Medusa guarda los montos como decimales en la unidad principal de la moneda, y la moneda
// en minúsculas.
export function formatPrice(amount: number, currencyCode: string): string {
  return new Intl.NumberFormat("es-VE", { style: "currency", currency: currencyCode }).format(
    amount,
  );
}

// El mensaje de un error para mostrarlo en pantalla. Los que lanza este archivo ya nombran la
// variable que falta.
export function errorMessage(error: unknown, fallback: string): string {
  return error instanceof Error && error.message.startsWith("Falta la variable") ? error.message : fallback;
}

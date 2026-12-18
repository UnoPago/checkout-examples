type EnvName = "UNOPAGO_API_KEY" | "UNOPAGO_WEBHOOK_SECRET" | "APP_URL";

// Se llama cuando una petición necesita la variable, nunca al importar un módulo: así
// `next build` pasa sin .env.local, y crear un pedido no exige el secreto del webhook.
export function requireEnv(name: EnvName): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(
      `Falta la variable de entorno ${name}: copia .env.example como .env.local y complétala.`,
    );
  }
  return value;
}

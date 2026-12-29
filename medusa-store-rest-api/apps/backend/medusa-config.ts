import { defineConfig, loadEnv } from "@medusajs/framework/utils";

loadEnv(process.env.NODE_ENV || "development", process.cwd());

module.exports = defineConfig({
  projectConfig: {
    databaseUrl: process.env.DATABASE_URL,
    http: {
      storeCors: process.env.STORE_CORS!,
      adminCors: process.env.ADMIN_CORS!,
      authCors: process.env.AUTH_CORS!,
      jwtSecret: process.env.JWT_SECRET,
      cookieSecret: process.env.COOKIE_SECRET,
    },
  },
  modules: [
    {
      resolve: "@medusajs/medusa/payment",
      options: {
        providers: [
          {
            // El proveedor de pagos de UnoPago, en src/modules/unopago. Con este id, Medusa
            // lo registra como pp_unopago_unopago.
            resolve: "./src/modules/unopago",
            id: "unopago",
            // Solo el servidor lee estas variables. El proveedor las revisa cuando un pago
            // las necesita, no al arrancar.
            options: {
              apiKey: process.env.UNOPAGO_API_KEY,
              webhookSecret: process.env.UNOPAGO_WEBHOOK_SECRET,
              appUrl: process.env.APP_URL,
            },
          },
        ],
      },
    },
  ],
});

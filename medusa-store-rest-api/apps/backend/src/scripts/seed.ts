// Deja la tienda lista para vender: una región que cobra con UnoPago, el catálogo y la llave
// publicable que usa el storefront. Se corre una vez, con `pnpm seed`.

import type { ExecArgs } from "@medusajs/framework/types";
import { ContainerRegistrationKeys, Modules, ProductStatus } from "@medusajs/framework/utils";
import {
  createApiKeysWorkflow,
  createProductsWorkflow,
  createRegionsWorkflow,
  createSalesChannelsWorkflow,
  linkSalesChannelsToApiKeyWorkflow,
} from "@medusajs/medusa/core-flows";

const REGION_NAME = "Venezuela";
const SALES_CHANNEL_NAME = "Tienda de ejemplo";
const API_KEY_TITLE = "Storefront";

// Los precios están en dólares. UnoPago los cobra en bolívares, a la tasa BCV del día.
const CURRENCY = "usd";

// El id del proveedor: `pp_`, su identifier y su id en medusa-config.ts.
const UNOPAGO_PROVIDER_ID = "pp_unopago_unopago";

const products = [
  {
    handle: "cafe-molido",
    title: "Café molido 500 g",
    description: "Café de altura, tostado medio y molido para colar.",
    price: 8.5,
    emoji: "☕",
  },
  {
    handle: "chocolate-oscuro",
    title: "Chocolate oscuro 70 %",
    description: "Tableta de 100 g hecha con cacao venezolano.",
    price: 4,
    emoji: "🍫",
  },
  {
    handle: "miel-de-abejas",
    title: "Miel de abejas 250 g",
    description: "Miel pura de flores silvestres, en frasco de vidrio.",
    price: 6.25,
    emoji: "🍯",
  },
  {
    handle: "taza-de-ceramica",
    title: "Taza de cerámica",
    description: "Taza esmaltada de 350 ml, hecha a mano.",
    price: 12,
    emoji: "🍵",
  },
];

export default async function seed({ container }: ExecArgs) {
  const logger = container.resolve(ContainerRegistrationKeys.LOGGER);
  const regionService = container.resolve(Modules.REGION);
  const apiKeyService = container.resolve(Modules.API_KEY);

  // Correrlo dos veces no duplica nada: si la región ya existe, solo vuelve a mostrar la llave.
  const [existingRegion] = await regionService.listRegions({ name: REGION_NAME });
  if (existingRegion) {
    const [apiKey] = await apiKeyService.listApiKeys({ title: API_KEY_TITLE, type: "publishable" });
    logger.info("La tienda ya tenía sus datos.");
    if (apiKey) printPublishableKey(logger, apiKey.token);
    return;
  }

  const {
    result: [salesChannel],
  } = await createSalesChannelsWorkflow(container).run({
    input: { salesChannelsData: [{ name: SALES_CHANNEL_NAME }] },
  });

  // La región dice en qué moneda se vende y con qué proveedores se cobra. Sin UnoPago en
  // payment_providers, Medusa no deja crear una sesión de pago con él.
  await createRegionsWorkflow(container).run({
    input: {
      regions: [
        {
          name: REGION_NAME,
          currency_code: CURRENCY,
          countries: ["ve"],
          payment_providers: [UNOPAGO_PROVIDER_ID],
        },
      ],
    },
  });

  // Cada producto tiene una sola variante, sin inventario ni envío: así el carrito se
  // completa solo con el pago.
  await createProductsWorkflow(container).run({
    input: {
      products: products.map((product) => ({
        title: product.title,
        handle: product.handle,
        description: product.description,
        status: ProductStatus.PUBLISHED,
        metadata: { emoji: product.emoji },
        sales_channels: [{ id: salesChannel.id }],
        options: [{ title: "Presentación", values: ["Única"] }],
        variants: [
          {
            title: "Única",
            options: { Presentación: "Única" },
            manage_inventory: false,
            prices: [{ amount: product.price, currency_code: CURRENCY }],
          },
        ],
      })),
    },
  });

  // La llave publicable le dice a Medusa desde qué canal de venta llama el storefront. No es
  // un secreto: va en el navegador.
  const {
    result: [apiKey],
  } = await createApiKeysWorkflow(container).run({
    input: { api_keys: [{ title: API_KEY_TITLE, type: "publishable", created_by: "" }] },
  });
  await linkSalesChannelsToApiKeyWorkflow(container).run({
    input: { id: apiKey.id, add: [salesChannel.id] },
  });

  logger.info(`Listo: la región ${REGION_NAME} cobra con UnoPago y el catálogo tiene ${products.length} productos.`);
  printPublishableKey(logger, apiKey.token);
}

function printPublishableKey(logger: { info: (message: string) => void }, token: string) {
  logger.info("Copia esta línea en apps/storefront/.env.local:");
  logger.info(`NEXT_PUBLIC_MEDUSA_PUBLISHABLE_KEY=${token}`);
}

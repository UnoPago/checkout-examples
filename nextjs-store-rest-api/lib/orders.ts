// Solo para el servidor. Guarda los pedidos en .data/store.json, un archivo que puedes abrir
// en el editor. Sirve para un solo proceso: en producción, usa una base de datos.

import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import { z } from "zod";
import { CURRENCY } from "@/lib/catalog";

const STORE_FILE = path.join(process.cwd(), ".data", "store.json");

const orderStatusSchema = z.enum(["PENDING", "PAID", "EXPIRED", "CANCELED"]);

const orderItemSchema = z.object({
  productId: z.string(),
  name: z.string(),
  unitPrice: z.number(),
  quantity: z.number(),
});

const orderSchema = z.object({
  // crypto.randomUUID(). Es el externalId de la sesión y lo único que da acceso al pedido.
  id: z.string(),
  status: orderStatusSchema,
  items: z.array(orderItemSchema),
  currency: z.literal(CURRENCY),
  subtotal: z.number(),
  checkoutSession: z.object({
    id: z.string(),
    url: z.string(),
    iframeUrl: z.string(),
    expiresAt: z.string(),
  }),
  createdAt: z.string(),
  paidAt: z.string().nullable(),
});

const storeSchema = z.object({
  orders: z.record(z.string(), orderSchema),
  processedEventIds: z.array(z.string()),
});

export type OrderStatus = z.infer<typeof orderStatusSchema>;
export type OrderItem = z.infer<typeof orderItemSchema>;
export type Order = z.infer<typeof orderSchema>;
type Store = z.infer<typeof storeSchema>;

// Los únicos eventos que cambian un pedido. El webhook responde 200 a cualquier otro tipo,
// también a checkout_session_partially_paid: UnoPago puede agregar eventos nuevos.
export const checkoutEventTypeSchema = z.enum([
  "checkout_session_paid",
  "checkout_session_expired",
  "checkout_session_canceled",
]);
export type CheckoutEventType = z.infer<typeof checkoutEventTypeSchema>;

export type ApplyResult = "applied" | "ignored" | "duplicate" | "unknown_order";

// Todas las escrituras pasan por esta cola, una detrás de otra: un pedido nuevo y un webhook
// que llegan juntos no se pisan. Vive en globalThis para que haya una sola por proceso,
// aunque `next dev` vuelva a cargar este módulo.
declare global {
  var orderStoreWrites: Promise<unknown> | undefined;
}

function enqueueWrite<T>(write: () => Promise<T>): Promise<T> {
  const result = (globalThis.orderStoreWrites ?? Promise.resolve()).then(write);
  globalThis.orderStoreWrites = result.catch(() => undefined);
  return result;
}

async function readStore(): Promise<Store> {
  let text: string;
  try {
    text = await readFile(STORE_FILE, "utf8");
  } catch (error) {
    // Antes de la primera escritura el archivo no existe.
    if (error instanceof Error && "code" in error && error.code === "ENOENT") {
      return { orders: {}, processedEventIds: [] };
    }
    throw error;
  }
  return storeSchema.parse(JSON.parse(text));
}

// Escribe un archivo temporal y lo renombra sobre el real. El rename es atómico: una caída a
// mitad de la escritura nunca deja medio archivo.
async function writeStore(store: Store): Promise<void> {
  const tempFile = `${STORE_FILE}.tmp`;
  await mkdir(path.dirname(STORE_FILE), { recursive: true });
  await writeFile(tempFile, JSON.stringify(store, null, 2));
  await rename(tempFile, STORE_FILE);
}

// Con Object.hasOwn, un id como "constructor" no encuentra nada del prototipo.
function findOrder(store: Store, id: string): Order | undefined {
  return Object.hasOwn(store.orders, id) ? store.orders[id] : undefined;
}

// Decide por el tipo de evento, nunca por los campos de la sesión. Un pago confirma el pedido
// desde cualquier estado, porque un pago bancario empezado antes de vencer puede confirmarse
// después. Vencer o cancelar solo cierra un pedido pendiente.
function nextStatus(current: OrderStatus, eventType: CheckoutEventType): OrderStatus | null {
  if (eventType === "checkout_session_paid") return current === "PAID" ? null : "PAID";
  if (current !== "PENDING") return null;
  return eventType === "checkout_session_expired" ? "EXPIRED" : "CANCELED";
}

export function saveOrder(order: Order): Promise<void> {
  return enqueueWrite(async () => {
    const store = await readStore();
    store.orders[order.id] = order;
    await writeStore(store);
  });
}

export async function getOrder(id: string): Promise<Order | null> {
  const store = await readStore();
  return findOrder(store, id) ?? null;
}

export function applyCheckoutEvent(input: {
  eventId: string;
  orderId: string;
  eventType: CheckoutEventType;
}): Promise<ApplyResult> {
  return enqueueWrite<ApplyResult>(async () => {
    const store = await readStore();
    if (store.processedEventIds.includes(input.eventId)) return "duplicate";

    const order = findOrder(store, input.orderId);
    if (!order) return "unknown_order";

    const status = nextStatus(order.status, input.eventType);
    if (!status) return "ignored";

    order.status = status;
    if (status === "PAID") order.paidAt = new Date().toISOString();
    // El id del evento se guarda en la misma escritura que el cambio del pedido: UnoPago
    // reintenta una entrega con el mismo id, y el reintento ya no cambia nada.
    store.processedEventIds.push(input.eventId);
    await writeStore(store);
    return "applied";
  });
}

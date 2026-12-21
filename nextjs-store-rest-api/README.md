# Tienda en línea con Next.js y la API REST

Una tienda hecha con Next.js que cobra con UnoPago Checkout llamando directamente a la API REST, sin `@unopago/checkout-sdk`. Muestra cómo:

- Crear el pedido en el servidor con los precios de tu catálogo, nunca con los que manda el navegador.
- Crear una sola sesión de checkout por pedido y cobrarla de dos formas: en la página de pago de UnoPago o dentro de tu sitio, en un iframe.
- Recibir el webhook `checkout_session_paid`, verificar su firma y marcar el pedido pagado.
- Mostrarle al comprador que su pago se confirmó, sin que recargue la página.

Si prefieres no escribir estas llamadas a mano, el [SDK de checkout](https://documentacion.unopago.com/desarrolladores/checkout/sdk) crea la sesión, verifica la firma e inserta el iframe por ti.

## Requisitos

- Node.js 20.9 o posterior, y pnpm.
- Una cuenta de UnoPago con el módulo **Checkout en línea**, de la que seas **Propietario**.
- Un entorno de prueba de esa cuenta, con al menos un método de cobro en línea activo, y una llave de API creada dentro de él: empieza con `up_test_`. Los creas en la consola, en **Configuración → Llaves de API** (lee [Entorno de prueba](https://documentacion.unopago.com/desarrolladores/sandbox)).
- Para recibir los webhooks en tu computadora, un túnel que publique tu `localhost:3000`, como `cloudflared` o `ngrok`.

Si a la cuenta le falta el módulo o un método de cobro, la tienda no puede crear el pedido. El comprador ve **No pudimos iniciar el pago. Intenta de nuevo en unos minutos.**, y la terminal de `pnpm dev` muestra el `403` o el `412` de UnoPago con su mensaje.

## Configurar `.env.local`

Copia el archivo de ejemplo:

```bash
cp .env.example .env.local
```

Y complétalo:

| Variable | Qué va |
| --- | --- |
| `UNOPAGO_API_KEY` | La llave `up_test_` de tu entorno de prueba. |
| `UNOPAGO_WEBHOOK_SECRET` | El secreto de tu endpoint de webhooks. Lo copias más abajo, al registrar el endpoint: la tienda crea pedidos sin él. |
| `APP_URL` | El origen de la tienda, sin barra final. Déjalo en `http://localhost:3000`. |

Solo el servidor lee estas variables. No les pongas el prefijo `NEXT_PUBLIC_`: Next.js deja que el código del navegador lea las variables que lo llevan, y con la llave cualquiera podría crear sesiones en tu cuenta.

Si falta una variable, la terminal de `pnpm dev` dice cuál cuando la tienda la necesita.

## Correr la tienda

```bash
pnpm install
pnpm dev
```

Abre `http://localhost:3000`. Ya puedes agregar productos al carrito, crear un pedido y abrir el pago. Sin webhooks, el pedido se queda en **Estamos confirmando tu pago** aunque lo pagues.

## Recibir los webhooks en tu computadora

UnoPago solo entrega webhooks a una URL pública, así que necesitas un túnel hasta tu `localhost:3000`.

1. Con `pnpm dev` corriendo, abre el túnel en otra terminal, por ejemplo con `cloudflared tunnel --url http://localhost:3000` o `ngrok http 3000`. Copia la URL `https` que muestra.
2. En la consola de UnoPago, entra a tu entorno de prueba: abre el menú de tu usuario, arriba a la derecha, y enciende **Modo de prueba**.
3. Entra a **Configuración → Webhooks**.
4. En **Agregar nuevo webhook**, escribe `<URL del túnel>/api/webhooks/unopago` y una descripción.
5. Enciende **Eventos de checkout**.
6. Toca **Agregar webhook**.
7. Copia el secreto que aparece en **Secreto de cifrado para webhook** y pégalo en `UNOPAGO_WEBHOOK_SECRET`, en `.env.local`. No hace falta reiniciar: `pnpm dev` vuelve a leer `.env.local` cuando lo guardas.

Sigue abriendo la tienda en `http://localhost:3000`, no en la URL del túnel: la sesión solo deja insertar el checkout en el origen de `APP_URL`.

La terminal de `pnpm dev` escribe una línea por entrega, con el evento, el pedido y el resultado (`applied`, `duplicate`, `ignored` o `unknown_order`). Si dice `Webhook rechazado: la firma no coincide con UNOPAGO_WEBHOOK_SECRET…`, el secreto de `.env.local` no es el de este endpoint: cópialo otra vez con **Ver secreto de cifrado**, en el menú del endpoint en **Webhooks existentes**. UnoPago no vuelve a enviar una entrega que la tienda rechazó con `400`, así que, después de corregirlo, paga un pedido nuevo.

Si la URL del túnel cambia cuando lo vuelves a abrir, actualiza el endpoint con **Editar**, en ese mismo menú.

## Pagar con los métodos de prueba

1. En `http://localhost:3000`, agrega productos al carrito y toca **Ir a pagar**.
2. En **¿Cómo quieres pagar?**, elige **Pagar en la página de UnoPago** o **Pagar aquí**.
3. Paga con un método de prueba:
   - **Pago móvil**: escribe una referencia que termine en `0001`. El banco de prueba encuentra el pago en segundos.
   - **C2P o débito inmediato**, si tu cuenta real los tiene: usa cualquier banco, teléfono, clave de pago y cédula. El banco de prueba aprueba el cobro de inmediato.
4. Llegas a la pantalla del pedido, que dice **Estamos confirmando tu pago**. Cuando llega `checkout_session_paid`, cambia sola a **Pago confirmado**.

Prueba también estos casos:

- **Un rechazo**: paga con C2P y la cédula `10000001`. El checkout muestra el rechazo y el pedido sigue pendiente.
- **Una cancelación**: cancela la sesión. Su `id` está en `.data/store.json`, en el `checkoutSession` del pedido. La pantalla del pedido cambia a **La sesión de pago se canceló**.

  ```bash
  curl -X POST https://api.unopago.com/v1/checkout-sessions/<id de la sesión>/cancel \
    -H "Authorization: Bearer <tu llave up_test_>"
  ```

La página de pago puede cobrar más que el **Subtotal** de la tienda: si tu cuenta aplica IVA a sus órdenes, el checkout lo suma (lee [Impuestos (IVA)](https://documentacion.unopago.com/desarrolladores/conceptos/impuestos)), y un pago en divisas suma el IGTF.

Las demás respuestas del banco de prueba están en [Entorno de prueba](https://documentacion.unopago.com/desarrolladores/sandbox).

## Cómo funciona

| Paso | Qué pasa | Archivos |
| --- | --- | --- |
| El carrito | Vive en el navegador, en `localStorage`. Cada línea es un producto y su cantidad, nunca un precio. | `components/cart-provider.tsx`, `components/cart-view.tsx` |
| Crear el pedido | **Ir a pagar** envía a `POST /api/orders` solo `productId` y `quantity`. El servidor toma el nombre y el precio del catálogo: un precio que manda el navegador lo puede editar el comprador. | `app/api/orders/route.ts`, `lib/catalog.ts` |
| Crear la sesión | El servidor llama a `POST /v1/checkout-sessions` con `fetch` y la llave de API. El id del pedido va como `externalId`, y el origen de la tienda en `iframeAllowedOrigins`, así que la sesión trae `url` e `iframeUrl`. | `lib/unopago.ts`, `lib/env.ts` |
| Guardar el pedido | El pedido queda `PENDING` en `.data/store.json`, con su sesión. Para empezar de cero, borra la carpeta `.data`. | `lib/orders.ts` |
| Elegir cómo pagar | Los dos modos pagan la misma sesión: cambiar de modo nunca crea otra. | `app/pedidos/[orderId]/pagar/page.tsx`, `components/payment-mode-picker.tsx` |
| Pagar en la página de UnoPago | Un enlace a `url`. Después del pago, UnoPago devuelve al comprador a `successUrl`, la pantalla del pedido; `cancelUrl` lo devuelve a la pantalla de pago. | `components/payment-mode-picker.tsx` |
| Pagar aquí | Un iframe con `iframeUrl`. Su listener de mensajes se agrega antes del `src` y solo acepta los que vienen del origen de `iframeUrl` y de ese iframe. Con `success`, la tienda navega a la pantalla del pedido. | `components/checkout-embed.tsx` |
| Confirmar el pago | UnoPago envía `checkout_session_paid` a `POST /api/webhooks/unopago`. La tienda verifica la firma sobre el cuerpo crudo, descarta una entrega cuyo `id` ya aplicó y marca el pedido `PAID`. | `app/api/webhooks/unopago/route.ts`, `lib/webhook-signature.ts`, `lib/orders.ts` |
| Mostrar el estado | Mientras el pedido está pendiente, la pantalla del pedido le pregunta a la tienda, no a UnoPago, cada 3 segundos y hasta por 5 minutos. | `app/pedidos/[orderId]/page.tsx`, `components/order-status.tsx`, `app/api/orders/[orderId]/route.ts` |

Las reglas que conviene copiar:

- Un pedido solo pasa a `PAID` en el webhook. Que el comprador llegue a `successUrl`, o que el iframe envíe `success`, no cambia el pedido: son señales para la interfaz, no pruebas de pago.
- El pedido cambia según el `eventType`, nunca según los campos de la sesión. `checkout_session_paid` lo marca pagado desde cualquier estado, también vencido, porque un pago bancario que empezó antes de vencer puede confirmarse después. `checkout_session_expired` y `checkout_session_canceled` solo cierran un pedido pendiente.
- El webhook responde `400` a una firma inválida o a un cuerpo que no es una entrega, `500` solo cuando no pudo guardar, y `200` a todo lo demás, también a un evento que no conoce o a un pedido que no existe. UnoPago reintenta un `5xx`, pero no un `400`.

La tienda se entera del pago solo por el webhook. La documentación permite también confirmarlo leyendo la sesión con `GET /v1/checkout-sessions/{id}` y revisando que su `status` sea `PAID`.

## Antes de producción

- **Un origen `https`.** Pon en `APP_URL` el origen público de tu tienda. Fuera de `localhost`, la API solo acepta orígenes `https` en `iframeAllowedOrigins`, y rechaza la sesión si no.
- **Una base de datos.** `.data/store.json` sirve para un solo proceso: no funciona en un hosting serverless ni con varias instancias. Guarda el `id` de cada evento en la misma transacción que el cambio del pedido, como hace `lib/orders.ts`, para que un reintento de UnoPago no se aplique dos veces.
- **Tu cuenta real.** Crea una llave `up_live_` en tu cuenta real, con **Modo de prueba** apagado, y registra allí tu endpoint de webhooks: tiene su propio secreto. Si un mismo servidor recibe eventos de prueba y reales, no entregues un pedido por un evento con `livemode: false`.

La lista completa está en [Pasar a producción](https://documentacion.unopago.com/desarrolladores/pasar-a-produccion).

## Documentación

- [Sesiones de checkout](https://documentacion.unopago.com/desarrolladores/checkout/sesiones): los campos de una sesión, sus estados y cómo reintentar sin duplicarla.
- [Checkout embebido](https://documentacion.unopago.com/desarrolladores/checkout/checkout-embebido): el iframe y sus mensajes.
- [Configurar webhooks](https://documentacion.unopago.com/desarrolladores/webhooks/configurar): registrar un endpoint, qué responder y cuándo reintenta UnoPago.
- [Verificar la firma](https://documentacion.unopago.com/desarrolladores/webhooks/verificar-la-firma): el header `Webhook-Signature`.
- [Eventos](https://documentacion.unopago.com/desarrolladores/webhooks/eventos): cuándo llega cada `checkout_session_*`.
- [Entorno de prueba](https://documentacion.unopago.com/desarrolladores/sandbox): las llaves `up_test_` y las respuestas del banco de prueba.
- [Pasar a producción](https://documentacion.unopago.com/desarrolladores/pasar-a-produccion): lo que revisas antes de cobrar dinero real.
- [SDK de checkout](https://documentacion.unopago.com/desarrolladores/checkout/sdk): la misma integración con `@unopago/checkout-sdk`.

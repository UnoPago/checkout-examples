# Tienda en línea con Next.js y el SDK de checkout

Una tienda hecha con Next.js que cobra con UnoPago Checkout usando `@unopago/checkout-sdk`: el SDK crea la sesión, inserta el iframe y verifica los webhooks. Muestra cómo:

- Crear el pedido en el servidor con los precios de tu catálogo, nunca con los que manda el navegador.
- Crear una sola sesión de checkout por pedido con `CheckoutClient` y cobrarla de dos formas: en la página de pago de UnoPago o dentro de tu sitio, con `mountCheckoutEmbed`.
- Recibir el webhook `checkout_session_paid`, verificar su firma con `verifyCheckoutWebhookSignature` y marcar el pedido pagado.
- Mostrarle al comprador que su pago se confirmó, sin que recargue la página.

Si prefieres escribir estas llamadas a mano, [`nextjs-store-rest-api`](../nextjs-store-rest-api/) es la misma tienda con la API REST, sin el SDK.

## Requisitos

- Node.js 20.19 o posterior en la serie 20.x, o 22.12 o posterior, y pnpm. Es la versión que pide el SDK.
- Una cuenta de UnoPago con el módulo **Checkout en línea**, de la que seas **Propietario**.
- Un entorno de prueba de esa cuenta, con al menos un método de cobro en línea activo, y una llave de API creada dentro de él: empieza con `up_test_`. Los creas en la consola, en **Configuración → Llaves de API** (lee [Entorno de prueba](https://documentacion.unopago.com/desarrolladores/sandbox)). Un entorno de prueba nuevo ya trae pago móvil encendido. Al crear la llave, elige **Acceso total** en **Permisos**.
- Para recibir los webhooks en tu computadora, un túnel que publique tu `localhost:3000`, como `cloudflared` o `ngrok`.

Si a la cuenta le falta el módulo o un método de cobro, o a la llave un permiso, la tienda no puede crear el pedido. El comprador ve **No pudimos iniciar el pago. Intenta de nuevo en unos minutos.**, y la terminal de `pnpm dev` muestra el `403` o el `412` de UnoPago con su mensaje.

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
4. En **Agregar nuevo webhook**, escribe `<URL del túnel>/api/webhooks/unopago` y una descripción. Si tu cuenta es una plataforma, elige **Mi cuenta** en **Eventos de**.
5. Enciende **Eventos de checkout**.
6. Toca **Agregar webhook**.
7. Copia el secreto que aparece en **Secreto de cifrado para webhook** y pégalo en `UNOPAGO_WEBHOOK_SECRET`, en `.env.local`. No hace falta reiniciar: `pnpm dev` vuelve a leer `.env.local` cuando lo guardas.

Sigue abriendo la tienda en `http://localhost:3000`, no en la URL del túnel: la sesión solo deja insertar el checkout en el origen de `APP_URL`.

La terminal de `pnpm dev` escribe una línea por entrega, con el evento, el pedido y el resultado (`applied`, `duplicate`, `ignored` o `unknown_order`). Si dice `Webhook rechazado (InvalidWebhookSignatureError)…`, el SDK no aceptó la firma: lo más probable es que el secreto de `.env.local` no sea el de este endpoint. Cópialo otra vez con **Ver secreto de cifrado**, en el menú del endpoint en **Webhooks existentes**. UnoPago no vuelve a enviar una entrega que la tienda rechazó con `400`, así que, después de corregirlo, paga un pedido nuevo.

Si pagas un pedido y no aparece ninguna de esas líneas, busca en la misma terminal una petición `POST /`. Quiere decir que registraste el endpoint con la URL del túnel sola, sin `/api/webhooks/unopago`. La entrega llega a la portada de la tienda, que responde `200`: para UnoPago es una entrega recibida, y el pedido nunca cambia. Corrige la URL con **Editar**, en ese mismo menú, y paga un pedido nuevo.

Si la URL del túnel cambia cuando lo vuelves a abrir, actualiza el endpoint con **Editar**, en ese mismo menú.

## Pagar con los métodos de prueba

1. En `http://localhost:3000`, agrega productos al carrito y toca **Ir a pagar**.
2. En **¿Cómo quieres pagar?**, elige **Pagar en la página de UnoPago** o **Pagar aquí**.
3. Paga con un método de prueba:
   - **Pago móvil**: escribe una referencia que termine en `0001`. El banco de prueba encuentra el pago y lo confirma en segundos.
   - **C2P o débito inmediato**, si tu cuenta real los tiene: usa cualquier banco, teléfono y clave de pago, con cualquier cédula. El banco de prueba aprueba el cobro de inmediato.
4. Llegas a la pantalla del pedido, que dice **Estamos confirmando tu pago**. Cuando llega `checkout_session_paid`, cambia sola a **Pago confirmado**.

Prueba también estos casos:

- **Un rechazo**: paga con C2P o débito inmediato y la cédula `10000001`. El banco de prueba responde que no hay fondos, y el pedido sigue pendiente.
- **Una cancelación**: cancela la sesión. Su `id` está en `.data/store.json`, en el `checkoutSession` del pedido. La pantalla del pedido cambia a **La sesión de pago se canceló**.

  ```bash
  curl -X POST https://api.unopago.com/v1/checkout-sessions/<id de la sesión>/cancel \
    -H "Authorization: Bearer <tu llave up_test_>"
  ```

  Desde tu código, con el SDK, es `checkout.checkoutSessions.cancel(id)`.

La página de pago puede cobrar más que el **Subtotal** de la tienda: si tu cuenta aplica IVA a sus órdenes, el checkout lo suma (lee [Impuestos (IVA)](https://documentacion.unopago.com/desarrolladores/conceptos/impuestos)), y un pago en divisas suma el IGTF.

Las demás respuestas del banco de prueba están en [Entorno de prueba](https://documentacion.unopago.com/desarrolladores/sandbox).

## Cómo funciona

El SDK tiene tres puntos de entrada, y la tienda usa cada uno donde corre: `@unopago/checkout-sdk` y `@unopago/checkout-sdk/webhooks` en el servidor, y `@unopago/checkout-sdk/embed` en el navegador.

| Paso | Qué pasa | Archivos |
| --- | --- | --- |
| El carrito | Vive en el navegador, en `localStorage`. Cada línea es un producto y su cantidad, nunca un precio. | `components/cart-provider.tsx`, `components/cart-view.tsx` |
| Crear el pedido | **Ir a pagar** envía a `POST /api/orders` solo `productId` y `quantity`. El servidor toma el nombre y el precio del catálogo: un precio que manda el navegador lo puede editar el comprador. | `app/api/orders/route.ts`, `lib/catalog.ts` |
| Crear la sesión | El servidor crea un `CheckoutClient` con la llave de API y llama a `checkoutSessions.create()`. El id del pedido va como `externalId`, y el origen de la tienda en `iframeAllowedOrigins`, así que la sesión trae `url` e `iframeUrl`. Si la API rechaza la petición, el SDK lanza `CheckoutApiError`, con el `status` y el `message` de la respuesta. | `lib/unopago.ts`, `lib/env.ts`, `app/api/orders/route.ts` |
| Guardar el pedido | El pedido queda `PENDING` en `.data/store.json`, con su sesión. Para empezar de cero, borra la carpeta `.data`. | `lib/orders.ts` |
| Elegir cómo pagar | Los dos modos pagan la misma sesión: cambiar de modo nunca crea otra. | `app/pedidos/[orderId]/pagar/page.tsx`, `components/payment-mode-picker.tsx` |
| Pagar en la página de UnoPago | Un enlace a `url`. Después de pagar, el comprador va a `successUrl`, la pantalla del pedido; `cancelUrl` lo devuelve a la pantalla de pago. | `components/payment-mode-picker.tsx` |
| Pagar aquí | `mountCheckoutEmbed` crea el iframe con `iframeUrl`, escucha sus mensajes y le ajusta la altura. Con `onSuccess`, la tienda navega a la pantalla del pedido; con `onExpired` u `onCanceled`, cierra el pago. El componente se carga solo en el navegador, con `next/dynamic` y `ssr: false`. | `components/checkout-embed.tsx`, `components/payment-mode-picker.tsx` |
| Confirmar el pago | UnoPago envía `checkout_session_paid` a `POST /api/webhooks/unopago`. `verifyCheckoutWebhookSignature` verifica la firma sobre el cuerpo crudo y devuelve el evento con tipos. La tienda descarta una entrega cuyo `id` ya aplicó y marca el pedido `PAID`. | `app/api/webhooks/unopago/route.ts`, `lib/orders.ts` |
| Mostrar el estado | Mientras el pedido está pendiente, la pantalla del pedido le pregunta a la tienda, no a UnoPago, cada 3 segundos y hasta por 5 minutos. | `app/pedidos/[orderId]/page.tsx`, `components/order-status.tsx`, `app/api/orders/[orderId]/route.ts` |

Las reglas que conviene copiar:

- Un pedido solo pasa a `PAID` en el webhook. Que el comprador llegue a `successUrl`, o que el SDK llame a `onSuccess`, no cambia el pedido: son señales para la interfaz, no pruebas de pago.
- El pedido cambia según el `eventType`, nunca según los campos de la sesión. `checkout_session_paid` lo marca pagado desde cualquier estado, también vencido, porque un pago bancario que empezó antes de vencer puede confirmarse después. `checkout_session_expired` y `checkout_session_canceled` solo cierran un pedido pendiente.
- El webhook responde `400` cuando el SDK no acepta la entrega, por su firma o porque el cuerpo no es una entrega; `500` solo cuando no pudo guardar o falta `UNOPAGO_WEBHOOK_SECRET`; y `200` a todo lo demás, también a un evento que el SDK no conoce o a un pedido que no existe. UnoPago reintenta una entrega que no recibe respuesta o que recibe `408`, `429` o un `5xx`, pero no una que recibe `400`.
- El SDK no reintenta una llamada que falló. Si la sesión no se crea, la tienda responde con un error y el comprador vuelve a tocar **Ir a pagar**.

La tienda se entera del pago solo por el webhook. La documentación permite también confirmarlo leyendo la sesión con `checkout.checkoutSessions.get(id)` y revisando que su `status` sea `PAID`.

## Antes de producción

- **Un origen `https`.** Pon en `APP_URL` el origen público de tu tienda. Fuera de `localhost`, la API solo acepta orígenes `https` en `iframeAllowedOrigins`, y rechaza la sesión si no.
- **Una base de datos.** `.data/store.json` sirve para un solo proceso: no funciona en un hosting serverless ni con varias instancias. Guarda el `id` de cada evento en la misma transacción que el cambio del pedido, como hace `lib/orders.ts`, para que un reintento de UnoPago no se aplique dos veces.
- **Un límite para crear pedidos.** `POST /api/orders` no pide que el comprador se identifique ni limita cuántas veces lo llaman: cualquiera puede llamarlo en bucle, y cada llamada crea una sesión de checkout en tu cuenta de UnoPago y guarda un pedido. Ponle delante la autenticación de tu tienda o, si vendes sin cuenta, un límite de peticiones por IP o un captcha.
- **Tu cuenta real.** Crea una llave `up_live_` en tu cuenta real, con **Modo de prueba** apagado, y dale solo los permisos que la tienda usa: si le falta uno, el `403` de UnoPago lo nombra. Registra allí tu endpoint de webhooks: tiene su propio secreto. Si un mismo servidor recibe eventos de prueba y reales, no entregues un pedido por un evento con `livemode: false`: el evento que devuelve el SDK lo trae en `event.livemode`.

La lista completa está en [Pasar a producción](https://documentacion.unopago.com/desarrolladores/pasar-a-produccion).

## Documentación

- [SDK de checkout](https://documentacion.unopago.com/desarrolladores/checkout/sdk): cómo instalarlo, `CheckoutClient` y `CheckoutApiError`.
- [Insertar el checkout con el SDK](https://documentacion.unopago.com/desarrolladores/checkout/sdk/insertar): `mountCheckoutEmbed` y sus callbacks.
- [Verificar webhooks con el SDK](https://documentacion.unopago.com/desarrolladores/checkout/sdk/webhooks): `verifyCheckoutWebhookSignature` y cómo leer los eventos de checkout.
- [Sesiones de checkout](https://documentacion.unopago.com/desarrolladores/checkout/sesiones): los campos de una sesión, sus estados y cómo reintentar sin duplicarla.
- [Checkout embebido](https://documentacion.unopago.com/desarrolladores/checkout/checkout-embebido): los mensajes del iframe y lo que el iframe no hace.
- [Configurar webhooks](https://documentacion.unopago.com/desarrolladores/webhooks/configurar): registrar un endpoint, qué responder y cuándo reintenta UnoPago.
- [Verificar la firma](https://documentacion.unopago.com/desarrolladores/webhooks/verificar-la-firma): el header `Webhook-Signature` que el SDK verifica por ti.
- [Eventos](https://documentacion.unopago.com/desarrolladores/webhooks/eventos): cuándo llega cada `checkout_session_*`.
- [Idempotencia y reintentos](https://documentacion.unopago.com/desarrolladores/conceptos/idempotencia): el `externalId` y los webhooks duplicados.
- [Autenticación](https://documentacion.unopago.com/desarrolladores/autenticacion): las llaves de API y sus permisos.
- [Entorno de prueba](https://documentacion.unopago.com/desarrolladores/sandbox): las llaves `up_test_` y las respuestas del banco de prueba.
- [Inicio rápido](https://documentacion.unopago.com/desarrolladores/inicio-rapido): una sesión de prueba cobrada de punta a punta.
- [Pasar a producción](https://documentacion.unopago.com/desarrolladores/pasar-a-produccion): lo que revisas antes de cobrar dinero real.

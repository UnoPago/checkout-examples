# Tienda en línea con Medusa y la API REST

Una tienda hecha con [Medusa](https://medusajs.com) que cobra con UnoPago Checkout llamando a la API REST con `fetch`, sin ningún SDK de UnoPago. Medusa lleva el catálogo, el carrito y los pedidos, y un proveedor de pagos escrito para este ejemplo habla con UnoPago. Muestra cómo:

- Escribir un proveedor de pagos de Medusa que crea una sesión de checkout con `POST /v1/checkout-sessions` cada vez que un comprador empieza a pagar.
- Cobrar esa sesión de dos formas: en la página de pago de UnoPago o dentro del storefront, en un iframe que escucha los mensajes del checkout.
- Crear el pedido solo cuando el pago está confirmado: al leer la sesión cuando el comprador vuelve a la tienda, o al recibir el webhook `checkout_session_paid`, después de verificar la firma de su header `Webhook-Signature`.
- Cancelar la sesión de UnoPago cuando el comprador cambia su carrito, para que nadie pague un monto viejo.

Si prefieres que un SDK haga estas llamadas, [`medusa-store-sdk`](../medusa-store-sdk/) es la misma tienda con `@unopago/checkout-sdk`. Si tu tienda no usa Medusa, [`nextjs-store-rest-api`](../nextjs-store-rest-api/) es una tienda en Next.js con la misma API REST.

La carpeta tiene la forma del proyecto que genera `create-medusa-app`, con dos aplicaciones en un workspace de pnpm:

- `apps/backend`: la aplicación de Medusa. El proveedor de UnoPago está en `apps/backend/src/modules/unopago`.
- `apps/storefront`: un storefront pequeño en Next.js, que habla con Medusa y nunca con UnoPago.

## Requisitos

- Node.js 22.22 o posterior y pnpm. Es la versión que pide Medusa.
- PostgreSQL. Si tienes Docker, este comando lo deja corriendo con el usuario y la contraseña de `apps/backend/.env.example`:

  ```bash
  docker run --name medusa-postgres -e POSTGRES_PASSWORD=postgres -p 5432:5432 -d postgres:17
  ```

- Una cuenta de UnoPago con el módulo **Checkout en línea**, de la que seas **Propietario**.
- Un entorno de prueba de esa cuenta, con al menos un método de cobro en línea activo, y una llave de API creada dentro de él: empieza con `up_test_`. Los creas en la consola, en **Configuración → Llaves de API** (lee [Entorno de prueba](https://documentacion.unopago.com/desarrolladores/sandbox)). Un entorno de prueba nuevo ya trae pago móvil encendido. Al crear la llave, elige **Acceso total** en **Permisos**.
- Para recibir los webhooks en tu computadora, un túnel que publique tu `localhost:9000`, como `cloudflared` o `ngrok`.

Si a la cuenta le falta el módulo o un método de cobro, o a la llave un permiso, la tienda no puede empezar el pago. El comprador ve **No pudimos preparar tu pago. Intenta de nuevo.**, y la terminal de `pnpm dev` muestra el `403` o el `412` de UnoPago con su mensaje.

## Configurar los archivos de entorno

Cada aplicación tiene el suyo. Copia los dos archivos de ejemplo:

```bash
cp apps/backend/.env.example apps/backend/.env
cp apps/storefront/.env.example apps/storefront/.env.local
```

En `apps/backend/.env`, el archivo que lee Medusa:

| Variable | Qué va |
| --- | --- |
| `DATABASE_URL` | La conexión a PostgreSQL. La del ejemplo sirve para el contenedor de arriba. |
| `STORE_CORS`, `ADMIN_CORS`, `AUTH_CORS` | Los orígenes que pueden llamar a Medusa. Déjalos como están. |
| `JWT_SECRET`, `COOKIE_SECRET` | Los secretos de las sesiones de Medusa. Los del ejemplo sirven en tu computadora. |
| `UNOPAGO_API_KEY` | La llave `up_test_` de tu entorno de prueba. |
| `UNOPAGO_WEBHOOK_SECRET` | El secreto de tu endpoint de webhooks. Lo copias más abajo, al registrar el endpoint: la tienda cobra sin él. |
| `APP_URL` | El origen del storefront. Déjalo en `http://localhost:8000`. |

Solo Medusa lee la llave de UnoPago y el secreto del webhook. Nunca van en el storefront: con la llave, cualquiera podría crear sesiones en tu cuenta.

En `apps/storefront/.env.local`:

| Variable | Qué va |
| --- | --- |
| `NEXT_PUBLIC_MEDUSA_BACKEND_URL` | La URL de Medusa. Déjala en `http://localhost:9000`. |
| `NEXT_PUBLIC_MEDUSA_PUBLISHABLE_KEY` | La llave publicable de Medusa. La muestra `pnpm seed`, en el paso siguiente. No es un secreto: identifica al storefront, y va en el navegador. |

Si falta una variable, la tienda dice cuál cuando la necesita: las del storefront, en la pantalla; las de UnoPago, en la terminal de `pnpm dev`.

## Correr la tienda

```bash
pnpm install
pnpm db:setup
pnpm seed
```

- `pnpm db:setup` crea la base de datos `medusa-store-rest-api` y corre las migraciones de Medusa.
- `pnpm seed` crea la región, que cobra en dólares con UnoPago, y los cuatro productos del catálogo. Al terminar muestra una línea `NEXT_PUBLIC_MEDUSA_PUBLISHABLE_KEY=pk_…`: cópiala en `apps/storefront/.env.local`.

Después:

```bash
pnpm dev
```

Arranca Medusa en `http://localhost:9000` y el storefront en `http://localhost:8000`. Abre el storefront: ya puedes agregar productos al carrito y pagar. Cuando cambies `apps/backend/.env`, detén `pnpm dev` y vuelve a correrlo.

Los pedidos se ven en el panel de administración de Medusa, en `http://localhost:9000/app`. Para entrar, crea un usuario:

```bash
pnpm --filter backend exec medusa user --email admin@example.com --password supersecret
```

## Recibir los webhooks en tu computadora

Sin webhooks, la tienda confirma el pago cuando el comprador vuelve a ella. El webhook cubre al comprador que paga y cierra la pestaña: con él, Medusa crea el pedido igual.

UnoPago solo entrega webhooks a una URL pública, así que necesitas un túnel hasta tu `localhost:9000`, donde corre Medusa.

1. Con `pnpm dev` corriendo, abre el túnel en otra terminal, por ejemplo con `cloudflared tunnel --url http://localhost:9000` o `ngrok http 9000`. Copia la URL `https` que muestra.
2. En la consola de UnoPago, entra a tu entorno de prueba: abre el menú de tu usuario, arriba a la derecha, y enciende **Modo de prueba**.
3. Entra a **Configuración → Webhooks**.
4. En **Agregar nuevo webhook**, escribe `<URL del túnel>/hooks/payment/unopago_unopago` y una descripción. Si tu cuenta es una plataforma, elige **Mi cuenta** en **Eventos de**.
5. Enciende **Eventos de checkout**.
6. Toca **Agregar webhook**.
7. Copia el secreto que aparece en **Secreto de cifrado para webhook** y pégalo en `UNOPAGO_WEBHOOK_SECRET`, en `apps/backend/.env`. Detén `pnpm dev` y vuelve a correrlo.

`/hooks/payment/unopago_unopago` es una ruta que Medusa ya trae: recibe los webhooks de cada proveedor de pagos, y `unopago_unopago` nombra a este. Sigue abriendo la tienda en `http://localhost:8000`, no en la URL del túnel: la sesión solo deja insertar el checkout en el origen de `APP_URL`.

Unos segundos después de cada entrega, la terminal de `pnpm dev` escribe una línea como `Webhook de UnoPago (checkout_session_paid), sesión de pago payses_…: pagada`. Si dice `Webhook de UnoPago descartado…`, la firma no es válida: lo más probable es que el secreto de `apps/backend/.env` no sea el de este endpoint. Cópialo otra vez con **Ver secreto de cifrado**, en el menú del endpoint en **Webhooks existentes**. Medusa ya le respondió `200` a esa entrega, así que UnoPago no la vuelve a enviar: después de corregirlo, paga un carrito nuevo.

Si la URL del túnel cambia cuando lo vuelves a abrir, actualiza el endpoint con **Editar**, en ese mismo menú.

## Pagar con los métodos de prueba

1. En `http://localhost:8000`, agrega productos al carrito y toca **Ir a pagar**.
2. En **¿Cómo quieres pagar?**, elige **Pagar en la página de UnoPago** o **Pagar aquí**.
3. Paga con un método de prueba:
   - **Pago móvil**: escribe una referencia que termine en `0001`. El banco de prueba encuentra el pago y lo confirma en segundos.
   - **C2P o débito inmediato**, si tu cuenta real los tiene: usa cualquier banco, teléfono y clave de pago, con cualquier cédula. El banco de prueba aprueba el cobro de inmediato.
4. Llegas a **Tu pedido**, que dice **Estamos confirmando tu pago**. Cuando Medusa ve la sesión pagada, la pantalla cambia sola a **Pago confirmado**, con el número del pedido.

Prueba también estos casos:

- **Un rechazo**: paga con C2P o débito inmediato y la cédula `10000001`. El banco de prueba responde que no hay fondos, la sesión sigue `OPEN` y Medusa no crea ningún pedido.
- **Un carrito que cambia**: toca **Ir a pagar**, vuelve al carrito y cambia una cantidad. Medusa borra su sesión de pago y el proveedor cancela la sesión de UnoPago, con `POST /v1/checkout-sessions/{id}/cancel`. Al tocar **Ir a pagar** otra vez, la tienda crea una sesión nueva, con el total nuevo.
- **Un comprador que no vuelve**: con el webhook registrado, paga en la página de UnoPago y cierra la pestaña antes de volver a la tienda. El pedido aparece igual en el panel de administración de Medusa.

La página de pago puede cobrar más que el **Total** de la tienda: si tu cuenta aplica IVA a sus órdenes, el checkout lo suma (lee [Impuestos (IVA)](https://documentacion.unopago.com/desarrolladores/conceptos/impuestos)), y un pago en divisas suma el IGTF.

Las demás respuestas del banco de prueba están en [Entorno de prueba](https://documentacion.unopago.com/desarrolladores/sandbox).

## Cómo funciona

La integración con UnoPago son tres archivos del proveedor de pagos, dentro de Medusa, y uno del storefront: `client.ts` hace las llamadas a la API, `webhook.ts` verifica las entregas, `service.ts` los conecta con Medusa y `checkout-embed.tsx` inserta el iframe.

Medusa tiene sus propias sesiones de pago: una por cada intento de pagar un carrito. El proveedor crea una sesión de checkout de UnoPago por cada una, y usa el id de la sesión de pago de Medusa como `externalId`.

| Paso | Qué pasa | Archivos |
| --- | --- | --- |
| El catálogo y el carrito | Viven en Medusa. El storefront los lee y los cambia con el SDK de JavaScript de Medusa; el navegador solo guarda el id del carrito, en `localStorage`. Los precios los pone Medusa, nunca el navegador. | `apps/storefront/lib/medusa.ts`, `apps/storefront/components/catalog.tsx`, `apps/storefront/components/cart-provider.tsx`, `apps/storefront/components/cart-view.tsx` |
| Registrar el proveedor | `medusa-config.ts` registra el módulo con el id `unopago` y le pasa la llave, el secreto y `APP_URL`. Medusa lo llama `pp_unopago_unopago`, y la región lo habilita en `payment_providers`. | `apps/backend/medusa-config.ts`, `apps/backend/src/modules/unopago/index.ts`, `apps/backend/src/scripts/seed.ts` |
| Empezar el pago | **Ir a pagar** abre `/pagar`, que le pide a Medusa una sesión de pago con este proveedor. Medusa llama a `initiatePayment`, que envía `POST /v1/checkout-sessions` con la llave de API en `Authorization: Bearer`: una línea con el total del carrito, el `externalId`, `successUrl`, `cancelUrl` y el origen del storefront en `iframeAllowedOrigins`. Si la API responde algo que no es `2xx`, el cliente lanza un error con el estado de la respuesta y el `code` y el `message` de su cuerpo. | `apps/storefront/components/payment-step.tsx`, `apps/backend/src/modules/unopago/service.ts`, `apps/backend/src/modules/unopago/client.ts` |
| Guardar la sesión | El proveedor devuelve `id`, `status`, `url`, `iframeUrl` y `expiresAt`, y Medusa los guarda en el `data` de su sesión de pago. El storefront puede leer ese `data`: por eso no lleva nada secreto. | `apps/backend/src/modules/unopago/service.ts` |
| Elegir cómo pagar | Los dos modos pagan la misma sesión, y volver a `/pagar` no crea otra mientras la que hay no haya vencido. | `apps/storefront/components/payment-step.tsx` |
| Pagar en la página de UnoPago | Un enlace a `url`. Después de pagar, el comprador va a `successUrl`, que es `/pedidos/confirmar`; `cancelUrl` lo devuelve a `/pagar`. | `apps/storefront/components/payment-step.tsx` |
| Pagar aquí | El storefront crea un iframe, agrega el listener de `message` y solo después le pone `iframeUrl` como `src`. Solo confía en un mensaje que viene de `https://checkout.unopago.com`, de ese iframe y con `source: "unopago-checkout"`. Con `resize` le ajusta la altura; con `success` navega a `/pedidos/confirmar`; con `expired` o `canceled`, ofrece pedir un pago nuevo. | `apps/storefront/components/checkout-embed.tsx`, `apps/storefront/components/payment-step.tsx` |
| Confirmar cuando el comprador vuelve | `/pedidos/confirmar` le pide a Medusa completar el carrito, cada 3 segundos y hasta por 5 minutos. Medusa llama a `authorizePayment`, que lee la sesión con `GET /v1/checkout-sessions/{id}`. Solo si su `status` es `PAID`, Medusa registra el pago como capturado y crea el pedido. | `apps/storefront/components/order-confirmation.tsx`, `apps/backend/src/modules/unopago/service.ts` |
| Confirmar por webhook | UnoPago envía `checkout_session_paid` a `/hooks/payment/unopago_unopago`. Medusa responde `200` y, unos segundos después, llama a `getWebhookActionAndData` con el cuerpo crudo y los headers. El proveedor calcula el HMAC-SHA256 de `<t>.<cuerpo crudo>` con el secreto del endpoint, lo compara con el `v1` del header `Webhook-Signature` en tiempo constante y rechaza una entrega cuya hora está a más de 300 segundos de la actual. Solo entonces lee el JSON: responde `captured` con el `externalId` y el `subtotal`, y Medusa registra el pago y completa el carrito si todavía no es un pedido. | `apps/backend/src/modules/unopago/service.ts`, `apps/backend/src/modules/unopago/webhook.ts` |
| Cambiar el carrito | Cuando el carrito cambia, Medusa borra su sesión de pago y llama a `deletePayment`, que cancela la sesión de UnoPago con `POST /v1/checkout-sessions/{id}/cancel` si sigue `OPEN` y sin pagos. | `apps/backend/src/modules/unopago/service.ts`, `apps/backend/src/modules/unopago/client.ts` |
| Mostrar el pedido | `/pedidos/[orderId]` lee el pedido de Medusa, que ya nació pagado. | `apps/storefront/components/order-details.tsx` |

Las reglas que conviene copiar:

- El pedido existe solo cuando el pago está confirmado en el servidor: al leer la sesión y ver `PAID`, o con `checkout_session_paid`. Que el comprador llegue a `successUrl`, o que el iframe envíe `success`, no prueba el pago: solo hacen que el storefront le pregunte a Medusa.
- El `externalId` es el id de la sesión de pago de Medusa. Hace que repetir la creación devuelva la misma sesión en vez de otra, y es lo que el webhook trae de vuelta para saber qué se pagó. [Idempotencia y reintentos](https://documentacion.unopago.com/desarrolladores/conceptos/idempotencia) recomienda usar el identificador de tu pedido, no uno nuevo por intento. En Medusa el pedido no existe hasta que el pago está confirmado, y cada intento de pago tiene su propia sesión de pago: por eso el proveedor cancela la sesión de UnoPago de un intento cuando Medusa lo reemplaza por otro.
- El monto que el proveedor le reporta a Medusa es el `subtotal` de la sesión, no su `total`: `total` suma el IVA de tu cuenta y los cargos de un pago, como el IGTF, y no coincide con el total del carrito.
- El proveedor decide según el `eventType`, nunca según los campos de la sesión. `checkout_session_expired` y `checkout_session_canceled` no cambian nada en Medusa: el carrito sigue abierto, y `/pagar` crea una sesión nueva.
- El pago y el pedido se registran una sola vez, lleguen primero el comprador o el webhook, y aunque UnoPago repita una entrega: Medusa no vuelve a capturar un pago capturado ni a completar un carrito que ya es un pedido.
- Una sesión `PROCESSING`, `PAID` o pagada en parte no se cancela. `deletePayment` responde con un error, y Medusa no deja cambiar ese carrito hasta que el pago se resuelve.
- La firma se calcula sobre el cuerpo crudo, antes de leer el JSON: volver a convertir el objeto en texto no siempre da los mismos bytes. Medusa le pasa al proveedor ese cuerpo crudo en `rawData`.
- La tienda ignora los `type` de mensaje y los `eventType` que no conoce: UnoPago puede agregar otros.
- El cliente no reintenta una llamada que falló. Si la sesión no se crea, `/pagar` muestra un error y el botón **Intentar de nuevo**.

Dos cosas se ven distintas a una integración sin Medusa:

- La ruta de webhooks de Medusa responde `200` antes de que el proveedor verifique la firma, así que la tienda no puede responder `400` a una firma inválida, como pide [Verificar la firma](https://documentacion.unopago.com/desarrolladores/webhooks/verificar-la-firma). La entrega se descarta sin procesar su cuerpo, y la terminal lo dice.
- Mientras el pago no está confirmado, cada intento de completar el carrito deja en la terminal de Medusa un error `Session: payses_… was not authorized with the provider.`. Es la forma en que Medusa dice «todavía no».

## Antes de producción

- **Un origen `https`.** Pon en `APP_URL` el origen público de tu storefront, y en `STORE_CORS`, `ADMIN_CORS` y `AUTH_CORS` los de tu despliegue. Fuera de `localhost`, la API solo acepta orígenes `https` en `iframeAllowedOrigins`, y rechaza la sesión si no.
- **Los reembolsos.** `refundPayment` responde con un error: este ejemplo no reembolsa. Medusa lo llama cuando reembolsas un pedido desde su panel, y también por su cuenta si no logra crear el pedido de un carrito ya cobrado, por ejemplo porque se acabó el inventario. Hasta que lo implementes, esos reembolsos se hacen fuera de Medusa.
- **Los impuestos.** La sesión lleva una sola línea con el total del carrito de Medusa. Si tu cuenta de UnoPago aplica IVA, el checkout lo suma a ese total. Si Medusa ya calcula tus impuestos, lee [Impuestos (IVA)](https://documentacion.unopago.com/desarrolladores/conceptos/impuestos) para decidir quién calcula el IVA.
- **Los pagos tardíos.** Un pago bancario que empezó antes de que la sesión venciera puede confirmarse después. Si para entonces el comprador pidió un pago nuevo, Medusa ya borró la sesión de pago vieja: el `checkout_session_paid` tardío no encuentra a quién aplicarse, la terminal lo registra como error y ningún pedido se crea. Revisa esos casos en la consola de UnoPago.
- **Un carrito con un pago en curso.** Cuando el proveedor se niega a borrar una sesión `PROCESSING` o `PAID`, Medusa rechaza el cambio del carrito, pero en Medusa 2.25.1 su colección de pagos se queda con el monto del cambio que no se aplicó. El pedido se crea igual y con su total pagado, pero Medusa deja su pago como capturado en parte (`partially_captured`). Viene del flujo de Medusa que actualiza el carrito, no del proveedor.
- **Los secretos y los servicios de Medusa.** Cambia `JWT_SECRET` y `COOKIE_SECRET`. En tu computadora, Medusa guarda sus eventos en memoria, y entre ellos va el webhook mientras espera a procesarse: en producción usa los módulos de Redis que recomienda Medusa.
- **Un límite para empezar pagos.** Cualquiera que tenga la llave publicable puede pedirle a Medusa una sesión de pago, y cada una crea una sesión de checkout en tu cuenta de UnoPago. Ponle delante un límite de peticiones por IP.
- **Tu cuenta real.** Crea una llave `up_live_` en tu cuenta real, con **Modo de prueba** apagado, y dale solo los permisos que la tienda usa: si le falta uno, el `403` de UnoPago lo nombra. Registra allí tu endpoint de webhooks: tiene su propio secreto. Si un mismo servidor recibe eventos de prueba y reales, no entregues un pedido por un evento con `livemode: false`: cada entrega lo trae en su cuerpo, junto a `eventType`.

La lista completa está en [Pasar a producción](https://documentacion.unopago.com/desarrolladores/pasar-a-produccion).

## Documentación

De UnoPago:

- [Sesiones de checkout](https://documentacion.unopago.com/desarrolladores/checkout/sesiones): crear, leer y cancelar una sesión, sus campos, sus estados y cómo reintentar sin duplicarla.
- [Checkout embebido](https://documentacion.unopago.com/desarrolladores/checkout/checkout-embebido): cómo insertar el iframe, sus mensajes y lo que el iframe no hace.
- [Configurar webhooks](https://documentacion.unopago.com/desarrolladores/webhooks/configurar): registrar un endpoint, qué responder y cuándo reintenta UnoPago.
- [Verificar la firma](https://documentacion.unopago.com/desarrolladores/webhooks/verificar-la-firma): el header `Webhook-Signature` y cómo calcular la firma.
- [Eventos](https://documentacion.unopago.com/desarrolladores/webhooks/eventos): cuándo llega cada `checkout_session_*`.
- [Idempotencia y reintentos](https://documentacion.unopago.com/desarrolladores/conceptos/idempotencia): el `externalId` y los webhooks duplicados.
- [Errores](https://documentacion.unopago.com/desarrolladores/conceptos/errores): el cuerpo de un error y sus códigos.
- [Límites](https://documentacion.unopago.com/desarrolladores/conceptos/limites): el `413` y el `429` por dirección IP, que no traen el JSON de un error.
- [Referencia de la API](https://documentacion.unopago.com/desarrolladores/referencia): cada campo de la sesión y de sus eventos.
- [Montos y monedas](https://documentacion.unopago.com/desarrolladores/conceptos/montos-y-monedas): cómo se escriben los montos y en qué moneda se cobra.
- [Impuestos (IVA)](https://documentacion.unopago.com/desarrolladores/conceptos/impuestos): quién calcula el IVA de una sesión.
- [Autenticación](https://documentacion.unopago.com/desarrolladores/autenticacion): las llaves de API y sus permisos.
- [Entorno de prueba](https://documentacion.unopago.com/desarrolladores/sandbox): las llaves `up_test_` y las respuestas del banco de prueba.
- [Inicio rápido](https://documentacion.unopago.com/desarrolladores/inicio-rapido): una sesión de prueba cobrada de punta a punta.
- [Pasar a producción](https://documentacion.unopago.com/desarrolladores/pasar-a-produccion): lo que revisas antes de cobrar dinero real.

De Medusa:

- [Payment Module Provider](https://docs.medusajs.com/resources/commerce-modules/payment/payment-provider): qué es un proveedor de pagos y cómo se registra.
- [How to Create a Payment Module Provider](https://docs.medusajs.com/resources/references/payment/provider): cada método del proveedor y cuándo lo llama Medusa.
- [Payment Webhook Events](https://docs.medusajs.com/resources/commerce-modules/payment/webhook-events): la ruta `/hooks/payment` y lo que Medusa hace con cada acción.
- [Use pnpm with Medusa](https://docs.medusajs.com/learn/configurations/pnpm): por qué `pnpm-workspace.yaml` lleva `publicHoistPattern`.

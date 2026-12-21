# Ejemplos de UnoPago Checkout

Ejemplos de cómo integrar [UnoPago Checkout](https://documentacion.unopago.com/desarrolladores/checkout/sesiones) en tu aplicación. Cada carpeta es un ejemplo completo, y cada ejemplo muestra una forma de integrarlo.

## Ejemplos

| Ejemplo | Stack | Integración |
| --- | --- | --- |
| [`nextjs-store-rest-api`](nextjs-store-rest-api/) | Next.js | Una tienda en línea que cobra con la página de pago hospedada y con el checkout embebido, llamando a la API REST sin el SDK. |
| [`nextjs-store-sdk`](nextjs-store-sdk/) | Next.js | Una tienda en línea que cobra con la página de pago hospedada y con el checkout embebido, usando `@unopago/checkout-sdk` para crear la sesión, insertar el iframe y verificar los webhooks. |

## Cómo está organizado un ejemplo

Cada ejemplo es independiente: no importa nada de fuera de su carpeta, así que puedes copiar solo esa carpeta a tu proyecto. Cada uno tiene:

- `README.md`: qué muestra el ejemplo, cómo configurarlo y cómo correrlo.
- `package.json` y su lockfile: sus dependencias y sus comandos.
- `.env.example`: las variables de entorno que necesita. Cópialo como `.env.local` y complétalo.
- `.gitignore`: lo que el ejemplo genera al correr y no se versiona.

Para probar un ejemplo, entra en su carpeta y sigue su `README.md`.

## Nombres de las carpetas

Una carpeta se llama `<stack>-<caso de uso>-<integración>`, en minúsculas y con guiones. Por ejemplo, `nextjs-store-rest-api` es una tienda (`store`) hecha con Next.js (`nextjs`) que se integra con la API REST (`rest-api`).

## Documentación

- [Desarrolladores](https://documentacion.unopago.com/desarrolladores)
- [Sesiones de checkout](https://documentacion.unopago.com/desarrolladores/checkout/sesiones)
- [Checkout embebido](https://documentacion.unopago.com/desarrolladores/checkout/checkout-embebido)
- [SDK de checkout](https://documentacion.unopago.com/desarrolladores/checkout/sdk)
- [Insertar el checkout con el SDK](https://documentacion.unopago.com/desarrolladores/checkout/sdk/insertar)
- [Verificar webhooks con el SDK](https://documentacion.unopago.com/desarrolladores/checkout/sdk/webhooks)
- [Configurar webhooks](https://documentacion.unopago.com/desarrolladores/webhooks/configurar)
- [Verificar la firma](https://documentacion.unopago.com/desarrolladores/webhooks/verificar-la-firma)
- [Entorno de prueba (sandbox)](https://documentacion.unopago.com/desarrolladores/sandbox)
- [Referencia de la API](https://documentacion.unopago.com/desarrolladores/referencia)

## Licencia

[MIT](LICENSE)

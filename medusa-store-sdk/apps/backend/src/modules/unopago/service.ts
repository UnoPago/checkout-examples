// El proveedor de pagos de UnoPago para Medusa. Medusa llama a estos métodos durante el
// checkout; cada uno habla con UnoPago a través de @unopago/checkout-sdk.

import type {
  AuthorizePaymentInput,
  AuthorizePaymentOutput,
  CancelPaymentInput,
  CancelPaymentOutput,
  CapturePaymentInput,
  CapturePaymentOutput,
  DeletePaymentInput,
  DeletePaymentOutput,
  GetPaymentStatusInput,
  GetPaymentStatusOutput,
  InitiatePaymentInput,
  InitiatePaymentOutput,
  Logger,
  PaymentSessionStatus,
  ProviderWebhookPayload,
  RefundPaymentInput,
  RefundPaymentOutput,
  RetrievePaymentInput,
  RetrievePaymentOutput,
  UpdatePaymentInput,
  UpdatePaymentOutput,
  WebhookActionResult,
} from "@medusajs/framework/types";
import {
  AbstractPaymentProvider,
  BigNumber,
  MedusaError,
  PaymentActions,
} from "@medusajs/framework/utils";
import { CheckoutApiError, CheckoutClient } from "@unopago/checkout-sdk";
import { verifyCheckoutWebhookSignature } from "@unopago/checkout-sdk/webhooks";

// Las opciones llegan desde medusa-config.ts, que las toma de las variables de entorno.
type Options = {
  apiKey?: string;
  webhookSecret?: string;
  appUrl?: string;
};

const OPTION_ENV = {
  apiKey: "UNOPAGO_API_KEY",
  webhookSecret: "UNOPAGO_WEBHOOK_SECRET",
  appUrl: "APP_URL",
} as const;

// La sesión que devuelve el SDK, con sus tipos.
type CheckoutSession = Awaited<ReturnType<CheckoutClient["checkoutSessions"]["get"]>>;

// Las monedas de una sesión de checkout. Medusa guarda las suyas en minúsculas.
const CURRENCIES = ["VES", "USD", "EUR"] as const;
type Currency = (typeof CURRENCIES)[number];

function isCurrency(code: string): code is Currency {
  return (CURRENCIES as readonly string[]).includes(code);
}

// El estado de la sesión de UnoPago, en los estados de una sesión de pago de Medusa.
// UnoPago cobra al pagar, sin un paso de captura aparte: una sesión PAID ya está capturada.
function toMedusaStatus(status: CheckoutSession["status"]): PaymentSessionStatus {
  switch (status) {
    case "PAID":
      return "captured";
    case "OPEN":
    // PROCESSING: se está confirmando un cobro con el banco. Pasa a PAID o vuelve a OPEN.
    case "PROCESSING":
      return "pending";
    case "EXPIRED":
    case "CANCELED":
      return "canceled";
    default:
      // FAILED está reservado: hoy UnoPago no lo usa.
      return "error";
  }
}

class UnoPagoProviderService extends AbstractPaymentProvider<Options> {
  // Con el id "unopago" de medusa-config.ts, Medusa registra el proveedor como
  // pp_unopago_unopago y recibe sus webhooks en /hooks/payment/unopago_unopago.
  static identifier = "unopago";

  protected logger_: Logger;
  protected options_: Options;

  constructor(container: { logger: Logger }, options: Options) {
    super(container, options);
    this.logger_ = container.logger;
    this.options_ = options;
  }

  // Se llama cuando un pago necesita la opción, nunca al arrancar: así Medusa compila, migra
  // y siembra la base de datos sin la llave, y crea sesiones sin el secreto del webhook.
  private requireOption(name: keyof Options): string {
    const value = this.options_[name];
    if (!value) {
      throw new MedusaError(
        MedusaError.Types.INVALID_DATA,
        `Falta la variable de entorno ${OPTION_ENV[name]}: copia apps/backend/.env.example como apps/backend/.env, complétala y reinicia Medusa.`,
      );
    }
    return value;
  }

  private client(): CheckoutClient {
    return new CheckoutClient({ apiKey: this.requireOption("apiKey") });
  }

  // El SDK lanza CheckoutApiError cuando la API responde algo que no es 2xx, con el status,
  // el code y el message de la respuesta. La terminal de Medusa los muestra; el storefront
  // solo recibe un mensaje general.
  private async call<T>(action: string, request: () => Promise<T>): Promise<T> {
    try {
      return await request();
    } catch (error) {
      if (error instanceof CheckoutApiError) {
        this.logger_.error(
          `UnoPago respondió ${error.status} (${error.code}) al ${action}: ${error.message}`,
        );
        throw new MedusaError(
          MedusaError.Types.UNEXPECTED_STATE,
          `UnoPago no pudo ${action}.`,
        );
      }
      throw error;
    }
  }

  // El id de la sesión de UnoPago, que initiatePayment guardó en el data de la sesión de pago.
  private checkoutSessionId(data: Record<string, unknown> | undefined): string {
    const id = data?.id;
    if (typeof id !== "string") {
      throw new MedusaError(
        MedusaError.Types.INVALID_DATA,
        "La sesión de pago no tiene una sesión de checkout de UnoPago.",
      );
    }
    return id;
  }

  private getCheckoutSession(data: Record<string, unknown> | undefined) {
    const id = this.checkoutSessionId(data);
    return this.call("leer la sesión de checkout", () => this.client().checkoutSessions.get(id));
  }

  // Lo que Medusa guarda en el data de su sesión de pago. El storefront puede leerlo, así que
  // no lleva ningún secreto: solo lo que necesita para mandar al comprador a pagar.
  private sessionData(data: Record<string, unknown> | undefined, session: CheckoutSession) {
    return {
      ...data,
      id: session.id,
      status: session.status,
      url: session.url,
      iframeUrl: session.iframeUrl,
      expiresAt: session.expiresAt,
    };
  }

  // El comprador eligió pagar con UnoPago: Medusa ya creó su sesión de pago y pide la de
  // UnoPago. Son los campos de documentacion.unopago.com/desarrolladores/checkout/sesiones.
  async initiatePayment(input: InitiatePaymentInput): Promise<InitiatePaymentOutput> {
    // Medusa pone aquí el id de su sesión de pago, por encima de lo que mande el storefront.
    const paymentSessionId = input.data?.session_id;
    if (typeof paymentSessionId !== "string") {
      throw new MedusaError(
        MedusaError.Types.INVALID_DATA,
        "Medusa no envió el id de la sesión de pago.",
      );
    }
    const currency = input.currency_code.toUpperCase();
    if (!isCurrency(currency)) {
      throw new MedusaError(
        MedusaError.Types.INVALID_DATA,
        `UnoPago cobra en VES, USD o EUR, y este carrito está en ${currency}.`,
      );
    }
    const origin = new URL(this.requireOption("appUrl")).origin;

    const session = await this.call("crear la sesión de checkout", () =>
      this.client().checkoutSessions.create({
        // El id de la sesión de pago de Medusa. Si la petición se repite con el mismo
        // externalId, UnoPago devuelve la sesión que ya existe en vez de crear otra, y el
        // webhook lo trae de vuelta: así Medusa sabe qué sesión de pago se pagó.
        externalId: paymentSessionId,
        currency,
        // Medusa le pasa al proveedor el total del carrito, no sus líneas: la sesión lleva
        // una sola línea con ese total. Los montos son decimales en la unidad principal de la
        // moneda, igual que en Medusa.
        items: [
          {
            description: "Compra en la tienda",
            quantity: 1,
            amount: new BigNumber(input.amount).numeric,
          },
        ],
        // Adónde va el comprador después de pagar en la página de UnoPago, y la salida de esa
        // página mientras no ha pagado. El checkout embebido no las usa.
        successUrl: `${origin}/pedidos/confirmar`,
        cancelUrl: `${origin}/pagar`,
        // El único origen que puede insertar el checkout en un iframe: el del storefront.
        // Con él, la sesión trae url e iframeUrl, y los dos modos de pago usan la misma.
        iframeAllowedOrigins: [origin],
      }),
    );

    return { id: session.id, data: this.sessionData(input.data, session) };
  }

  // Medusa completa el carrito, cuando el comprador vuelve al storefront o cuando llega el
  // webhook, y pregunta si el pago ya se hizo. Que el comprador vuelva no prueba el pago:
  // leer la sesión y ver PAID, sí.
  async authorizePayment(input: AuthorizePaymentInput): Promise<AuthorizePaymentOutput> {
    const session = await this.getCheckoutSession(input.data);
    return {
      status: toMedusaStatus(session.status),
      data: this.sessionData(input.data, session),
    };
  }

  async getPaymentStatus(input: GetPaymentStatusInput): Promise<GetPaymentStatusOutput> {
    const session = await this.getCheckoutSession(input.data);
    return {
      status: toMedusaStatus(session.status),
      data: this.sessionData(input.data, session),
    };
  }

  async retrievePayment(input: RetrievePaymentInput): Promise<RetrievePaymentOutput> {
    const session = await this.getCheckoutSession(input.data);
    return { data: this.sessionData(input.data, session) };
  }

  // El pago está en curso o ya se hizo: la sesión de pago es lo único que lo une al carrito,
  // así que no se borra. Medusa responde payment_session_already_paid, y el carrito no cambia.
  private alreadyPaid(session: CheckoutSession): MedusaError {
    return new MedusaError(
      MedusaError.Types.NOT_ALLOWED,
      `La sesión de checkout ${session.id} está ${session.status} y tiene un pago hecho o en curso: su sesión de pago no se puede borrar.`,
      MedusaError.Codes.PAYMENT_SESSION_ALREADY_PAID,
    );
  }

  // Medusa borra la sesión de pago cuando el carrito cambia o cuando el comprador pide un
  // pago nuevo. Aquí se cancela la de UnoPago, para que nadie pague un monto viejo.
  async deletePayment(input: DeletePaymentInput): Promise<DeletePaymentOutput> {
    const session = await this.getCheckoutSession(input.data);
    switch (session.status) {
      case "OPEN":
        // Una sesión pagada en parte sigue OPEN, y cancelarla anula su orden: se trata como
        // una con un pago en curso.
        if (session.payments.length > 0) throw this.alreadyPaid(session);
        // Solo se cancela una sesión OPEN.
        await this.call("cancelar la sesión de checkout", () =>
          this.client().checkoutSessions.cancel(session.id),
        );
        break;
      case "PROCESSING":
      case "PAID":
        throw this.alreadyPaid(session);
      // EXPIRED, CANCELED o FAILED: no queda nada que cancelar.
    }
    return { data: input.data };
  }

  // Una sesión de checkout no cambia después de creada. Si el total es otro, hace falta una
  // sesión de pago nueva: Medusa la crea sola cuando cambia el carrito.
  async updatePayment(input: UpdatePaymentInput): Promise<UpdatePaymentOutput> {
    const session = await this.getCheckoutSession(input.data);
    if (session.subtotal !== new BigNumber(input.amount).numeric) {
      throw new MedusaError(
        MedusaError.Types.NOT_ALLOWED,
        "El monto de una sesión de checkout de UnoPago no se puede cambiar: crea una sesión de pago nueva.",
      );
    }
    return { data: this.sessionData(input.data, session) };
  }

  // UnoPago cobra al pagar: no hay nada que capturar después.
  async capturePayment(input: CapturePaymentInput): Promise<CapturePaymentOutput> {
    return { data: input.data };
  }

  // Medusa solo cancela un pago que no se ha capturado, y los de UnoPago llegan capturados.
  async cancelPayment(input: CancelPaymentInput): Promise<CancelPaymentOutput> {
    return { data: input.data };
  }

  // Este ejemplo no reembolsa. Reembolsa al comprador fuera de Medusa y registra allí el
  // reembolso a mano.
  async refundPayment(_input: RefundPaymentInput): Promise<RefundPaymentOutput> {
    throw new MedusaError(
      MedusaError.Types.NOT_ALLOWED,
      "Este ejemplo no reembolsa pagos de UnoPago desde Medusa.",
    );
  }

  // Medusa recibe los webhooks de UnoPago en /hooks/payment/unopago_unopago, responde 200 y
  // unos segundos después llama a este método con el cuerpo crudo y los headers. Lo que
  // devuelve le dice a Medusa qué hacer: con "captured", registra el pago y completa el
  // carrito si el comprador todavía no volvió al storefront.
  async getWebhookActionAndData(
    payload: ProviderWebhookPayload["payload"],
  ): Promise<WebhookActionResult> {
    const ignored: WebhookActionResult = { action: PaymentActions.NOT_SUPPORTED };

    const secret = this.options_.webhookSecret;
    if (!secret) {
      this.logger_.error(
        "Webhook de UnoPago sin verificar: falta la variable de entorno UNOPAGO_WEBHOOK_SECRET.",
      );
      return ignored;
    }

    // Verifica la firma sobre el cuerpo crudo, rechaza una entrega cuya hora está a más de
    // 300 segundos de la actual y devuelve el evento con tipos. Es la función de
    // documentacion.unopago.com/desarrolladores/checkout/sdk/webhooks.
    let event: ReturnType<typeof verifyCheckoutWebhookSignature>;
    try {
      event = verifyCheckoutWebhookSignature({
        payload: payload.rawData,
        header: String(payload.headers["webhook-signature"] ?? ""),
        secret,
      });
    } catch (error) {
      // Lanza InvalidWebhookSignatureError con una firma incorrecta, un header mal formado o
      // una hora vencida o del futuro; SyntaxError si el cuerpo no es JSON; y ZodError si no
      // tiene la forma de una entrega. Las tres se descartan igual, sin procesar el cuerpo.
      const errorName = error instanceof Error ? error.name : "error";
      this.logger_.warn(
        `Webhook de UnoPago descartado (${errorName}): la firma no coincide con UNOPAGO_WEBHOOK_SECRET, su hora está a más de 5 minutos de la actual o el cuerpo no es una entrega de UnoPago.`,
      );
      return ignored;
    }

    // Un tipo de evento que esta versión del SDK no conoce: se ignora, porque UnoPago puede
    // agregar eventos nuevos.
    if (!event.known) {
      this.logger_.info("Webhook de UnoPago de un tipo que esta versión del SDK no conoce: ignorado");
      return ignored;
    }

    // Medusa actúa según el tipo de evento, nunca según los campos de la sesión: una entrega
    // tardía puede traer la sesión ya en otro estado.
    switch (event.eventType) {
      case "checkout_session_paid":
      case "checkout_session_expired":
      case "checkout_session_canceled":
        break;
      default:
        // checkout_session_partially_paid y los settlement_* no cambian un pago de Medusa.
        this.logger_.info(`Webhook de UnoPago (${event.eventType}): ignorado`);
        return ignored;
    }

    // externalId es el id de la sesión de pago de Medusa: initiatePayment lo envió al crear
    // la sesión. Una sesión sin él no es de esta tienda.
    const session = event.data.checkoutSession;
    if (session.externalId === null) {
      this.logger_.info(`Webhook de UnoPago (${event.eventType}), sesión sin externalId: ignorado`);
      return ignored;
    }

    // subtotal es el total de los ítems, lo que Medusa pidió cobrar. total puede ser mayor:
    // suma el IVA de tu cuenta y los cargos de un pago, como el IGTF.
    const data = {
      session_id: session.externalId,
      amount: new BigNumber(session.subtotal),
    };

    if (event.eventType === "checkout_session_paid") {
      this.logger_.info(
        `Webhook de UnoPago (checkout_session_paid), sesión de pago ${data.session_id}: pagada`,
      );
      return { action: PaymentActions.SUCCESSFUL, data };
    }

    // La sesión venció o se canceló. Medusa no hace nada con esta acción: el carrito sigue
    // abierto y el comprador puede pedir un pago nuevo.
    this.logger_.info(
      `Webhook de UnoPago (${event.eventType}), sesión de pago ${data.session_id}: ya no se puede pagar`,
    );
    return { action: PaymentActions.CANCELED, data };
  }
}

export default UnoPagoProviderService;

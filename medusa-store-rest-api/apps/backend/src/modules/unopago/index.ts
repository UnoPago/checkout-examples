import { ModuleProvider, Modules } from "@medusajs/framework/utils";
import UnoPagoProviderService from "./service";

// Registra el servicio como un proveedor del módulo de pagos de Medusa.
export default ModuleProvider(Modules.PAYMENT, {
  services: [UnoPagoProviderService],
});

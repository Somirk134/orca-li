import { RuntimeConstructionServices } from './runtime-construction-services'

export abstract class RuntimeMailConstructionHooks extends RuntimeConstructionServices {
  abstract ensureStructuredAgentSessionHost(): Promise<void>
}

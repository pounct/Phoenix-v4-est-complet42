/**
 * Phoenix v4 - Phase 12: Capability Layer
 * 
 * THE FINAL PROPERTY 1: Cognitive Modularity
 * 
 * Key Principle:
 *   "Phoenix becomes a Cognitive Host, not just an agent.
 *    Capabilities can be loaded, unloaded, upgraded independently."
 * 
 * This layer enables:
 *   - Capability plug-in architecture
 *   - Dynamic loading/unloading
 *   - Capability-based task routing
 *   - Runtime extensibility
 */

// ============================================
// CAPABILITY BUILDER (THE ERGONOMIC LAYER)
// ============================================

export {
  createCapability,
  createAdvancedCapability,
  createCapabilities,
  extendCapability,
  type SimpleCapabilityDefinition,
  type SimpleCapabilityInput,
  type SimpleCapabilityOutput,
  type SimpleCapabilityEvaluation,
} from './capability_builder';

// ============================================
// TYPES
// ============================================

export type {
  CapabilityId,
  CapabilityDomain,
  DomainDependency,
  ModelRequirement,
  ToolRequirement,
  MemoryRequirement,
  CapabilityRequirements,
  CapabilityInput,
  CapabilityOutput,
  CapabilityEvaluation,
  CapabilityMetadata,
  CapabilityStatistics,
  PhoenixCapability,
  CapabilityState,
  CapabilityStatus,
  CapabilityRegistrationOptions,
  CapabilityRegistrationResult,
  CapabilitySelectionCriteria,
  CapabilitySelectionResult,
  CapabilitySource,
  CapabilityLoadResult,
  CapabilityExecutionContext,
  CapabilityExecutionPlan,
  CapabilityOrchestrationResult,
  CapabilityEventType,
  CapabilityEvent,
  CapabilityEventHandler,
  CapabilityHealthReport,
} from './capability_types';

export {
  parseCapabilityId,
  formatCapabilityId,
  DEFAULT_CAPABILITY_CONFIG,
  DOMAIN_DISPLAY_NAMES,
  STATE_DISPLAY_NAMES,
} from './capability_types';

// ============================================
// REGISTRY
// ============================================

export {
  CapabilityRegistry,
  getCapabilityRegistry,
  createCapabilityRegistry,
} from './capability_registry';

// ============================================
// LOADER
// ============================================

export {
  CapabilityLoader,
  getCapabilityLoader,
  createCapabilityLoader,
  loadCapability,
  getOrLoadCapability,
} from './capability_loader';

// ============================================
// BUILT-IN CAPABILITIES
// ============================================

export {
  ReasoningCapability,
  PlanningCapability,
  ResearchCapability,
  ToolingCapability,
  VerificationCapability,
  BUILTIN_CAPABILITIES,
  getBuiltinCapabilityNames,
  createBuiltinCapability,
  createAllBuiltinCapabilities,
} from './builtin_capabilities';

// ============================================
// CONVENIENCE FUNCTIONS
// ============================================

import { getCapabilityRegistry } from './capability_registry';
import { getCapabilityLoader } from './capability_loader';
import { BUILTIN_CAPABILITIES } from './builtin_capabilities';

/**
 * Initialize the capability layer with built-in capabilities
 */
export async function initializeCapabilityLayer(): Promise<{
  loaded: string[];
  errors: string[];
}> {
  const loader = getCapabilityLoader();
  
  // Register builtin factories
  loader.registerBuiltins(BUILTIN_CAPABILITIES);
  
  // Load all builtins
  const results = await loader.loadAllBuiltins();
  
  const loaded: string[] = [];
  const errors: string[] = [];
  
  for (const [id, result] of results) {
    if (result.success) {
      loaded.push(id);
    } else {
      errors.push(`${id}: ${result.error}`);
    }
  }
  
  return { loaded, errors };
}

/**
 * Get capability layer status
 */
export function getCapabilityLayerStatus(): {
  registry: {
    totalCapabilities: number;
    healthyCount: number;
    enabledCount: number;
  };
  loader: {
    cacheSize: number;
    hitRate: number;
  };
  capabilities: Array<{
    id: string;
    domain: string;
    healthy: boolean;
    enabled: boolean;
  }>;
} {
  const registry = getCapabilityRegistry();
  const loader = getCapabilityLoader();
  
  const regStats = registry.getStatistics();
  const loaderStats = loader.getStatistics();
  
  const capabilities = registry.getAll().map(cap => {
    const id = `${cap.id.namespace}:${cap.id.name}:${cap.id.version}`;
    const health = cap.healthCheck();
    return {
      id,
      domain: cap.domain,
      healthy: health.healthy,
      enabled: registry.isEnabled(id),
    };
  });
  
  return {
    registry: {
      totalCapabilities: regStats.currentRegistered,
      healthyCount: regStats.healthyCount,
      enabledCount: regStats.enabledCount,
    },
    loader: {
      cacheSize: loaderStats.cacheSize,
      hitRate: loaderStats.hitRate,
    },
    capabilities,
  };
}

/**
 * Quick capability check
 */
export function hasCapability(name: string): boolean {
  const registry = getCapabilityRegistry();
  const all = registry.getAll();
  return all.some(cap => cap.id.name === name);
}

/**
 * Get capabilities by domain
 */
export function getCapabilitiesByDomain(domain: string): ReturnType<typeof getCapabilityRegistry>['findByDomain'] {
  const registry = getCapabilityRegistry();
  return registry.findByDomain(domain as any);
}

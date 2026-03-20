/**
 * Phoenix v4 - Phase 12: Capability Layer Types
 * 
 * THE FINAL PROPERTY 1: Cognitive Modularity
 * 
 * Key Principle:
 *   "Phoenix becomes a Cognitive Host, not just an agent.
 *    Capabilities can be loaded, unloaded, upgraded independently."
 * 
 * This enables:
 *   - Phoenix for research → research capabilities
 *   - Phoenix for coding → coding capabilities  
 *   - Phoenix for automation → automation capabilities
 *   WITHOUT modifying the core.
 */

// ============================================
// CAPABILITY IDENTIFICATION
// ============================================

/**
 * Unique capability identifier
 */
export interface CapabilityId {
  /** Namespace (e.g., 'phoenix.builtin', 'user.custom') */
  namespace: string;
  /** Capability name (e.g., 'reasoning', 'planning') */
  name: string;
  /** Version (semver) */
  version: string;
}

/**
 * Parse capability ID string
 */
export function parseCapabilityId(id: string): CapabilityId {
  const parts = id.split(':');
  if (parts.length === 3) {
    return { namespace: parts[0], name: parts[1], version: parts[2] };
  }
  // Backward compatibility: just name
  return { namespace: 'phoenix.builtin', name: id, version: '1.0.0' };
}

/**
 * Format capability ID to string
 */
export function formatCapabilityId(id: CapabilityId): string {
  return `${id.namespace}:${id.name}:${id.version}`;
}

// ============================================
// CAPABILITY DOMAIN
// ============================================

/**
 * Domain categories for capabilities
 */
export type CapabilityDomain =
  | 'reasoning'     // Thinking, analysis, inference
  | 'planning'      // Goal decomposition, task planning
  | 'execution'     // Tool execution, action taking
  | 'memory'        // Storage, retrieval, context
  | 'research'      // Information gathering, search
  | 'verification'  // Quality checking, validation
  | 'communication' // Interaction, reporting
  | 'automation'    // Workflow, batch processing
  | 'creative'      // Generation, synthesis
  | 'analysis'      // Data processing, insights
  | 'custom';       // User-defined domains

/**
 * Domain dependencies
 */
export interface DomainDependency {
  /** Required domain */
  domain: CapabilityDomain;
  /** Minimum version required */
  minVersion?: string;
  /** Is this dependency optional? */
  optional: boolean;
}

// ============================================
// CAPABILITY REQUIREMENTS
// ============================================

/**
 * Model requirements for a capability
 */
export interface ModelRequirement {
  /** Required model types (fast, reasoning, long_context, etc.) */
  modelTypes: string[];
  /** Minimum context window */
  minContextTokens?: number;
  /** Requires specific capabilities (vision, code, etc.) */
  capabilities?: string[];
  /** Fallback acceptable? */
  allowFallback: boolean;
}

/**
 * Tool requirements for a capability
 */
export interface ToolRequirement {
  /** Required tool names */
  required: string[];
  /** Optional tool names */
  optional: string[];
  /** Tool configuration */
  config?: Record<string, unknown>;
}

/**
 * Memory requirements for a capability
 */
export interface MemoryRequirement {
  /** Requires working memory slots */
  workingMemorySlots?: number;
  /** Requires short-term memory */
  shortTermMemory?: boolean;
  /** Requires long-term memory */
  longTermMemory?: boolean;
  /** Requires episodic memory */
  episodicMemory?: boolean;
}

/**
 * Complete requirements specification
 */
export interface CapabilityRequirements {
  /** Model requirements */
  models: ModelRequirement;
  /** Tool requirements */
  tools: ToolRequirement;
  /** Memory requirements */
  memory: MemoryRequirement;
  /** Other capability dependencies */
  capabilities: string[];
  /** Domain dependencies */
  domains: DomainDependency[];
}

// ============================================
// CAPABILITY CONTRACT
// ============================================

/**
 * Input to a capability
 */
export interface CapabilityInput {
  /** The goal or objective */
  goal: string;
  /** Context information */
  context: Record<string, unknown>;
  /** Constraints */
  constraints?: Record<string, unknown>;
  /** Priority override */
  priority?: 'low' | 'medium' | 'high' | 'critical';
  /** Timeout in milliseconds */
  timeout?: number;
}

/**
 * Output from a capability
 */
export interface CapabilityOutput {
  /** Whether execution was successful */
  success: boolean;
  /** The result data */
  result: unknown;
  /** Quality score (0-1) */
  quality: number;
  /** Confidence in the result (0-1) */
  confidence: number;
  /** Execution time in milliseconds */
  executionTimeMs: number;
  /** Resources used */
  resources: {
    tokens: number;
    toolCalls: number;
    memoryUsed: number;
  };
  /** Warnings or notes */
  warnings?: string[];
  /** Follow-up suggestions */
  followups?: string[];
}

/**
 * Capability evaluation result
 */
export interface CapabilityEvaluation {
  /** Can this capability handle the input? */
  canHandle: boolean;
  /** Confidence in handling (0-1) */
  confidence: number;
  /** Estimated resource cost */
  estimatedCost: {
    tokens: number;
    time: number;
    memory: number;
  };
  /** Reason for rejection if canHandle is false */
  rejectionReason?: string;
  /** Alternative capabilities that might be better */
  alternatives?: string[];
}

/**
 * Capability metadata
 */
export interface CapabilityMetadata {
  /** Human-readable name */
  displayName: string;
  /** Description of what this capability does */
  description: string;
  /** Keywords for search */
  keywords: string[];
  /** Author information */
  author?: string;
  /** License */
  license?: string;
  /** Documentation URL */
  documentation?: string;
  /** Examples of usage */
  examples?: Array<{
    input: CapabilityInput;
    description: string;
  }>;
}

/**
 * Capability statistics
 */
export interface CapabilityStatistics {
  /** Total executions */
  totalExecutions: number;
  /** Successful executions */
  successfulExecutions: number;
  /** Average execution time */
  avgExecutionTimeMs: number;
  /** Average quality score */
  avgQuality: number;
  /** Average confidence */
  avgConfidence: number;
  /** Total tokens used */
  totalTokens: number;
  /** Last execution timestamp */
  lastExecution?: Date;
  /** Error count */
  errorCount: number;
  /** Error rate */
  errorRate: number;
}

// ============================================
// CAPABILITY INTERFACE (THE CONTRACT)
// ============================================

/**
 * The main capability interface
 * 
 * This is what every capability must implement.
 * It defines the contract between Phoenix core and capabilities.
 */
export interface PhoenixCapability {
  // ============================================
  // IDENTIFICATION
  // ============================================
  
  /** Unique capability identifier */
  readonly id: CapabilityId;
  
  /** Capability domain */
  readonly domain: CapabilityDomain;
  
  /** Capability metadata */
  readonly metadata: CapabilityMetadata;
  
  // ============================================
  // REQUIREMENTS
  // ============================================
  
  /** Get requirements for this capability */
  getRequirements(): CapabilityRequirements;
  
  /** Check if requirements are satisfied */
  checkRequirementsSatisfied(): {
    satisfied: boolean;
    missing: string[];
    warnings: string[];
  };
  
  // ============================================
  // EXECUTION CONTRACT
  // ============================================
  
  /**
   * Evaluate if this capability can handle the input
   * DETERMINISTIC - same input = same result
   */
  evaluate(input: CapabilityInput): Promise<CapabilityEvaluation>;
  
  /**
   * Execute the capability
   */
  execute(input: CapabilityInput): Promise<CapabilityOutput>;
  
  // ============================================
  // LIFECYCLE
  // ============================================
  
  /** Called when capability is loaded */
  onLoad?(): Promise<void>;
  
  /** Called when capability is unloaded */
  onUnload?(): Promise<void>;
  
  /** Called when capability is upgraded */
  onUpgrade?(fromVersion: string): Promise<void>;
  
  // ============================================
  // OBSERVABILITY
  // ============================================
  
  /** Get capability statistics */
  getStatistics(): CapabilityStatistics;
  
  /** Reset statistics */
  resetStatistics(): void;
  
  /** Health check */
  healthCheck(): {
    healthy: boolean;
    issues: string[];
    lastCheck: Date;
  };
}

// ============================================
// CAPABILITY STATE
// ============================================

/**
 * Capability lifecycle state
 */
export type CapabilityState =
  | 'unloaded'    // Not loaded
  | 'loading'     // Currently loading
  | 'loaded'      // Loaded and ready
  | 'active'      // Currently executing
  | 'error'       // In error state
  | 'disabled';   // Manually disabled

/**
 * Capability status information
 */
export interface CapabilityStatus {
  /** Capability ID */
  id: string;
  /** Current state */
  state: CapabilityState;
  /** Is enabled */
  enabled: boolean;
  /** Last state change */
  lastStateChange: Date;
  /** Error message if in error state */
  errorMessage?: string;
  /** Statistics snapshot */
  statistics: CapabilityStatistics;
  /** Health check result */
  health: {
    healthy: boolean;
    issues: string[];
  };
}

// ============================================
// CAPABILITY REGISTRY TYPES
// ============================================

/**
 * Capability registration options
 */
export interface CapabilityRegistrationOptions {
  /** Override enabled state */
  enabled?: boolean;
  /** Priority in selection (higher = more likely) */
  priority?: number;
  /** Tags for categorization */
  tags?: string[];
  /** Custom configuration */
  config?: Record<string, unknown>;
}

/**
 * Capability registration result
 */
export interface CapabilityRegistrationResult {
  /** Was registration successful */
  success: boolean;
  /** Capability ID */
  id: string;
  /** Any warnings during registration */
  warnings: string[];
  /** Missing requirements */
  missingRequirements: string[];
  /** Error message if failed */
  error?: string;
}

/**
 * Capability selection criteria
 */
export interface CapabilitySelectionCriteria {
  /** Filter by domain */
  domain?: CapabilityDomain;
  /** Filter by keywords */
  keywords?: string[];
  /** Filter by state */
  state?: CapabilityState;
  /** Only enabled capabilities */
  enabledOnly?: boolean;
  /** Only healthy capabilities */
  healthyOnly?: boolean;
  /** Custom filter function */
  filter?: (capability: PhoenixCapability) => boolean;
}

/**
 * Capability selection result
 */
export interface CapabilitySelectionResult {
  /** Selected capability */
  capability: PhoenixCapability;
  /** Selection score */
  score: number;
  /** Selection confidence */
  confidence: number;
  /** Reason for selection */
  reason: string;
  /** Alternatives considered */
  alternatives: Array<{
    id: string;
    score: number;
    reason: string;
  }>;
}

// ============================================
// CAPABILITY LOADER TYPES
// ============================================

/**
 * Capability source (where to load from)
 */
export interface CapabilitySource {
  /** Source type */
  type: 'builtin' | 'module' | 'url' | 'inline';
  /** Source location */
  location: string;
  /** Configuration */
  config?: Record<string, unknown>;
}

/**
 * Capability load result
 */
export interface CapabilityLoadResult {
  /** Was loading successful */
  success: boolean;
  /** Loaded capability */
  capability?: PhoenixCapability;
  /** Warnings during load */
  warnings: string[];
  /** Error message if failed */
  error?: string;
  /** Load time in milliseconds */
  loadTimeMs: number;
}

// ============================================
// CAPABILITY ORCHESTRATION
// ============================================

/**
 * Capability execution context
 */
export interface CapabilityExecutionContext {
  /** Execution ID */
  executionId: string;
  /** Parent execution ID (if nested) */
  parentExecutionId?: string;
  /** Goal being processed */
  goal: string;
  /** All loaded capabilities */
  loadedCapabilities: Map<string, PhoenixCapability>;
  /** Shared memory for this execution */
  sharedMemory: Map<string, unknown>;
  /** Start time */
  startTime: Date;
  /** Timeout */
  timeout?: number;
}

/**
 * Multi-capability execution plan
 */
export interface CapabilityExecutionPlan {
  /** Plan ID */
  id: string;
  /** Capability sequence */
  sequence: Array<{
    capabilityId: string;
    input: CapabilityInput;
    dependsOn: string[];
  }>;
  /** Parallel groups */
  parallelGroups: string[][];
  /** Estimated total time */
  estimatedTimeMs: number;
  /** Estimated total tokens */
  estimatedTokens: number;
}

/**
 * Capability orchestration result
 */
export interface CapabilityOrchestrationResult {
  /** Was orchestration successful */
  success: boolean;
  /** Results from each capability */
  results: Map<string, CapabilityOutput>;
  /** Total execution time */
  totalTimeMs: number;
  /** Total tokens used */
  totalTokens: number;
  /** Capabilities used */
  capabilitiesUsed: string[];
  /** Errors encountered */
  errors: Array<{
    capabilityId: string;
    error: string;
    phase: 'evaluation' | 'execution' | 'postprocessing';
  }>;
}

// ============================================
// CAPABILITY EVENT SYSTEM
// ============================================

/**
 * Capability event types
 */
export type CapabilityEventType =
  | 'registered'
  | 'unregistered'
  | 'loaded'
  | 'unloaded'
  | 'enabled'
  | 'disabled'
  | 'executing'
  | 'executed'
  | 'error'
  | 'upgraded';

/**
 * Capability event
 */
export interface CapabilityEvent {
  /** Event type */
  type: CapabilityEventType;
  /** Capability ID */
  capabilityId: string;
  /** Timestamp */
  timestamp: Date;
  /** Event data */
  data?: Record<string, unknown>;
  /** Error if applicable */
  error?: Error;
}

/**
 * Capability event handler
 */
export type CapabilityEventHandler = (event: CapabilityEvent) => void | Promise<void>;

// ============================================
// CAPABILITY HEALTH REPORT
// ============================================

/**
 * Health report for all capabilities
 */
export interface CapabilityHealthReport {
  /** Overall health status */
  healthy: boolean;
  /** Health by domain */
  byDomain: Map<CapabilityDomain, {
    healthy: boolean;
    capabilities: string[];
    issues: string[];
  }>;
  /** Individual capability health */
  capabilities: Map<string, {
    healthy: boolean;
    issues: string[];
    lastCheck: Date;
  }>;
  /** Recommendations */
  recommendations: string[];
  /** Timestamp */
  timestamp: Date;
}

// ============================================
// CONSTANTS
// ============================================

/**
 * Default capability configuration
 */
export const DEFAULT_CAPABILITY_CONFIG = {
  /** Maximum capabilities loaded simultaneously */
  maxLoaded: 20,
  /** Default execution timeout (5 minutes) */
  defaultTimeout: 300000,
  /** Maximum execution retries */
  maxRetries: 3,
  /** Capability cache TTL (1 hour) */
  cacheTtl: 3600000,
  /** Health check interval (5 minutes) */
  healthCheckInterval: 300000,
} as const;

/**
 * Capability domain display names
 */
export const DOMAIN_DISPLAY_NAMES: Record<CapabilityDomain, string> = {
  reasoning: 'Reasoning',
  planning: 'Planning',
  execution: 'Execution',
  memory: 'Memory',
  research: 'Research',
  verification: 'Verification',
  communication: 'Communication',
  automation: 'Automation',
  creative: 'Creative',
  analysis: 'Analysis',
  custom: 'Custom',
};

/**
 * Capability state display names
 */
export const STATE_DISPLAY_NAMES: Record<CapabilityState, string> = {
  unloaded: 'Unloaded',
  loading: 'Loading',
  loaded: 'Ready',
  active: 'Active',
  error: 'Error',
  disabled: 'Disabled',
};

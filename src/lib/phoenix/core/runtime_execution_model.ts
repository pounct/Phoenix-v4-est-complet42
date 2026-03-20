/**
 * Phoenix v4 - RC-6: Minimal Runtime Core
 * 
 * THE SMALLEST KERNEL THAT GUARANTEES ALL INVARIANTS
 * 
 * Architect's Insight:
 *   "The best runtimes don't start with a big architecture.
 *    They start with the smallest kernel impossible to break."
 * 
 * Core Philosophy:
 *   - Agents define WHAT
 *   - Runtime controls HOW
 *   - Policies control BEHAVIOR
 *   - Scheduler controls WHEN
 *   - Isolation controls SAFETY
 *   - Telemetry controls AWARENESS
 * 
 * Phoenix Runtime Laws (10 things Phoenix MUST NEVER allow):
 *   1. Agent infinite loop → runtime freeze
 *   2. Capability crash → runtime crash
 *   3. Memory grows → infinite
 *   4. Retry → explosion
 *   5. Agent → starvation
 *   6. State corruption → propagation
 *   7. Execution → bypass safeguards
 *   8. Progress → undefined
 *   9. Isolation → violation
 *   10. Observability → blind
 */

// ============================================
// PHOENIX EXECUTION LIFECYCLE (The Backbone)
// ============================================

/**
 * Execution Lifecycle States
 * 
 * This is the backbone of the runtime.
 * Every execution follows this exact state machine.
 */
export type ExecutionLifecycleState =
  | 'CREATED'      // Execution object created
  | 'VALIDATED'    // Execution definition validated
  | 'READY'        // Ready to be scheduled
  | 'SCHEDULED'    // Queued for execution
  | 'RUNNING'      // Currently executing
  | 'WAITING'      // Waiting for capability/timeout
  | 'RETRYING'     // Retrying after failure
  | 'COMPLETED'    // Successfully completed
  | 'FAILED'       // Failed (non-recoverable)
  | 'TERMINATED'   // Forcefully terminated
  | 'CLEANED';     // Resources cleaned up

/**
 * Execution State Transitions (Immutable Rules)
 * 
 * Valid transitions only:
 */
export const VALID_TRANSITIONS: Record<ExecutionLifecycleState, ExecutionLifecycleState[]> = {
  'CREATED':     ['VALIDATED', 'FAILED'],
  'VALIDATED':   ['READY', 'FAILED'],
  'READY':       ['SCHEDULED', 'FAILED', 'TERMINATED'],
  'SCHEDULED':   ['RUNNING', 'TERMINATED'],
  'RUNNING':     ['WAITING', 'RETRYING', 'COMPLETED', 'FAILED', 'TERMINATED'],
  'WAITING':     ['RUNNING', 'RETRYING', 'FAILED', 'TERMINATED'],
  'RETRYING':    ['RUNNING', 'WAITING', 'FAILED', 'TERMINATED'],
  'COMPLETED':   ['CLEANED'],
  'FAILED':      ['CLEANED'],
  'TERMINATED':  ['CLEANED'],
  'CLEANED':     [], // Terminal state
};

/**
 * Check if a transition is valid
 */
export function isValidTransition(
  from: ExecutionLifecycleState,
  to: ExecutionLifecycleState
): boolean {
  return VALID_TRANSITIONS[from]?.includes(to) ?? false;
}

/**
 * Check if state is terminal
 */
export function isTerminalState(state: ExecutionLifecycleState): boolean {
  return state === 'CLEANED';
}

/**
 * Check if state is active (consuming resources)
 */
export function isActiveState(state: ExecutionLifecycleState): boolean {
  return ['RUNNING', 'WAITING', 'RETRYING'].includes(state);
}

// ============================================
// PHOENIX RUNTIME LAWS
// ============================================

/**
 * The 10 Runtime Laws of Phoenix
 * 
 * These define what Phoenix MUST NEVER allow.
 * Every component must enforce these laws.
 */
export const PHOENIX_RUNTIME_LAWS = {
  /**
   * Law 1: No infinite loops may freeze the runtime
   */
  NO_INFINITE_LOOP: {
    id: 1,
    name: 'No Infinite Loop',
    description: 'Agent infinite loop must never freeze runtime',
    enforcement: 'ProgressTracker + ExecutionController timeout',
  },

  /**
   * Law 2: Capability crash must be contained
   */
  NO_CRASH_PROPAGATION: {
    id: 2,
    name: 'No Crash Propagation',
    description: 'Capability crash must never crash runtime',
    enforcement: 'CapabilitySandbox + error boundaries',
  },

  /**
   * Law 3: Memory must be bounded
   */
  NO_UNBOUNDED_MEMORY: {
    id: 3,
    name: 'No Unbounded Memory',
    description: 'Memory must never grow infinitely',
    enforcement: 'BudgetEnforcer + MemoryGovernance',
  },

  /**
   * Law 4: Retries must be limited
   */
  NO_RETRY_EXPLOSION: {
    id: 4,
    name: 'No Retry Explosion',
    description: 'Retry count must have hard limits',
    enforcement: 'BudgetEnforcer + RetryPolicy',
  },

  /**
   * Law 5: No agent starvation
   */
  NO_STARVATION: {
    id: 5,
    name: 'No Agent Starvation',
    description: 'Every agent must get execution opportunity',
    enforcement: 'FairnessManager + Scheduler',
  },

  /**
   * Law 6: State corruption must be contained
   */
  NO_STATE_CORRUPTION: {
    id: 6,
    name: 'No State Corruption Propagation',
    description: 'State corruption must not propagate across executions',
    enforcement: 'ExecutionDomain + StateIsolation',
  },

  /**
   * Law 7: Safeguards must be enforced
   */
  NO_SAFEGUARD_BYPASS: {
    id: 7,
    name: 'No Safeguard Bypass',
    description: 'No execution may bypass runtime safeguards',
    enforcement: 'ExecutionController + Policy enforcement',
  },

  /**
   * Law 8: Progress must be measurable
   */
  NO_UNDEFINED_PROGRESS: {
    id: 8,
    name: 'Progress Must Be Defined',
    description: 'Execution must progress or terminate',
    enforcement: 'ProgressTracker + progress invariant',
  },

  /**
   * Law 9: Isolation must be enforced
   */
  NO_ISOLATION_VIOLATION: {
    id: 9,
    name: 'No Isolation Violation',
    description: 'Execution domains must remain isolated',
    enforcement: 'ExecutionDomain + FaultBoundaries',
  },

  /**
   * Law 10: Runtime must be observable
   */
  NO_BLIND_EXECUTION: {
    id: 10,
    name: 'No Blind Execution',
    description: 'Runtime must always know its state',
    enforcement: 'RuntimeTelemetry + Metrics',
  },
} as const;

// ============================================
// CORE OBJECT 1: EXECUTION
// ============================================

/**
 * Execution - The Central Runtime Object
 * 
 * Everything revolves around Execution, not Agent.
 * Agent = blueprint
 * Execution = runtime reality
 */
export interface Execution {
  // Identity
  readonly id: string;
  readonly createdAt: number;

  // Definition
  agentDefinition: AgentDefinition;

  // Runtime State
  lifecycleState: ExecutionLifecycleState;
  context: ExecutionContext;
  domain: ExecutionDomain | null;
  budget: ExecutionBudget;
  policies: ExecutionPolicies;

  // Tracking
  progressState: ProgressState;
  trace: ExecutionTrace;
  metrics: ExecutionMetrics;

  // Control
  controller: ExecutionController | null;
  failure: ExecutionFailure | null;
}

/**
 * Agent Definition (Blueprint)
 */
export interface AgentDefinition {
  id: string;
  type: string;
  goal: string;
  capabilities: string[];
  config: Record<string, unknown>;
}

/**
 * Execution Trace
 */
export interface ExecutionTrace {
  entries: TraceEntry[];
  maxSize: number;
  currentSize: number;
}

export interface TraceEntry {
  timestamp: number;
  phase: string;
  action: string;
  result?: unknown;
  error?: string;
}

/**
 * Execution Metrics
 */
export interface ExecutionMetrics {
  startTime: number;
  endTime: number | null;
  duration: number;
  retryCount: number;
  capabilityCalls: number;
  memoryPeak: number;
  stateTransitions: number;
}

// ============================================
// CORE OBJECT 2: EXECUTION CONTEXT
// ============================================

/**
 * Execution Context - Isolated State
 * 
 * Never shared globally. Always execution-scoped.
 */
export interface ExecutionContext {
  // Goal
  goal: string;

  // Task State
  tasks: TaskState[];
  currentTask: TaskState | null;

  // Cognitive State
  memory: Record<string, unknown>;
  decisions: Decision[];
  plan: PlanState | null;

  // Results
  results: ExecutionResult[];
  intermediateState: Record<string, unknown>;

  // Isolation marker
  readonly executionId: string;
  readonly isolated: boolean;
}

export interface TaskState {
  id: string;
  status: 'pending' | 'running' | 'completed' | 'failed' | 'skipped';
  attempts: number;
  result?: unknown;
  error?: string;
}

export interface Decision {
  id: string;
  type: string;
  choice: string;
  reasoning?: string;
  timestamp: number;
}

export interface PlanState {
  id: string;
  tasks: string[];
  currentIndex: number;
  adaptations: number;
}

export interface ExecutionResult {
  taskId: string;
  success: boolean;
  output?: unknown;
  error?: string;
  duration: number;
}

// ============================================
// CORE OBJECT 3: EXECUTION DOMAIN
// ============================================

/**
 * Execution Domain - Isolation Boundary
 * 
 * Provides fault containment and state isolation.
 */
export interface ExecutionDomain {
  readonly executionId: string;

  // Isolated resources
  isolatedState: Record<string, unknown>;
  isolatedTrace: TraceEntry[];
  isolatedCapabilities: Set<string>;

  // Fault boundary
  faultBoundary: FaultBoundary;

  // Status
  active: boolean;
  healthy: boolean;
}

/**
 * Fault Boundary
 */
export interface FaultBoundary {
  failures: ExecutionFailure[];
  recoveryAttempts: number;
  maxRecoveryAttempts: number;
  lastFailure: ExecutionFailure | null;
}

/**
 * Execution Failure
 */
export interface ExecutionFailure {
  type: 'capability' | 'timeout' | 'budget' | 'logic' | 'external';
  message: string;
  timestamp: number;
  recoverable: boolean;
  recoveryStrategy?: 'retry' | 'alternative' | 'skip' | 'terminate';
  context?: Record<string, unknown>;
}

// ============================================
// CORE OBJECT 4: EXECUTION BUDGET
// ============================================

/**
 * Execution Budget - Resource Limits
 */
export interface ExecutionBudget {
  // Limits
  maxExecutionTimeMs: number;
  maxMemoryBytes: number;
  maxRetries: number;
  maxSteps: number;
  maxTraceSize: number;
  maxCapabilityCalls: number;

  // Usage
  usedTimeMs: number;
  usedMemoryBytes: number;
  usedRetries: number;
  usedSteps: number;
  usedTraceSize: number;
  usedCapabilityCalls: number;
}

/**
 * Create default execution budget
 */
export function createDefaultExecutionBudget(): ExecutionBudget {
  return {
    maxExecutionTimeMs: 30000,
    maxMemoryBytes: 100 * 1024 * 1024, // 100MB
    maxRetries: 10,
    maxSteps: 1000,
    maxTraceSize: 500 * 1024, // 500KB
    maxCapabilityCalls: 100,

    usedTimeMs: 0,
    usedMemoryBytes: 0,
    usedRetries: 0,
    usedSteps: 0,
    usedTraceSize: 0,
    usedCapabilityCalls: 0,
  };
}

/**
 * Check if budget is exceeded
 */
export function isBudgetExceeded(budget: ExecutionBudget): {
  exceeded: boolean;
  reasons: string[];
} {
  const reasons: string[] = [];

  if (budget.usedTimeMs >= budget.maxExecutionTimeMs) {
    reasons.push(`Time budget exceeded: ${budget.usedTimeMs}ms >= ${budget.maxExecutionTimeMs}ms`);
  }

  if (budget.usedMemoryBytes >= budget.maxMemoryBytes) {
    reasons.push(`Memory budget exceeded`);
  }

  if (budget.usedRetries >= budget.maxRetries) {
    reasons.push(`Retry budget exceeded: ${budget.usedRetries} >= ${budget.maxRetries}`);
  }

  if (budget.usedSteps >= budget.maxSteps) {
    reasons.push(`Step budget exceeded: ${budget.usedSteps} >= ${budget.maxSteps}`);
  }

  if (budget.usedCapabilityCalls >= budget.maxCapabilityCalls) {
    reasons.push(`Capability call budget exceeded`);
  }

  return {
    exceeded: reasons.length > 0,
    reasons,
  };
}

// ============================================
// CORE OBJECT 5: EXECUTION POLICIES
// ============================================

/**
 * Execution Policies - Configurable Behavior
 * 
 * Enables extensibility without modifying core.
 */
export interface ExecutionPolicies {
  retry: RetryPolicy;
  scheduling: SchedulingPolicy;
  timeout: TimeoutPolicy;
  failure: FailurePolicy;
  isolation: IsolationPolicy;
  progress: ProgressPolicy;
}

/**
 * Retry Policy
 */
export interface RetryPolicy {
  maxRetries: number;
  backoffMs: number;
  backoffMultiplier: number;
  maxBackoffMs: number;
  retryableErrors: string[];
}

/**
 * Scheduling Policy
 */
export interface SchedulingPolicy {
  priority: 'low' | 'normal' | 'high' | 'critical';
  queue: 'default' | 'priority' | 'deadline';
  deadline?: number;
}

/**
 * Timeout Policy
 */
export interface TimeoutPolicy {
  executionTimeoutMs: number;
  capabilityTimeoutMs: number;
  stepTimeoutMs: number;
}

/**
 * Failure Policy
 */
export interface FailurePolicy {
  onFailure: 'retry' | 'skip' | 'terminate' | 'alternative';
  maxConsecutiveFailures: number;
  recoveryStrategy: 'automatic' | 'manual' | 'none';
}

/**
 * Isolation Policy
 */
export interface IsolationPolicy {
  isolateState: boolean;
  isolateMemory: boolean;
  isolateCapabilities: boolean;
  faultBoundaryEnabled: boolean;
}

/**
 * Progress Policy
 */
export interface ProgressPolicy {
  progressCheckIntervalMs: number;
  maxNoProgressCycles: number;
  progressThreshold: number;
}

/**
 * Create default execution policies
 */
export function createDefaultExecutionPolicies(): ExecutionPolicies {
  return {
    retry: {
      maxRetries: 3,
      backoffMs: 100,
      backoffMultiplier: 2,
      maxBackoffMs: 5000,
      retryableErrors: ['timeout', 'temporary'],
    },
    scheduling: {
      priority: 'normal',
      queue: 'default',
    },
    timeout: {
      executionTimeoutMs: 30000,
      capabilityTimeoutMs: 5000,
      stepTimeoutMs: 10000,
    },
    failure: {
      onFailure: 'retry',
      maxConsecutiveFailures: 5,
      recoveryStrategy: 'automatic',
    },
    isolation: {
      isolateState: true,
      isolateMemory: true,
      isolateCapabilities: false,
      faultBoundaryEnabled: true,
    },
    progress: {
      progressCheckIntervalMs: 1000,
      maxNoProgressCycles: 10,
      progressThreshold: 0.01,
    },
  };
}

// ============================================
// PROGRESS STATE
// ============================================

/**
 * Progress State - Tracks execution progress
 */
export interface ProgressState {
  // State fingerprinting (for loop detection)
  stateFingerprints: string[];
  maxFingerprints: number;

  // Progress metrics
  lastProgressTime: number;
  noProgressCycles: number;
  totalProgress: number;

  // Decision tracking
  decisionHashes: string[];
  repeatedDecisions: number;

  // Status
  isStagnant: boolean;
  isLooping: boolean;
}

/**
 * Create default progress state
 */
export function createDefaultProgressState(): ProgressState {
  return {
    stateFingerprints: [],
    maxFingerprints: 100,
    lastProgressTime: Date.now(),
    noProgressCycles: 0,
    totalProgress: 0,
    decisionHashes: [],
    repeatedDecisions: 0,
    isStagnant: false,
    isLooping: false,
  };
}

/**
 * Generate state fingerprint for loop detection
 */
export function generateStateFingerprint(context: ExecutionContext): string {
  // Create a hash of key state elements
  const stateKey = {
    taskCount: context.tasks.length,
    completedTasks: context.tasks.filter(t => t.status === 'completed').length,
    currentTaskId: context.currentTask?.id || null,
    memoryKeys: Object.keys(context.memory).sort(),
  };
  return JSON.stringify(stateKey);
}

// ============================================
// RUNTIME INVARIANT CHECKS
// ============================================

/**
 * Check all runtime invariants for an execution
 */
export function checkRuntimeInvariants(execution: Execution): {
  valid: boolean;
  violations: string[];
} {
  const violations: string[] = [];

  // Law 1: No infinite loop (check for looping)
  if (execution.progressState.isLooping) {
    violations.push(`Law 1 violated: Infinite loop detected`);
  }

  // Law 3: No unbounded memory
  const budgetCheck = isBudgetExceeded(execution.budget);
  if (budgetCheck.exceeded) {
    violations.push(`Law 3 violated: ${budgetCheck.reasons.join(', ')}`);
  }

  // Law 4: No retry explosion
  if (execution.budget.usedRetries > execution.budget.maxRetries) {
    violations.push(`Law 4 violated: Retry explosion (${execution.budget.usedRetries} retries)`);
  }

  // Law 8: Progress must be defined
  if (execution.progressState.noProgressCycles > 10) {
    violations.push(`Law 8 violated: No progress for ${execution.progressState.noProgressCycles} cycles`);
  }

  // Law 9: Isolation must be enforced
  if (!execution.context.isolated && execution.policies.isolation.isolateState) {
    violations.push(`Law 9 violated: Execution context not isolated`);
  }

  return {
    valid: violations.length === 0,
    violations,
  };
}

// ============================================
// EXECUTION FACTORY
// ============================================

/**
 * Create a new execution
 */
export function createExecution(
  agentDefinition: AgentDefinition,
  policies?: Partial<ExecutionPolicies>
): Execution {
  const id = `exec-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;

  return {
    id,
    createdAt: Date.now(),
    agentDefinition,
    lifecycleState: 'CREATED',
    context: {
      goal: agentDefinition.goal,
      tasks: [],
      currentTask: null,
      memory: {},
      decisions: [],
      plan: null,
      results: [],
      intermediateState: {},
      executionId: id,
      isolated: true,
    },
    domain: null,
    budget: createDefaultExecutionBudget(),
    policies: { ...createDefaultExecutionPolicies(), ...policies },
    progressState: createDefaultProgressState(),
    trace: {
      entries: [],
      maxSize: 500 * 1024,
      currentSize: 0,
    },
    metrics: {
      startTime: 0,
      endTime: null,
      duration: 0,
      retryCount: 0,
      capabilityCalls: 0,
      memoryPeak: 0,
      stateTransitions: 0,
    },
    controller: null,
    failure: null,
  };
}

/**
 * Transition execution to new state
 */
export function transitionExecution(
  execution: Execution,
  newState: ExecutionLifecycleState
): {
  success: boolean;
  execution: Execution;
  error?: string;
} {
  if (!isValidTransition(execution.lifecycleState, newState)) {
    return {
      success: false,
      execution,
      error: `Invalid transition: ${execution.lifecycleState} → ${newState}`,
    };
  }

  return {
    success: true,
    execution: {
      ...execution,
      lifecycleState: newState,
      metrics: {
        ...execution.metrics,
        stateTransitions: execution.metrics.stateTransitions + 1,
      },
    },
  };
}

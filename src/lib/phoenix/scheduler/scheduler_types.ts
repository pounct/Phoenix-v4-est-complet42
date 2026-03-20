/**
 * Phoenix v4 - RC-7: Scheduler Types
 * 
 * THE EXECUTION INTELLIGENCE LAYER
 * 
 * Scheduler guarantees 4 properties:
 *   1. Safety      → respect budgets
 *   2. Fairness    → no starvation
 *   3. Efficiency  → max throughput
 *   4. Stability   → avoid overload
 * 
 * Architecture:
 *   Execution Kernel (RC-6)
 *           ↑
 *   Runtime Control Layer
 *           ↑
 *   RC-7 Scheduler   ← THIS MODULE
 *           ↑
 *   Agents / SDK
 */

// ============================================
// EXECUTION PRIORITY
// ============================================

/**
 * Execution priority levels
 * 
 * Higher priority = scheduled first
 */
export type ExecutionPriority = 'LOW' | 'NORMAL' | 'HIGH' | 'CRITICAL';

/**
 * Priority weights for scoring
 */
export const PRIORITY_WEIGHTS: Record<ExecutionPriority, number> = {
  CRITICAL: 100,
  HIGH: 75,
  NORMAL: 50,
  LOW: 25,
};

/**
 * Default priority for new executions
 */
export const DEFAULT_PRIORITY: ExecutionPriority = 'NORMAL';

// ============================================
// SCHEDULING POLICIES
// ============================================

/**
 * Fairness policy configuration
 */
export interface FairnessPolicy {
  /** Enable round-robin scheduling per agent */
  enabled: boolean;
  
  /** Max executions per agent before rotation */
  maxPerAgent: number;
  
  /** Enable aging to prevent starvation */
  agingEnabled: boolean;
  
  /** Time threshold before priority boost (ms) */
  agingThresholdMs: number;
  
  /** Priority boost amount per aging cycle */
  agingBoostAmount: number;
}

/**
 * Priority policy configuration
 */
export interface PriorityPolicy {
  /** Enable priority scheduling */
  enabled: boolean;
  
  /** Priority boost on retry */
  retryBoost: boolean;
  
  /** Max priority level for boosting */
  maxBoostLevel: ExecutionPriority;
}

/**
 * Retry policy for scheduler
 */
export interface SchedulerRetryPolicy {
  /** Base delay for retries (ms) */
  baseDelayMs: number;
  
  /** Backoff multiplier */
  backoffMultiplier: number;
  
  /** Max delay for retries (ms) */
  maxDelayMs: number;
  
  /** Jitter to prevent thundering herd (0-1) */
  jitterFactor: number;
  
  /** Max retries before giving up */
  maxRetries: number;
}

/**
 * Budget policy for scheduler
 */
export interface BudgetPolicy {
  /** Max total queue size */
  maxQueueSize: number;
  
  /** Max executions per agent */
  maxPerAgent: number;
  
  /** Max wait time before backpressure (ms) */
  maxWaitTimeMs: number;
  
  /** Enable backpressure when overloaded */
  backpressureEnabled: boolean;
}

/**
 * Complete scheduling policy configuration
 */
export interface SchedulingPolicyConfig {
  fairness: FairnessPolicy;
  priority: PriorityPolicy;
  retry: SchedulerRetryPolicy;
  budget: BudgetPolicy;
}

/**
 * Create default scheduling policy
 */
export function createDefaultSchedulingPolicy(): SchedulingPolicyConfig {
  return {
    fairness: {
      enabled: true,
      maxPerAgent: 5,
      agingEnabled: true,
      agingThresholdMs: 60000, // 1 minute
      agingBoostAmount: 10,
    },
    priority: {
      enabled: true,
      retryBoost: true,
      maxBoostLevel: 'HIGH',
    },
    retry: {
      baseDelayMs: 1000,
      backoffMultiplier: 2,
      maxDelayMs: 30000,
      jitterFactor: 0.1,
      maxRetries: 10,
    },
    budget: {
      maxQueueSize: 10000,
      maxPerAgent: 100,
      maxWaitTimeMs: 300000, // 5 minutes
      backpressureEnabled: true,
    },
  };
}

// ============================================
// CONCURRENCY CONTROL
// ============================================

/**
 * Concurrency limits
 */
export interface ConcurrencyLimits {
  /** Maximum concurrent executions globally */
  maxGlobal: number;
  
  /** Maximum concurrent executions per agent */
  maxPerAgent: number;
  
  /** Maximum concurrent executions per capability */
  maxPerCapability: number;
  
  /** Maximum concurrent retries */
  maxRetries: number;
}

/**
 * Create default concurrency limits
 */
export function createDefaultConcurrencyLimits(): ConcurrencyLimits {
  return {
    maxGlobal: 20,
    maxPerAgent: 5,
    maxPerCapability: 10,
    maxRetries: 3,
  };
}

/**
 * Concurrency status
 */
export interface ConcurrencyStatus {
  global: number;
  perAgent: Map<string, number>;
  perCapability: Map<string, number>;
  retries: number;
  available: boolean;
}

// ============================================
// QUEUE MANAGEMENT
// ============================================

/**
 * Queue type identifiers
 */
export type QueueType = 'READY' | 'RETRY' | 'WAITING' | 'RUNNING';

/**
 * Queued execution metadata
 */
export interface QueuedExecution {
  id: string;
  agentId: string;
  priority: ExecutionPriority;
  enqueuedAt: number;
  scheduledAt?: number;
  attemptCount: number;
  capabilities: string[];
  
  // Aging
  waitTime: number;
  priorityBoost: number;
  
  // Retry info
  lastError?: string;
  nextRetryAt?: number;
}

/**
 * Queue statistics
 */
export interface QueueStats {
  readySize: number;
  retrySize: number;
  waitingSize: number;
  runningSize: number;
  
  totalQueued: number;
  totalRunning: number;
  
  avgWaitTime: number;
  maxWaitTime: number;
  
  perAgent: Map<string, number>;
  perPriority: Map<ExecutionPriority, number>;
}

// ============================================
// SCHEDULER EVENTS
// ============================================

/**
 * Scheduler event types
 */
export type SchedulerEventType =
  | 'execution_queued'
  | 'execution_scheduled'
  | 'execution_started'
  | 'execution_completed'
  | 'execution_failed'
  | 'execution_retry_scheduled'
  | 'execution_dropped'
  | 'backpressure_activated'
  | 'backpressure_released'
  | 'concurrency_limit_reached'
  | 'starvation_detected'
  | 'queue_overflow';

/**
 * Scheduler event
 */
export interface SchedulerEvent {
  type: SchedulerEventType;
  timestamp: number;
  executionId?: string;
  agentId?: string;
  details?: Record<string, unknown>;
}

/**
 * Event listener
 */
export type SchedulerEventListener = (event: SchedulerEvent) => void;

// ============================================
// SCHEDULER METRICS
// ============================================

/**
 * Scheduler metrics for observability
 */
export interface SchedulerMetrics {
  // Counts
  totalQueued: number;
  totalScheduled: number;
  totalCompleted: number;
  totalFailed: number;
  totalRetries: number;
  totalDropped: number;
  
  // Performance
  avgQueueTime: number;
  avgExecutionTime: number;
  throughputPerSecond: number;
  
  // Concurrency
  currentRunning: number;
  peakRunning: number;
  avgConcurrency: number;
  
  // Health
  backpressureEvents: number;
  starvationEvents: number;
  queueOverflowEvents: number;
  
  // Timestamps
  startTime: number;
  lastTickTime: number;
  lastScheduleTime: number;
}

// ============================================
// SCHEDULER STATE
// ============================================

/**
 * Scheduler state for persistence/debugging
 */
export interface SchedulerState {
  running: boolean;
  paused: boolean;
  tickCount: number;
  lastTick: number;
  
  queues: {
    ready: number;
    retry: number;
    waiting: number;
    running: number;
  };
  
  concurrency: ConcurrencyStatus;
  metrics: SchedulerMetrics;
  policy: SchedulingPolicyConfig;
}

// ============================================
// SCHEDULER RESULT
// ============================================

/**
 * Result of scheduling attempt
 */
export interface ScheduleResult {
  success: boolean;
  executionId?: string;
  error?: string;
  reason?: 'queue_full' | 'concurrency_limit' | 'invalid_state' | 'backpressure';
}

/**
 * Result of tick execution
 */
export interface TickResult {
  scheduled: number;
  completed: number;
  failed: number;
  retried: number;
  skipped: number;
  duration: number;
}

// ============================================
// BACKPRESSURE
// ============================================

/**
 * Backpressure status
 */
export interface BackpressureStatus {
  active: boolean;
  reason?: 'queue_full' | 'concurrency_limit' | 'memory_pressure' | 'error_rate';
  queueSize: number;
  threshold: number;
  activatedAt?: number;
  rejectedCount: number;
}

// ============================================
// WORKER POOL
// ============================================

/**
 * Worker status
 */
export type WorkerStatus = 'idle' | 'busy' | 'error';

/**
 * Worker info
 */
export interface WorkerInfo {
  id: string;
  status: WorkerStatus;
  currentExecution?: string;
  startedAt?: number;
  completedCount: number;
  errorCount: number;
}

// ============================================
// SCHEDULER HEALTH
// ============================================

/**
 * Scheduler health report
 */
export interface SchedulerHealthReport {
  healthy: boolean;
  issues: string[];
  
  // Component health
  queueManagerHealthy: boolean;
  concurrencyControllerHealthy: boolean;
  policyEngineHealthy: boolean;
  
  // Metrics
  queueDepth: number;
  concurrencyUtilization: number;
  avgWaitTime: number;
  
  // Recommendations
  recommendations: string[];
}

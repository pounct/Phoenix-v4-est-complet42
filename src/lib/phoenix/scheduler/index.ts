/**
 * Phoenix v4 - RC-7: Scheduler Module Index
 * 
 * THE EXECUTION INTELLIGENCE LAYER
 * 
 * Scheduler guarantees 4 properties:
 *   1. Safety      → respect budgets
 *   2. Fairness    → no starvation
 *   3. Efficiency  → max throughput
 *   4. Stability   → avoid overload
 */

// Types
export * from './scheduler_types';

// Core components
export { QueueManager } from './queue_manager';
export { ConcurrencyController } from './concurrency_controller';
export {
  PolicyEngine,
  FairnessPolicyEngine,
  PriorityPolicyEngine,
  RetryPolicyEngine,
  BudgetPolicyEngine,
} from './policy_engine';
export { SchedulerCore } from './scheduler_core';
export { 
  SchedulerKernelIntegration,
  createSchedulerKernelIntegration,
} from './scheduler_integration';

// Factory functions
import { SchedulerCore } from './scheduler_core';
import { SchedulingPolicyConfig, createDefaultSchedulingPolicy } from './scheduler_types';
import { ConcurrencyLimits, createDefaultConcurrencyLimits } from './scheduler_types';

/**
 * Create a scheduler with default configuration
 */
export function createScheduler(config?: {
  policy?: Partial<SchedulingPolicyConfig>;
  concurrency?: Partial<ConcurrencyLimits>;
  tickIntervalMs?: number;
}): SchedulerCore {
  return new SchedulerCore(config);
}

/**
 * Get default scheduling policy
 */
export function getDefaultSchedulingPolicy(): SchedulingPolicyConfig {
  return createDefaultSchedulingPolicy();
}

/**
 * Get default concurrency limits
 */
export function getDefaultConcurrencyLimits(): ConcurrencyLimits {
  return createDefaultConcurrencyLimits();
}

/**
 * Get scheduler status summary
 */
export function getSchedulerStatus(scheduler: SchedulerCore): {
  running: boolean;
  queueSize: number;
  runningCount: number;
  utilization: number;
  healthy: boolean;
} {
  const state = scheduler.getState();
  const health = scheduler.getHealthReport();
  
  return {
    running: state.running && !state.paused,
    queueSize: state.queues.ready + state.queues.retry + state.queues.waiting,
    runningCount: state.queues.running,
    utilization: state.concurrency.available 
      ? 0 
      : state.concurrency.global / (scheduler.getConcurrencyLimits().maxGlobal || 1),
    healthy: health.healthy,
  };
}

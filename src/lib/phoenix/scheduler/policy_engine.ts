/**
 * Phoenix v4 - RC-7: Policy Engine
 * 
 * THE DECISION LAYER FOR SCHEDULING
 * 
 * Implements:
 *   1. Fairness Policy - No starvation, round-robin
 *   2. Priority Policy - Priority scheduling
 *   3. Retry Policy - Backoff and retry scheduling
 *   4. Budget Policy - Queue limits and backpressure
 */

import {
  ExecutionPriority,
  QueuedExecution,
  SchedulingPolicyConfig,
  createDefaultSchedulingPolicy,
  PRIORITY_WEIGHTS,
  SchedulerEventListener,
  SchedulerEvent,
  BackpressureStatus,
} from './scheduler_types';

// ============================================
// FAIRNESS POLICY ENGINE
// ============================================

/**
 * FairnessPolicyEngine - Prevents agent starvation
 * 
 * Implements:
 *   - Round-robin scheduling across agents
 *   - Aging to boost waiting executions
 *   - Starvation detection and prevention
 */
export class FairnessPolicyEngine {
  private policy: SchedulingPolicyConfig['fairness'];
  private eventListener?: SchedulerEventListener;
  
  // Starvation tracking
  private starvationWarnings: Map<string, number> = new Map();

  constructor(config?: {
    policy?: Partial<SchedulingPolicyConfig['fairness']>;
    eventListener?: SchedulerEventListener;
  }) {
    this.policy = {
      ...createDefaultSchedulingPolicy().fairness,
      ...config?.policy,
    };
    this.eventListener = config?.eventListener;
  }

  /**
   * Check if execution should be scheduled (fairness check)
   */
  shouldSchedule(
    execution: QueuedExecution,
    agentRunningCount: number
  ): {
    allowed: boolean;
    reason?: string;
    suggestedDelay?: number;
  } {
    if (!this.policy.enabled) {
      return { allowed: true };
    }

    // Check agent limit
    if (agentRunningCount >= this.policy.maxPerAgent) {
      return { allowed: false, reason: 'agent_limit' };
    }

    return { allowed: true };
  }

  /**
   * Calculate priority with aging boost
   */
  calculateEffectivePriority(execution: QueuedExecution): number {
    const basePriority = PRIORITY_WEIGHTS[execution.priority];
    const agingBoost = this.policy.agingEnabled ? execution.priorityBoost : 0;
    return basePriority + agingBoost;
  }

  /**
   * Apply aging to executions
   */
  applyAging(executions: QueuedExecution[]): {
    boosted: number;
    starved: QueuedExecution[];
  } {
    if (!this.policy.agingEnabled) {
      return { boosted: 0, starved: [] };
    }

    const now = Date.now();
    let boosted = 0;
    const starved: QueuedExecution[] = [];

    for (const execution of executions) {
      const waitTime = now - execution.enqueuedAt;
      
      // Check for starvation
      if (waitTime > this.policy.agingThresholdMs * 2) {
        starved.push(execution);
        
        // Emit starvation warning once per execution
        if (!this.starvationWarnings.has(execution.id)) {
          this.starvationWarnings.set(execution.id, now);
          this.emitEvent({
            type: 'starvation_detected',
            timestamp: now,
            executionId: execution.id,
            agentId: execution.agentId,
            details: { waitTime, threshold: this.policy.agingThresholdMs },
          });
        }
      }
      
      // Apply aging boost
      if (waitTime > this.policy.agingThresholdMs) {
        execution.priorityBoost += this.policy.agingBoostAmount;
        boosted++;
      }
    }

    return { boosted, starved };
  }

  /**
   * Get agent scheduling order (for round-robin)
   */
  getAgentOrder(
    agentIds: string[],
    agentQueueSizes: Map<string, number>
  ): string[] {
    // Sort by queue size (smaller first to prevent starvation)
    return [...agentIds].sort((a, b) => {
      const sizeA = agentQueueSizes.get(a) ?? 0;
      const sizeB = agentQueueSizes.get(b) ?? 0;
      return sizeA - sizeB;
    });
  }

  /**
   * Clear starvation warnings
   */
  clearStarvationWarnings(): void {
    this.starvationWarnings.clear();
  }

  /**
   * Get policy config
   */
  getPolicy(): SchedulingPolicyConfig['fairness'] {
    return { ...this.policy };
  }

  /**
   * Update policy
   */
  updatePolicy(policy: Partial<SchedulingPolicyConfig['fairness']>): void {
    this.policy = { ...this.policy, ...policy };
  }

  private emitEvent(event: SchedulerEvent): void {
    if (this.eventListener) {
      this.eventListener(event);
    }
  }
}

// ============================================
// PRIORITY POLICY ENGINE
// ============================================

/**
 * PriorityPolicyEngine - Priority-based scheduling
 */
export class PriorityPolicyEngine {
  private policy: SchedulingPolicyConfig['priority'];

  constructor(config?: {
    policy?: Partial<SchedulingPolicyConfig['priority']>;
  }) {
    this.policy = {
      ...createDefaultSchedulingPolicy().priority,
      ...config?.policy,
    };
  }

  /**
   * Compare two executions by priority
   */
  compare(a: QueuedExecution, b: QueuedExecution): number {
    if (!this.policy.enabled) {
      return 0; // FIFO if priority disabled
    }

    const priorityA = PRIORITY_WEIGHTS[a.priority] + (a.priorityBoost ?? 0);
    const priorityB = PRIORITY_WEIGHTS[b.priority] + (b.priorityBoost ?? 0);

    return priorityB - priorityA; // Higher priority first
  }

  /**
   * Get priority boost for retry
   */
  getRetryBoost(attemptCount: number): ExecutionPriority | null {
    if (!this.policy.retryBoost) {
      return null;
    }

    // Boost priority based on attempt count
    if (attemptCount >= 3) {
      return this.policy.maxBoostLevel;
    } else if (attemptCount >= 2) {
      return 'NORMAL';
    }
    return null;
  }

  /**
   * Apply retry boost to execution
   */
  applyRetryBoost(execution: QueuedExecution): void {
    const boost = this.getRetryBoost(execution.attemptCount);
    if (boost) {
      const currentLevel = PRIORITY_WEIGHTS[execution.priority];
      const boostLevel = PRIORITY_WEIGHTS[boost];
      if (boostLevel > currentLevel) {
        execution.priority = boost;
      }
    }
  }

  /**
   * Get policy config
   */
  getPolicy(): SchedulingPolicyConfig['priority'] {
    return { ...this.policy };
  }
}

// ============================================
// RETRY POLICY ENGINE
// ============================================

/**
 * RetryPolicyEngine - Retry scheduling with backoff
 */
export class RetryPolicyEngine {
  private policy: SchedulingPolicyConfig['retry'];

  constructor(config?: {
    policy?: Partial<SchedulingPolicyConfig['retry']>;
  }) {
    this.policy = {
      ...createDefaultSchedulingPolicy().retry,
      ...config?.policy,
    };
  }

  /**
   * Calculate retry delay with exponential backoff
   */
  calculateDelay(attemptCount: number): number {
    const { baseDelayMs, backoffMultiplier, maxDelayMs, jitterFactor } = this.policy;
    
    // Exponential backoff
    let delay = baseDelayMs * Math.pow(backoffMultiplier, attemptCount - 1);
    
    // Cap at max
    delay = Math.min(delay, maxDelayMs);
    
    // Add jitter to prevent thundering herd
    if (jitterFactor > 0) {
      const jitter = delay * jitterFactor * (Math.random() * 2 - 1);
      delay = delay + jitter;
    }
    
    return Math.max(0, Math.floor(delay));
  }

  /**
   * Check if retry is allowed
   */
  canRetry(attemptCount: number): boolean {
    return attemptCount < this.policy.maxRetries;
  }

  /**
   * Get remaining retries
   */
  getRemainingRetries(attemptCount: number): number {
    return Math.max(0, this.policy.maxRetries - attemptCount);
  }

  /**
   * Schedule a retry
   */
  scheduleRetry(execution: QueuedExecution): {
    allowed: boolean;
    delay?: number;
    reason?: string;
  } {
    if (!this.canRetry(execution.attemptCount)) {
      return { allowed: false, reason: 'max_retries_exceeded' };
    }

    const delay = this.calculateDelay(execution.attemptCount);
    return { allowed: true, delay };
  }

  /**
   * Get policy config
   */
  getPolicy(): SchedulingPolicyConfig['retry'] {
    return { ...this.policy };
  }

  /**
   * Update policy
   */
  updatePolicy(policy: Partial<SchedulingPolicyConfig['retry']>): void {
    this.policy = { ...this.policy, ...policy };
  }
}

// ============================================
// BUDGET POLICY ENGINE
// ============================================

/**
 * BudgetPolicyEngine - Queue limits and backpressure
 */
export class BudgetPolicyEngine {
  private policy: SchedulingPolicyConfig['budget'];
  private eventListener?: SchedulerEventListener;
  
  // Backpressure state
  private backpressureActive = false;
  private backpressureActivatedAt?: number;
  private rejectedCount = 0;

  constructor(config?: {
    policy?: Partial<SchedulingPolicyConfig['budget']>;
    eventListener?: SchedulerEventListener;
  }) {
    this.policy = {
      ...createDefaultSchedulingPolicy().budget,
      ...config?.policy,
    };
    this.eventListener = config?.eventListener;
  }

  /**
   * Check if queue can accept more executions
   */
  canEnqueue(
    currentQueueSize: number,
    agentQueueSize: number
  ): {
    allowed: boolean;
    reason?: string;
  } {
    // Check total queue size
    if (currentQueueSize >= this.policy.maxQueueSize) {
      return { allowed: false, reason: 'queue_full' };
    }

    // Check per-agent queue size
    if (agentQueueSize >= this.policy.maxPerAgent) {
      return { allowed: false, reason: 'agent_queue_full' };
    }

    return { allowed: true };
  }

  /**
   * Check and manage backpressure
   */
  checkBackpressure(
    currentQueueSize: number,
    avgWaitTime: number
  ): BackpressureStatus {
    const shouldActivate = 
      this.policy.backpressureEnabled &&
      (currentQueueSize >= this.policy.maxQueueSize * 0.9 ||
       avgWaitTime >= this.policy.maxWaitTimeMs);

    if (shouldActivate && !this.backpressureActive) {
      this.activateBackpressure(currentQueueSize);
    } else if (!shouldActivate && this.backpressureActive) {
      this.deactivateBackpressure();
    }

    return {
      active: this.backpressureActive,
      reason: this.backpressureActive ? 'queue_full' : undefined,
      queueSize: currentQueueSize,
      threshold: this.policy.maxQueueSize,
      activatedAt: this.backpressureActivatedAt,
      rejectedCount: this.rejectedCount,
    };
  }

  /**
   * Activate backpressure
   */
  private activateBackpressure(queueSize: number): void {
    this.backpressureActive = true;
    this.backpressureActivatedAt = Date.now();
    
    this.emitEvent({
      type: 'backpressure_activated',
      timestamp: this.backpressureActivatedAt,
      details: {
        queueSize,
        threshold: this.policy.maxQueueSize,
      },
    });
  }

  /**
   * Deactivate backpressure
   */
  private deactivateBackpressure(): void {
    this.backpressureActive = false;
    
    this.emitEvent({
      type: 'backpressure_released',
      timestamp: Date.now(),
      details: {
        rejectedCount: this.rejectedCount,
      },
    });

    this.rejectedCount = 0;
    this.backpressureActivatedAt = undefined;
  }

  /**
   * Record rejected execution
   */
  recordRejection(): void {
    this.rejectedCount++;
  }

  /**
   * Check if execution is taking too long
   */
  isExecutionTimeout(waitTime: number): boolean {
    return waitTime > this.policy.maxWaitTimeMs;
  }

  /**
   * Get backpressure status
   */
  getBackpressureStatus(): BackpressureStatus {
    return {
      active: this.backpressureActive,
      reason: this.backpressureActive ? 'queue_full' : undefined,
      queueSize: 0, // Caller should provide
      threshold: this.policy.maxQueueSize,
      activatedAt: this.backpressureActivatedAt,
      rejectedCount: this.rejectedCount,
    };
  }

  /**
   * Get policy config
   */
  getPolicy(): SchedulingPolicyConfig['budget'] {
    return { ...this.policy };
  }

  /**
   * Update policy
   */
  updatePolicy(policy: Partial<SchedulingPolicyConfig['budget']>): void {
    this.policy = { ...this.policy, ...policy };
  }

  /**
   * Reset state
   */
  reset(): void {
    this.backpressureActive = false;
    this.backpressureActivatedAt = undefined;
    this.rejectedCount = 0;
  }

  private emitEvent(event: SchedulerEvent): void {
    if (this.eventListener) {
      this.eventListener(event);
    }
  }
}

// ============================================
// UNIFIED POLICY ENGINE
// ============================================

/**
 * PolicyEngine - Unified interface for all policies
 */
export class PolicyEngine {
  fairness: FairnessPolicyEngine;
  priority: PriorityPolicyEngine;
  retry: RetryPolicyEngine;
  budget: BudgetPolicyEngine;

  constructor(config?: Partial<SchedulingPolicyConfig>) {
    const defaults = createDefaultSchedulingPolicy();
    
    this.fairness = new FairnessPolicyEngine({
      policy: config?.fairness ?? defaults.fairness,
    });
    
    this.priority = new PriorityPolicyEngine({
      policy: config?.priority ?? defaults.priority,
    });
    
    this.retry = new RetryPolicyEngine({
      policy: config?.retry ?? defaults.retry,
    });
    
    this.budget = new BudgetPolicyEngine({
      policy: config?.budget ?? defaults.budget,
    });
  }

  /**
   * Get complete policy config
   */
  getConfig(): SchedulingPolicyConfig {
    return {
      fairness: this.fairness.getPolicy(),
      priority: this.priority.getPolicy(),
      retry: this.retry.getPolicy(),
      budget: this.budget.getPolicy(),
    };
  }

  /**
   * Update all policies
   */
  updateConfig(config: Partial<SchedulingPolicyConfig>): void {
    if (config.fairness) {
      this.fairness.updatePolicy(config.fairness);
    }
    if (config.priority) {
      // Priority policy update method would go here
    }
    if (config.retry) {
      this.retry.updatePolicy(config.retry);
    }
    if (config.budget) {
      this.budget.updatePolicy(config.budget);
    }
  }

  /**
   * Reset all policies
   */
  reset(): void {
    this.fairness.clearStarvationWarnings();
    this.budget.reset();
  }
}

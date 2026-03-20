/**
 * Phoenix v4 - RC-7: Concurrency Controller
 * 
 * BOUNDED CONCURRENCY FOR RUNTIME SAFETY
 * 
 * Design Principle:
 *   "Never allow unlimited concurrent executions"
 * 
 * Controls:
 *   - Global concurrency limit
 *   - Per-agent limit (prevent agent starvation)
 *   - Per-capability limit (resource protection)
 *   - Retry concurrency limit
 */

import {
  ConcurrencyLimits,
  ConcurrencyStatus,
  createDefaultConcurrencyLimits,
  QueuedExecution,
  SchedulerEventListener,
  SchedulerEvent,
} from './scheduler_types';

// ============================================
// CONCURRENCY CONTROLLER
// ============================================

/**
 * ConcurrencyController - Enforces concurrency limits
 * 
 * Prevents:
 *   - Execution explosion
 *   - Agent starvation
 *   - Resource exhaustion
 *   - Retry storms
 */
export class ConcurrencyController {
  // Limits
  private limits: ConcurrencyLimits;
  
  // Current counts
  private globalCount = 0;
  private perAgentCount: Map<string, number> = new Map();
  private perCapabilityCount: Map<string, number> = new Map();
  private retryCount = 0;
  
  // Peak tracking
  private peakGlobal = 0;
  private peakPerAgent: Map<string, number> = new Map();
  
  // Event listener
  private eventListener?: SchedulerEventListener;
  
  // Statistics
  private totalAccepted = 0;
  private totalRejected = 0;

  constructor(config?: {
    limits?: Partial<ConcurrencyLimits>;
    eventListener?: SchedulerEventListener;
  }) {
    this.limits = {
      ...createDefaultConcurrencyLimits(),
      ...config?.limits,
    };
    this.eventListener = config?.eventListener;
  }

  // ============================================
  // CAN RUN CHECKS
  // ============================================

  /**
   * Check if execution can run
   * 
   * Checks all limits:
   *   1. Global limit
   *   2. Per-agent limit
   *   3. Per-capability limit
   */
  canRun(execution: QueuedExecution): {
    allowed: boolean;
    reason?: string;
  } {
    // Check global limit
    if (this.globalCount >= this.limits.maxGlobal) {
      this.emitEvent({
        type: 'concurrency_limit_reached',
        timestamp: Date.now(),
        executionId: execution.id,
        agentId: execution.agentId,
        details: { limit: 'global', current: this.globalCount, max: this.limits.maxGlobal },
      });
      return { allowed: false, reason: 'global_limit_reached' };
    }

    // Check per-agent limit
    const agentCount = this.perAgentCount.get(execution.agentId) ?? 0;
    if (agentCount >= this.limits.maxPerAgent) {
      return { allowed: false, reason: 'agent_limit_reached' };
    }

    // Check per-capability limits (at least one capability must have capacity)
    if (execution.capabilities.length > 0) {
      const anyCapabilityAvailable = execution.capabilities.some(cap => {
        const capCount = this.perCapabilityCount.get(cap) ?? 0;
        return capCount < this.limits.maxPerCapability;
      });
      
      if (!anyCapabilityAvailable) {
        return { allowed: false, reason: 'capability_limit_reached' };
      }
    }

    return { allowed: true };
  }

  /**
   * Quick check if any capacity is available
   */
  hasCapacity(): boolean {
    return this.globalCount < this.limits.maxGlobal;
  }

  /**
   * Check if agent has capacity
   */
  agentHasCapacity(agentId: string): boolean {
    const count = this.perAgentCount.get(agentId) ?? 0;
    return count < this.limits.maxPerAgent;
  }

  /**
   * Get available slots
   */
  getAvailableSlots(): number {
    return Math.max(0, this.limits.maxGlobal - this.globalCount);
  }

  // ============================================
  // ACQUIRE / RELEASE
  // ============================================

  /**
   * Acquire slot for execution
   */
  acquire(execution: QueuedExecution): boolean {
    const check = this.canRun(execution);
    if (!check.allowed) {
      this.totalRejected++;
      return false;
    }

    // Increment global
    this.globalCount++;
    this.peakGlobal = Math.max(this.peakGlobal, this.globalCount);

    // Increment per-agent
    const agentCount = (this.perAgentCount.get(execution.agentId) ?? 0) + 1;
    this.perAgentCount.set(execution.agentId, agentCount);
    this.peakPerAgent.set(execution.agentId, Math.max(
      this.peakPerAgent.get(execution.agentId) ?? 0,
      agentCount
    ));

    // Increment per-capability (first capability only to avoid double-counting)
    if (execution.capabilities.length > 0) {
      const cap = execution.capabilities[0];
      this.perCapabilityCount.set(cap, (this.perCapabilityCount.get(cap) ?? 0) + 1);
    }

    // Track retry if applicable
    if (execution.attemptCount > 0) {
      this.retryCount++;
    }

    this.totalAccepted++;
    return true;
  }

  /**
   * Release slot after execution completes
   */
  release(execution: QueuedExecution): void {
    // Decrement global
    this.globalCount = Math.max(0, this.globalCount - 1);

    // Decrement per-agent
    const agentCount = (this.perAgentCount.get(execution.agentId) ?? 1) - 1;
    if (agentCount <= 0) {
      this.perAgentCount.delete(execution.agentId);
    } else {
      this.perAgentCount.set(execution.agentId, agentCount);
    }

    // Decrement per-capability
    if (execution.capabilities.length > 0) {
      const cap = execution.capabilities[0];
      const capCount = (this.perCapabilityCount.get(cap) ?? 1) - 1;
      if (capCount <= 0) {
        this.perCapabilityCount.delete(cap);
      } else {
        this.perCapabilityCount.set(cap, capCount);
      }
    }

    // Decrement retry count if applicable
    if (execution.attemptCount > 0) {
      this.retryCount = Math.max(0, this.retryCount - 1);
    }
  }

  // ============================================
  // STATUS & METRICS
  // ============================================

  /**
   * Get current concurrency status
   */
  getStatus(): ConcurrencyStatus {
    return {
      global: this.globalCount,
      perAgent: new Map(this.perAgentCount),
      perCapability: new Map(this.perCapabilityCount),
      retries: this.retryCount,
      available: this.hasCapacity(),
    };
  }

  /**
   * Get utilization percentage
   */
  getUtilization(): number {
    return this.limits.maxGlobal > 0
      ? this.globalCount / this.limits.maxGlobal
      : 0;
  }

  /**
   * Get peak usage
   */
  getPeakUsage(): {
    global: number;
    perAgent: Map<string, number>;
  } {
    return {
      global: this.peakGlobal,
      perAgent: new Map(this.peakPerAgent),
    };
  }

  /**
   * Get statistics
   */
  getStatistics(): {
    totalAccepted: number;
    totalRejected: number;
    acceptanceRate: number;
    currentGlobal: number;
    currentPerAgent: Map<string, number>;
    peakGlobal: number;
    utilization: number;
  } {
    const total = this.totalAccepted + this.totalRejected;
    return {
      totalAccepted: this.totalAccepted,
      totalRejected: this.totalRejected,
      acceptanceRate: total > 0 ? this.totalAccepted / total : 1,
      currentGlobal: this.globalCount,
      currentPerAgent: new Map(this.perAgentCount),
      peakGlobal: this.peakGlobal,
      utilization: this.getUtilization(),
    };
  }

  // ============================================
  // LIMIT MANAGEMENT
  // ============================================

  /**
   * Get current limits
   */
  getLimits(): ConcurrencyLimits {
    return { ...this.limits };
  }

  /**
   * Update limits
   */
  updateLimits(newLimits: Partial<ConcurrencyLimits>): void {
    this.limits = {
      ...this.limits,
      ...newLimits,
    };
  }

  /**
   * Set global limit
   */
  setGlobalLimit(limit: number): void {
    this.limits.maxGlobal = limit;
  }

  /**
   * Set per-agent limit
   */
  setPerAgentLimit(limit: number): void {
    this.limits.maxPerAgent = limit;
  }

  // ============================================
  // RESET
  // ============================================

  /**
   * Reset all counters (for testing)
   */
  reset(): void {
    this.globalCount = 0;
    this.perAgentCount.clear();
    this.perCapabilityCount.clear();
    this.retryCount = 0;
    this.peakGlobal = 0;
    this.peakPerAgent.clear();
    this.totalAccepted = 0;
    this.totalRejected = 0;
  }

  // ============================================
  // EVENTS
  // ============================================

  /**
   * Set event listener
   */
  setEventListener(listener: SchedulerEventListener): void {
    this.eventListener = listener;
  }

  /**
   * Emit event
   */
  private emitEvent(event: SchedulerEvent): void {
    if (this.eventListener) {
      this.eventListener(event);
    }
  }
}

/**
 * Phoenix v4 - RC-7: Scheduler Core
 * 
 * THE EXECUTION ORCHESTRATION ENGINE
 * 
 * Design Principle:
 *   "Scheduler = Decision Engine, not Worker"
 * 
 * Responsibilities:
 *   1. Safety      → respect budgets
 *   2. Fairness    → no starvation
 *   3. Efficiency  → max throughput
 *   4. Stability   → avoid overload
 * 
 * Architecture:
 *   SchedulerCore
 *    ├── SchedulerLoop (tick-based)
 *    ├── ExecutionSelector (policy-driven)
 *    ├── Dispatcher (execution control)
 */

import {
  QueuedExecution,
  ExecutionPriority,
  ScheduleResult,
  TickResult,
  SchedulerMetrics,
  SchedulerState,
  SchedulerHealthReport,
  SchedulerEventListener,
  SchedulerEvent,
  SchedulerEventType,
  SchedulingPolicyConfig,
  createDefaultSchedulingPolicy,
  ConcurrencyLimits,
  createDefaultConcurrencyLimits,
  BackpressureStatus,
  DEFAULT_PRIORITY,
} from './scheduler_types';
import { QueueManager } from './queue_manager';
import { ConcurrencyController } from './concurrency_controller';
import { PolicyEngine } from './policy_engine';

// ============================================
// SCHEDULER CORE
// ============================================

/**
 * SchedulerCore - The main scheduler implementation
 * 
 * Event-driven scheduling loop:
 *   1. Check for retries ready
 *   2. Apply aging to waiting executions
 *   3. Check capacity
 *   4. Select next execution
 *   5. Dispatch to execution kernel
 */
export class SchedulerCore {
  // Components
  private queueManager: QueueManager;
  private concurrencyController: ConcurrencyController;
  private policyEngine: PolicyEngine;
  
  // State
  private running = false;
  private paused = false;
  private tickInterval: NodeJS.Timeout | null = null;
  private tickIntervalMs: number;
  private tickCount = 0;
  
  // Metrics
  private metrics: SchedulerMetrics;
  private startTime = 0;
  private lastTickTime = 0;
  private lastScheduleTime = 0;
  
  // Event listeners
  private eventListeners: SchedulerEventListener[] = [];
  
  // Execution handler (injected by integrator)
  private executionHandler?: (execution: QueuedExecution) => Promise<{
    success: boolean;
    error?: string;
  }>;
  
  // Configuration
  private config: {
    tickIntervalMs: number;
    enableMetrics: boolean;
    maxMetricsHistory: number;
  };

  constructor(config?: {
    policy?: Partial<SchedulingPolicyConfig>;
    concurrency?: Partial<ConcurrencyLimits>;
    tickIntervalMs?: number;
  }) {
    // Initialize configuration
    this.config = {
      tickIntervalMs: config?.tickIntervalMs ?? 100, // 10 ticks/second
      enableMetrics: true,
      maxMetricsHistory: 1000,
    };
    this.tickIntervalMs = this.config.tickIntervalMs;
    
    // Create event listener for components
    const eventListener = (event: SchedulerEvent) => this.emitEvent(event);
    
    // Initialize components
    this.queueManager = new QueueManager({
      maxQueueSize: config?.policy?.budget?.maxQueueSize,
      fairnessEnabled: config?.policy?.fairness?.enabled,
      eventListener,
    });
    
    this.concurrencyController = new ConcurrencyController({
      limits: config?.concurrency,
      eventListener,
    });
    
    this.policyEngine = new PolicyEngine(config?.policy);
    
    // Initialize metrics
    this.metrics = this.createInitialMetrics();
  }

  // ============================================
  // LIFECYCLE
  // ============================================

  /**
   * Start the scheduler
   */
  start(): void {
    if (this.running) return;
    
    this.running = true;
    this.startTime = Date.now();
    this.lastTickTime = this.startTime;
    
    // Start tick loop
    this.tickInterval = setInterval(() => {
      this.tick();
    }, this.tickIntervalMs);
    
    this.emitEvent({
      type: 'execution_started',
      timestamp: this.startTime,
      details: { tickIntervalMs: this.tickIntervalMs },
    });
  }

  /**
   * Stop the scheduler
   */
  stop(): void {
    if (!this.running) return;
    
    this.running = false;
    
    if (this.tickInterval) {
      clearInterval(this.tickInterval);
      this.tickInterval = null;
    }
  }

  /**
   * Pause the scheduler (keep running but don't schedule)
   */
  pause(): void {
    this.paused = true;
  }

  /**
   * Resume the scheduler
   */
  resume(): void {
    this.paused = false;
  }

  /**
   * Check if scheduler is running
   */
  isRunning(): boolean {
    return this.running && !this.paused;
  }

  // ============================================
  // SCHEDULING LOOP
  // ============================================

  /**
   * Main scheduling tick
   */
  tick(): TickResult {
    const tickStart = Date.now();
    const result: TickResult = {
      scheduled: 0,
      completed: 0,
      failed: 0,
      retried: 0,
      skipped: 0,
      duration: 0,
    };

    this.tickCount++;
    this.lastTickTime = tickStart;

    // Skip if paused
    if (this.paused) {
      result.duration = Date.now() - tickStart;
      return result;
    }

    // Step 1: Move ready retries to ready queue
    // (handled by QueueManager.dequeueNext)

    // Step 2: Apply aging to prevent starvation
    if (this.policyEngine.fairness.getPolicy().agingEnabled) {
      const aging = this.policyEngine.fairness.applyAging(
        this.queueManager.getStats().avgWaitTime > 0 
          ? [] // Would need to get waiting executions
          : [],
        this.policyEngine.fairness.getPolicy().agingThresholdMs,
        this.policyEngine.fairness.getPolicy().agingBoostAmount
      );
      
      if (aging.starved.length > 0) {
        this.metrics.starvationEvents += aging.starved.length;
      }
    }

    // Step 3: Schedule as many as we have capacity for
    while (this.concurrencyController.hasCapacity()) {
      const next = this.queueManager.dequeueNext();
      
      if (!next) {
        result.skipped++;
        break;
      }

      // Check if we can run
      const canRun = this.concurrencyController.acquire(next);
      if (!canRun) {
        // Put back in queue
        this.queueManager.enqueueReady(next);
        result.skipped++;
        break;
      }

      // Dispatch execution
      this.queueManager.markRunning(next);
      
      if (this.executionHandler) {
        this.dispatchExecution(next);
      }
      
      result.scheduled++;
      this.metrics.totalScheduled++;
      this.lastScheduleTime = Date.now();
    }

    // Update metrics
    result.duration = Date.now() - tickStart;
    this.updateMetrics(result);

    return result;
  }

  /**
   * Dispatch execution to handler
   */
  private async dispatchExecution(execution: QueuedExecution): Promise<void> {
    if (!this.executionHandler) {
      // No handler - mark as completed immediately
      this.queueManager.markCompleted(execution.id);
      this.concurrencyController.release(execution);
      return;
    }

    try {
      const result = await this.executionHandler(execution);
      
      if (result.success) {
        this.queueManager.markCompleted(execution.id);
        this.metrics.totalCompleted++;
      } else {
        this.handleExecutionFailure(execution, result.error);
      }
    } catch (error) {
      this.handleExecutionFailure(execution, error instanceof Error ? error.message : String(error));
    } finally {
      this.concurrencyController.release(execution);
    }
  }

  /**
   * Handle execution failure
   */
  private handleExecutionFailure(execution: QueuedExecution, error?: string): void {
    this.metrics.totalFailed++;
    
    // Check if retry is allowed
    const retryPolicy = this.policyEngine.retry;
    const retry = retryPolicy.scheduleRetry(execution);
    
    if (retry.allowed && retry.delay !== undefined) {
      this.queueManager.markFailed(execution.id, error);
      this.queueManager.enqueueRetry(execution, retry.delay);
      this.metrics.totalRetries++;
      
      // Apply retry priority boost
      this.policyEngine.priority.applyRetryBoost(execution);
    } else {
      this.queueManager.markFailed(execution.id, error);
      this.metrics.totalDropped++;
      
      this.emitEvent({
        type: 'execution_dropped',
        timestamp: Date.now(),
        executionId: execution.id,
        agentId: execution.agentId,
        details: { error, reason: retry.reason },
      });
    }
  }

  // ============================================
  // PUBLIC API
  // ============================================

  /**
   * Submit execution for scheduling
   */
  submit(params: {
    id: string;
    agentId: string;
    priority?: ExecutionPriority;
    capabilities?: string[];
  }): ScheduleResult {
    const execution: QueuedExecution = {
      id: params.id,
      agentId: params.agentId,
      priority: params.priority ?? DEFAULT_PRIORITY,
      enqueuedAt: Date.now(),
      attemptCount: 0,
      capabilities: params.capabilities ?? [],
      waitTime: 0,
      priorityBoost: 0,
    };

    // Check backpressure
    const backpressure = this.policyEngine.budget.getBackpressureStatus();
    if (backpressure.active && this.policyEngine.budget.getPolicy().backpressureEnabled) {
      this.policyEngine.budget.recordRejection();
      return {
        success: false,
        executionId: params.id,
        reason: 'backpressure',
        error: 'Scheduler under backpressure - rejecting new executions',
      };
    }

    // Enqueue
    const enqueued = this.queueManager.enqueueReady(execution);
    
    if (!enqueued) {
      return {
        success: false,
        executionId: params.id,
        reason: 'queue_full',
        error: 'Queue is full',
      };
    }

    this.metrics.totalQueued++;

    return {
      success: true,
      executionId: params.id,
    };
  }

  /**
   * Set execution handler
   */
  setExecutionHandler(
    handler: (execution: QueuedExecution) => Promise<{ success: boolean; error?: string }>
  ): void {
    this.executionHandler = handler;
  }

  /**
   * Cancel execution
   */
  cancel(executionId: string): boolean {
    // Check if running
    const running = this.queueManager.getRunning(executionId);
    if (running) {
      // Can't cancel running execution through queue
      return false;
    }

    // Mark as completed (removes from queue)
    this.queueManager.markCompleted(executionId);
    return true;
  }

  /**
   * Get execution status
   */
  getExecutionStatus(executionId: string): {
    queued: boolean;
    running: boolean;
    position?: number;
  } {
    const running = this.queueManager.getRunning(executionId);
    if (running) {
      return { queued: false, running: true };
    }

    // Would need to track position in queue
    return { queued: false, running: false };
  }

  // ============================================
  // METRICS & STATUS
  // ============================================

  /**
   * Get scheduler metrics
   */
  getMetrics(): SchedulerMetrics {
    return { ...this.metrics };
  }

  /**
   * Get scheduler state
   */
  getState(): SchedulerState {
    const stats = this.queueManager.getStats();
    const concurrency = this.concurrencyController.getStatus();
    
    return {
      running: this.running,
      paused: this.paused,
      tickCount: this.tickCount,
      lastTick: this.lastTickTime,
      queues: {
        ready: stats.readySize,
        retry: stats.retrySize,
        waiting: stats.waitingSize,
        running: stats.runningSize,
      },
      concurrency,
      metrics: this.metrics,
      policy: this.policyEngine.getConfig(),
    };
  }

  /**
   * Get health report
   */
  getHealthReport(): SchedulerHealthReport {
    const stats = this.queueManager.getStats();
    const concurrency = this.concurrencyController.getStatus();
    const backpressure = this.policyEngine.budget.getBackpressureStatus();
    
    const issues: string[] = [];
    const recommendations: string[] = [];

    // Check queue health
    const queueUtilization = stats.totalQueued / (this.policyEngine.budget.getPolicy().maxQueueSize);
    if (queueUtilization > 0.8) {
      issues.push(`Queue utilization high: ${(queueUtilization * 100).toFixed(0)}%`);
      recommendations.push('Consider increasing queue size or adding workers');
    }

    // Check concurrency
    const concurrencyUtilization = this.concurrencyController.getUtilization();
    if (concurrencyUtilization > 0.9) {
      issues.push(`Concurrency utilization high: ${(concurrencyUtilization * 100).toFixed(0)}%`);
      recommendations.push('Consider increasing max concurrency');
    }

    // Check wait times
    if (stats.avgWaitTime > 10000) {
      issues.push(`High average wait time: ${(stats.avgWaitTime / 1000).toFixed(1)}s`);
      recommendations.push('Review scheduling policy or add capacity');
    }

    // Check backpressure
    if (backpressure.active) {
      issues.push('Backpressure is active');
      recommendations.push('Wait for queue to drain before submitting more work');
    }

    const healthy = issues.length === 0;

    return {
      healthy,
      issues,
      queueManagerHealthy: true,
      concurrencyControllerHealthy: concurrency.available || concurrency.global > 0,
      policyEngineHealthy: true,
      queueDepth: stats.totalQueued,
      concurrencyUtilization,
      avgWaitTime: stats.avgWaitTime,
      recommendations,
    };
  }

  /**
   * Get backpressure status
   */
  getBackpressureStatus(): BackpressureStatus {
    const stats = this.queueManager.getStats();
    return this.policyEngine.budget.checkBackpressure(
      stats.totalQueued,
      stats.avgWaitTime
    );
  }

  // ============================================
  // CONFIGURATION
  // ============================================

  /**
   * Get policy configuration
   */
  getPolicy(): SchedulingPolicyConfig {
    return this.policyEngine.getConfig();
  }

  /**
   * Update policy configuration
   */
  updatePolicy(policy: Partial<SchedulingPolicyConfig>): void {
    this.policyEngine.updateConfig(policy);
  }

  /**
   * Get concurrency limits
   */
  getConcurrencyLimits(): ConcurrencyLimits {
    return this.concurrencyController.getLimits();
  }

  /**
   * Update concurrency limits
   */
  updateConcurrencyLimits(limits: Partial<ConcurrencyLimits>): void {
    this.concurrencyController.updateLimits(limits);
  }

  // ============================================
  // EVENTS
  // ============================================

  /**
   * Add event listener
   */
  addEventListener(listener: SchedulerEventListener): void {
    this.eventListeners.push(listener);
  }

  /**
   * Remove event listener
   */
  removeEventListener(listener: SchedulerEventListener): void {
    const index = this.eventListeners.indexOf(listener);
    if (index >= 0) {
      this.eventListeners.splice(index, 1);
    }
  }

  /**
   * Emit event to all listeners
   */
  private emitEvent(event: SchedulerEvent): void {
    for (const listener of this.eventListeners) {
      try {
        listener(event);
      } catch (error) {
        console.error('Scheduler event listener error:', error);
      }
    }
  }

  // ============================================
  // UTILITIES
  // ============================================

  /**
   * Create initial metrics
   */
  private createInitialMetrics(): SchedulerMetrics {
    return {
      totalQueued: 0,
      totalScheduled: 0,
      totalCompleted: 0,
      totalFailed: 0,
      totalRetries: 0,
      totalDropped: 0,
      avgQueueTime: 0,
      avgExecutionTime: 0,
      throughputPerSecond: 0,
      currentRunning: 0,
      peakRunning: 0,
      avgConcurrency: 0,
      backpressureEvents: 0,
      starvationEvents: 0,
      queueOverflowEvents: 0,
      startTime: 0,
      lastTickTime: 0,
      lastScheduleTime: 0,
    };
  }

  /**
   * Update metrics after tick
   */
  private updateMetrics(result: TickResult): void {
    // Update running counts
    this.metrics.currentRunning = this.queueManager.getRunningCount();
    this.metrics.peakRunning = Math.max(this.metrics.peakRunning, this.metrics.currentRunning);
    
    // Calculate throughput
    const elapsed = (Date.now() - this.startTime) / 1000;
    if (elapsed > 0) {
      this.metrics.throughputPerSecond = this.metrics.totalScheduled / elapsed;
    }
    
    // Update concurrency
    this.metrics.avgConcurrency = this.concurrencyController.getUtilization();
  }

  /**
   * Reset scheduler state
   */
  reset(): void {
    this.stop();
    this.queueManager.clear();
    this.concurrencyController.reset();
    this.policyEngine.reset();
    this.metrics = this.createInitialMetrics();
    this.tickCount = 0;
  }
}

/**
 * Phoenix v4 - RC-7: Queue Manager
 * 
 * MULTI-QUEUE MANAGEMENT FOR SCHEDULER
 * 
 * Design Principle:
 *   "Never use a single queue for production runtimes"
 * 
 * Queue Architecture:
 *   READY_QUEUE   → Executions ready to run
 *   RETRY_QUEUE   → Failed executions awaiting retry
 *   WAITING_QUEUE → Executions waiting for dependencies
 *   RUNNING_SET   → Currently executing
 * 
 * Plus:
 *   - Priority queues within READY
 *   - Agent-specific queues for fairness
 */

import {
  ExecutionPriority,
  QueuedExecution,
  QueueStats,
  QueueType,
  PRIORITY_WEIGHTS,
  DEFAULT_PRIORITY,
  SchedulerEventListener,
  SchedulerEvent,
} from './scheduler_types';

// ============================================
// PRIORITY QUEUE
// ============================================

/**
 * Priority queue implementation
 * 
 * Maintains order by priority (CRITICAL > HIGH > NORMAL > LOW)
 * Within same priority: FIFO
 */
class PriorityQueue {
  private queues: Map<ExecutionPriority, QueuedExecution[]> = new Map([
    ['CRITICAL', []],
    ['HIGH', []],
    ['NORMAL', []],
    ['LOW', []],
  ]);
  
  private size = 0;

  /**
   * Enqueue an execution
   */
  enqueue(execution: QueuedExecution): void {
    const queue = this.queues.get(execution.priority);
    if (queue) {
      queue.push(execution);
      this.size++;
    }
  }

  /**
   * Dequeue highest priority execution
   */
  dequeue(): QueuedExecution | undefined {
    for (const priority of ['CRITICAL', 'HIGH', 'NORMAL', 'LOW'] as ExecutionPriority[]) {
      const queue = this.queues.get(priority);
      if (queue && queue.length > 0) {
        this.size--;
        return queue.shift();
      }
    }
    return undefined;
  }

  /**
   * Peek at highest priority execution without removing
   */
  peek(): QueuedExecution | undefined {
    for (const priority of ['CRITICAL', 'HIGH', 'NORMAL', 'LOW'] as ExecutionPriority[]) {
      const queue = this.queues.get(priority);
      if (queue && queue.length > 0) {
        return queue[0];
      }
    }
    return undefined;
  }

  /**
   * Get size of specific priority
   */
  getPrioritySize(priority: ExecutionPriority): number {
    return this.queues.get(priority)?.length ?? 0;
  }

  /**
   * Get total size
   */
  getSize(): number {
    return this.size;
  }

  /**
   * Check if empty
   */
  isEmpty(): boolean {
    return this.size === 0;
  }

  /**
   * Get all executions (for iteration)
   */
  getAll(): QueuedExecution[] {
    const result: QueuedExecution[] = [];
    for (const priority of ['CRITICAL', 'HIGH', 'NORMAL', 'LOW'] as ExecutionPriority[]) {
      const queue = this.queues.get(priority);
      if (queue) {
        result.push(...queue);
      }
    }
    return result;
  }

  /**
   * Remove execution by ID
   */
  remove(id: string): boolean {
    for (const queue of this.queues.values()) {
      const index = queue.findIndex(e => e.id === id);
      if (index >= 0) {
        queue.splice(index, 1);
        this.size--;
        return true;
      }
    }
    return false;
  }

  /**
   * Clear all queues
   */
  clear(): void {
    for (const queue of this.queues.values()) {
      queue.length = 0;
    }
    this.size = 0;
  }
}

// ============================================
// AGENT QUEUE (for fairness)
// ============================================

/**
 * Agent-specific queue for round-robin scheduling
 */
class AgentQueue {
  private queues: Map<string, PriorityQueue> = new Map();
  private agentOrder: string[] = [];
  private currentAgentIndex = 0;
  private totalSize = 0;

  /**
   * Enqueue execution for specific agent
   */
  enqueue(execution: QueuedExecution): void {
    let queue = this.queues.get(execution.agentId);
    if (!queue) {
      queue = new PriorityQueue();
      this.queues.set(execution.agentId, queue);
      if (!this.agentOrder.includes(execution.agentId)) {
        this.agentOrder.push(execution.agentId);
      }
    }
    queue.enqueue(execution);
    this.totalSize++;
  }

  /**
   * Dequeue using round-robin across agents
   */
  dequeueRoundRobin(): QueuedExecution | undefined {
    if (this.agentOrder.length === 0) return undefined;

    const startIndex = this.currentAgentIndex;
    let attempts = 0;

    while (attempts < this.agentOrder.length) {
      const agentId = this.agentOrder[this.currentAgentIndex];
      const queue = this.queues.get(agentId);
      
      if (queue && !queue.isEmpty()) {
        const execution = queue.dequeue();
        if (execution) {
          this.totalSize--;
          return execution;
        }
      }

      // Move to next agent
      this.currentAgentIndex = (this.currentAgentIndex + 1) % this.agentOrder.length;
      attempts++;
    }

    return undefined;
  }

  /**
   * Dequeue highest priority regardless of agent
   */
  dequeueHighestPriority(): QueuedExecution | undefined {
    // Find highest priority across all agents
    let best: QueuedExecution | undefined;
    let bestAgent: string | undefined;

    for (const [agentId, queue] of this.queues) {
      const candidate = queue.peek();
      if (!candidate) continue;
      
      if (!best || PRIORITY_WEIGHTS[candidate.priority] > PRIORITY_WEIGHTS[best.priority]) {
        best = candidate;
        bestAgent = agentId;
      }
    }

    if (best && bestAgent) {
      const queue = this.queues.get(bestAgent);
      if (queue) {
        queue.remove(best.id);
        this.totalSize--;
      }
    }

    return best;
  }

  /**
   * Get size for specific agent
   */
  getAgentSize(agentId: string): number {
    return this.queues.get(agentId)?.getSize() ?? 0;
  }

  /**
   * Get total size
   */
  getSize(): number {
    return this.totalSize;
  }

  /**
   * Check if empty
   */
  isEmpty(): boolean {
    return this.totalSize === 0;
  }

  /**
   * Get all agent IDs
   */
  getAgents(): string[] {
    return [...this.agentOrder];
  }

  /**
   * Get per-agent counts
   */
  getPerAgentCounts(): Map<string, number> {
    const counts = new Map<string, number>();
    for (const [agentId, queue] of this.queues) {
      counts.set(agentId, queue.getSize());
    }
    return counts;
  }

  /**
   * Clear all queues
   */
  clear(): void {
    this.queues.clear();
    this.agentOrder = [];
    this.currentAgentIndex = 0;
    this.totalSize = 0;
  }
}

// ============================================
// RETRY QUEUE
// ============================================

/**
 * Retry queue with delay support
 */
class RetryQueue {
  private entries: Array<{
    execution: QueuedExecution;
    retryAt: number;
  }> = [];
  
  private totalSize = 0;

  /**
   * Schedule a retry
   */
  scheduleRetry(execution: QueuedExecution, delayMs: number): void {
    this.entries.push({
      execution,
      retryAt: Date.now() + delayMs,
    });
    this.totalSize++;
  }

  /**
   * Get executions ready for retry
   */
  getReadyForRetry(): QueuedExecution[] {
    const now = Date.now();
    const ready: QueuedExecution[] = [];
    
    // Filter and remove ready entries
    this.entries = this.entries.filter(entry => {
      if (entry.retryAt <= now) {
        ready.push(entry.execution);
        this.totalSize--;
        return false;
      }
      return true;
    });

    return ready;
  }

  /**
   * Get size
   */
  getSize(): number {
    return this.totalSize;
  }

  /**
   * Check if empty
   */
  isEmpty(): boolean {
    return this.totalSize === 0;
  }

  /**
   * Clear
   */
  clear(): void {
    this.entries = [];
    this.totalSize = 0;
  }
}

// ============================================
// QUEUE MANAGER
// ============================================

/**
 * QueueManager - Central queue management
 * 
 * Manages multiple queue types:
 *   - Ready queue (priority + agent queues)
 *   - Retry queue (delayed retry scheduling)
 *   - Waiting queue (dependency waiting)
 *   - Running set (currently executing)
 */
export class QueueManager {
  // Main queues
  private readyQueue: PriorityQueue;
  private agentQueues: AgentQueue;
  private retryQueue: RetryQueue;
  private waitingQueue: PriorityQueue;
  
  // Running executions
  private runningSet: Map<string, QueuedExecution> = new Map();
  
  // Configuration
  private maxQueueSize: number;
  private fairnessEnabled: boolean;
  
  // Event listener
  private eventListener?: SchedulerEventListener;

  constructor(config?: {
    maxQueueSize?: number;
    fairnessEnabled?: boolean;
    eventListener?: SchedulerEventListener;
  }) {
    this.readyQueue = new PriorityQueue();
    this.agentQueues = new AgentQueue();
    this.retryQueue = new RetryQueue();
    this.waitingQueue = new PriorityQueue();
    
    this.maxQueueSize = config?.maxQueueSize ?? 10000;
    this.fairnessEnabled = config?.fairnessEnabled ?? true;
    this.eventListener = config?.eventListener;
  }

  // ============================================
  // ENQUEUE OPERATIONS
  // ============================================

  /**
   * Add execution to ready queue
   */
  enqueueReady(execution: QueuedExecution): boolean {
    // Check queue size limit
    if (this.getTotalQueued() >= this.maxQueueSize) {
      this.emitEvent({
        type: 'queue_overflow',
        timestamp: Date.now(),
        executionId: execution.id,
        agentId: execution.agentId,
      });
      return false;
    }

    // Add to both priority queue and agent queue
    this.readyQueue.enqueue(execution);
    this.agentQueues.enqueue(execution);

    this.emitEvent({
      type: 'execution_queued',
      timestamp: Date.now(),
      executionId: execution.id,
      agentId: execution.agentId,
      details: { queue: 'READY', priority: execution.priority },
    });

    return true;
  }

  /**
   * Add execution to retry queue
   */
  enqueueRetry(execution: QueuedExecution, delayMs: number): void {
    execution.attemptCount++;
    this.retryQueue.scheduleRetry(execution, delayMs);

    this.emitEvent({
      type: 'execution_retry_scheduled',
      timestamp: Date.now(),
      executionId: execution.id,
      agentId: execution.agentId,
      details: { delay: delayMs, attempt: execution.attemptCount },
    });
  }

  /**
   * Add execution to waiting queue
   */
  enqueueWaiting(execution: QueuedExecution): void {
    this.waitingQueue.enqueue(execution);
  }

  /**
   * Mark execution as running
   */
  markRunning(execution: QueuedExecution): void {
    execution.scheduledAt = Date.now();
    this.runningSet.set(execution.id, execution);
  }

  // ============================================
  // DEQUEUE OPERATIONS
  // ============================================

  /**
   * Get next execution to run
   * 
   * Uses round-robin if fairness enabled, otherwise priority-only
   */
  dequeueNext(): QueuedExecution | undefined {
    // First check for retries ready
    const retries = this.retryQueue.getReadyForRetry();
    for (const retry of retries) {
      this.readyQueue.enqueue(retry);
      this.agentQueues.enqueue(retry);
    }

    // Get next based on fairness setting
    let next: QueuedExecution | undefined;
    
    if (this.fairnessEnabled) {
      next = this.agentQueues.dequeueRoundRobin();
      // Also remove from priority queue
      if (next) {
        this.readyQueue.remove(next.id);
      }
    } else {
      next = this.readyQueue.dequeue();
      // Also remove from agent queue (we'd need to track this better)
    }

    if (next) {
      next.waitTime = Date.now() - next.enqueuedAt;
    }

    return next;
  }

  /**
   * Get next from waiting queue
   */
  dequeueWaiting(): QueuedExecution | undefined {
    return this.waitingQueue.dequeue();
  }

  // ============================================
  // RUNNING MANAGEMENT
  // ============================================

  /**
   * Mark execution as completed
   */
  markCompleted(id: string): QueuedExecution | undefined {
    const execution = this.runningSet.get(id);
    if (execution) {
      this.runningSet.delete(id);
      this.emitEvent({
        type: 'execution_completed',
        timestamp: Date.now(),
        executionId: id,
        agentId: execution.agentId,
      });
    }
    return execution;
  }

  /**
   * Mark execution as failed
   */
  markFailed(id: string, error?: string): QueuedExecution | undefined {
    const execution = this.runningSet.get(id);
    if (execution) {
      execution.lastError = error;
      this.runningSet.delete(id);
      this.emitEvent({
        type: 'execution_failed',
        timestamp: Date.now(),
        executionId: id,
        agentId: execution.agentId,
        details: { error },
      });
    }
    return execution;
  }

  // ============================================
  // QUERIES
  // ============================================

  /**
   * Get total queued count
   */
  getTotalQueued(): number {
    return this.readyQueue.getSize() + 
           this.retryQueue.getSize() + 
           this.waitingQueue.getSize();
  }

  /**
   * Get running count
   */
  getRunningCount(): number {
    return this.runningSet.size;
  }

  /**
   * Check if execution is running
   */
  isRunning(id: string): boolean {
    return this.runningSet.has(id);
  }

  /**
   * Get running execution
   */
  getRunning(id: string): QueuedExecution | undefined {
    return this.runningSet.get(id);
  }

  /**
   * Get all running executions
   */
  getAllRunning(): QueuedExecution[] {
    return Array.from(this.runningSet.values());
  }

  /**
   * Get queue statistics
   */
  getStats(): QueueStats {
    const now = Date.now();
    
    // Calculate wait times
    const readyExecutions = this.readyQueue.getAll();
    const waitTimes = readyExecutions.map(e => now - e.enqueuedAt);
    
    const avgWaitTime = waitTimes.length > 0
      ? waitTimes.reduce((a, b) => a + b, 0) / waitTimes.length
      : 0;
    
    const maxWaitTime = waitTimes.length > 0
      ? Math.max(...waitTimes)
      : 0;

    // Per-agent counts
    const perAgent = this.agentQueues.getPerAgentCounts();

    // Per-priority counts
    const perPriority: Map<ExecutionPriority, number> = new Map([
      ['CRITICAL', this.readyQueue.getPrioritySize('CRITICAL')],
      ['HIGH', this.readyQueue.getPrioritySize('HIGH')],
      ['NORMAL', this.readyQueue.getPrioritySize('NORMAL')],
      ['LOW', this.readyQueue.getPrioritySize('LOW')],
    ]);

    return {
      readySize: this.readyQueue.getSize(),
      retrySize: this.retryQueue.getSize(),
      waitingSize: this.waitingQueue.getSize(),
      runningSize: this.runningSet.size,
      
      totalQueued: this.getTotalQueued(),
      totalRunning: this.runningSet.size,
      
      avgWaitTime,
      maxWaitTime,
      
      perAgent,
      perPriority,
    };
  }

  /**
   * Get running executions for specific agent
   */
  getAgentRunningCount(agentId: string): number {
    let count = 0;
    for (const execution of this.runningSet.values()) {
      if (execution.agentId === agentId) {
        count++;
      }
    }
    return count;
  }

  // ============================================
  // MAINTENANCE
  // ============================================

  /**
   * Apply aging to prevent starvation
   */
  applyAging(thresholdMs: number, boostAmount: number): number {
    const now = Date.now();
    let boosted = 0;

    // Get all ready executions
    const executions = this.readyQueue.getAll();
    
    for (const execution of executions) {
      const waitTime = now - execution.enqueuedAt;
      
      // Check if aging threshold exceeded
      if (waitTime > thresholdMs) {
        // Boost priority
        execution.priorityBoost += boostAmount;
        boosted++;
      }
    }

    return boosted;
  }

  /**
   * Clear all queues
   */
  clear(): void {
    this.readyQueue.clear();
    this.agentQueues.clear();
    this.retryQueue.clear();
    this.waitingQueue.clear();
    this.runningSet.clear();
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

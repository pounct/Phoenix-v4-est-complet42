/**
 * Phoenix v4 - RC-7: Scheduler Integration
 * 
 * BRIDGE BETWEEN SCHEDULER AND EXECUTION KERNEL
 * 
 * This module connects the scheduler to the execution kernel,
 * enabling controlled execution with fairness, priority, and
 * concurrency management.
 */

import {
  Execution,
  ExecutionLifecycleState,
  isActiveState,
} from '../core/runtime_execution_model';
import {
  ExecutionKernel,
} from '../core/runtime_control_layer';
import {
  SchedulerCore,
  QueuedExecution,
  ExecutionPriority,
  ScheduleResult,
  SchedulerMetrics,
  SchedulerHealthReport,
  createScheduler,
} from './index';

// ============================================
// SCHEDULER-KERNEL INTEGRATION
// ============================================

/**
 * SchedulerKernelIntegration - Bridges scheduler and kernel
 * 
 * Responsibilities:
 *   1. Translate kernel executions to scheduler queue
 *   2. Handle scheduler dispatch to kernel execution
 *   3. Report execution completion back to scheduler
 *   4. Maintain execution state consistency
 */
export class SchedulerKernelIntegration {
  private scheduler: SchedulerCore;
  private kernel: ExecutionKernel;
  
  // Execution tracking
  private executionMap: Map<string, {
    execution: Execution;
    queuedExecution: QueuedExecution;
    startedAt?: number;
  }> = new Map();
  
  // Agent ID extraction
  private agentIdMap: Map<string, string> = new Map();

  constructor(kernel: ExecutionKernel, config?: {
    maxConcurrency?: number;
    maxPerAgent?: number;
    tickIntervalMs?: number;
  }) {
    this.kernel = kernel;
    
    // Create scheduler
    this.scheduler = createScheduler({
      concurrency: {
        maxGlobal: config?.maxConcurrency ?? 20,
        maxPerAgent: config?.maxPerAgent ?? 5,
      },
      tickIntervalMs: config?.tickIntervalMs ?? 100,
    });
    
    // Set execution handler
    this.scheduler.setExecutionHandler(async (queued) => {
      return this.handleExecution(queued);
    });
  }

  // ============================================
  // SUBMISSION
  // ============================================

  /**
   * Submit execution for scheduled execution
   */
  submit(
    execution: Execution,
    options?: {
      priority?: ExecutionPriority;
      agentId?: string;
    }
  ): ScheduleResult {
    // Extract agent ID
    const agentId = options?.agentId ?? 
                    this.agentIdMap.get(execution.id) ?? 
                    execution.agentDefinition.id;
    
    // Create queued execution
    const queuedExecution: QueuedExecution = {
      id: execution.id,
      agentId,
      priority: options?.priority ?? 'NORMAL',
      enqueuedAt: Date.now(),
      attemptCount: 0,
      capabilities: execution.agentDefinition.capabilities,
      waitTime: 0,
      priorityBoost: 0,
    };
    
    // Store mapping
    this.executionMap.set(execution.id, {
      execution,
      queuedExecution,
    });
    
    // Submit to scheduler
    const result = this.scheduler.submit({
      id: execution.id,
      agentId,
      priority: queuedExecution.priority,
      capabilities: queuedExecution.capabilities,
    });
    
    return result;
  }

  /**
   * Handle scheduled execution
   */
  private async handleExecution(queued: QueuedExecution): Promise<{
    success: boolean;
    error?: string;
  }> {
    const mapping = this.executionMap.get(queued.id);
    if (!mapping) {
      return { success: false, error: 'Execution not found' };
    }
    
    const { execution } = mapping;
    mapping.startedAt = Date.now();
    
    try {
      // Start execution via kernel
      const startResult = this.kernel.getController().startExecution(execution.id);
      
      if (!startResult.success) {
        return { success: false, error: startResult.error };
      }
      
      // Wait for completion (with timeout)
      const result = await this.waitForCompletion(execution.id, 30000);
      
      return result;
    } catch (error) {
      return { 
        success: false, 
        error: error instanceof Error ? error.message : String(error) 
      };
    }
  }

  /**
   * Wait for execution completion
   */
  private async waitForCompletion(
    executionId: string,
    timeoutMs: number
  ): Promise<{ success: boolean; error?: string }> {
    return new Promise((resolve) => {
      const startTime = Date.now();
      
      const checkCompletion = () => {
        const mapping = this.executionMap.get(executionId);
        if (!mapping) {
          resolve({ success: false, error: 'Execution not found' });
          return;
        }
        
        const status = this.kernel.getStatus(executionId);
        
        if (!status) {
          resolve({ success: false, error: 'Execution not found in kernel' });
          return;
        }
        
        const state = status.execution?.lifecycleState;
        
        // Check for completion
        if (state === 'COMPLETED') {
          resolve({ success: true });
          return;
        }
        
        if (state === 'FAILED' || state === 'TERMINATED') {
          resolve({ 
            success: false, 
            error: status.execution?.failure?.message ?? `Execution ${state}` 
          });
          return;
        }
        
        // Check timeout
        if (Date.now() - startTime > timeoutMs) {
          resolve({ success: false, error: 'Execution timeout' });
          return;
        }
        
        // Continue polling
        setTimeout(checkCompletion, 100);
      };
      
      checkCompletion();
    });
  }

  // ============================================
  // LIFECYCLE
  // ============================================

  /**
   * Start scheduler
   */
  start(): void {
    this.scheduler.start();
  }

  /**
   * Stop scheduler
   */
  stop(): void {
    this.scheduler.stop();
  }

  /**
   * Check if running
   */
  isRunning(): boolean {
    return this.scheduler.isRunning();
  }

  // ============================================
  // CONTROL
  // ============================================

  /**
   * Pause scheduler
   */
  pause(): void {
    this.scheduler.pause();
  }

  /**
   * Resume scheduler
   */
  resume(): void {
    this.scheduler.resume();
  }

  /**
   * Cancel execution
   */
  cancel(executionId: string): boolean {
    // Cancel from scheduler
    const schedulerCancelled = this.scheduler.cancel(executionId);
    
    // Cancel from kernel
    if (!schedulerCancelled) {
      const result = this.kernel.getController().cancelExecution(executionId);
      return result.success;
    }
    
    return schedulerCancelled;
  }

  // ============================================
  // METRICS & STATUS
  // ============================================

  /**
   * Get scheduler metrics
   */
  getMetrics(): SchedulerMetrics {
    return this.scheduler.getMetrics();
  }

  /**
   * Get health report
   */
  getHealthReport(): SchedulerHealthReport {
    return this.scheduler.getHealthReport();
  }

  /**
   * Get execution count
   */
  getExecutionCount(): {
    queued: number;
    running: number;
    completed: number;
    failed: number;
  } {
    const state = this.scheduler.getState();
    const stats = this.kernel.getStats();
    
    return {
      queued: state.queues.ready + state.queues.retry + state.queues.waiting,
      running: state.queues.running,
      completed: stats.completedExecutions,
      failed: stats.failedExecutions + stats.terminatedExecutions,
    };
  }

  /**
   * Get scheduler instance
   */
  getScheduler(): SchedulerCore {
    return this.scheduler;
  }

  /**
   * Get kernel instance
   */
  getKernel(): ExecutionKernel {
    return this.kernel;
  }

  // ============================================
  // CLEANUP
  // ============================================

  /**
   * Clear all queues
   */
  clear(): void {
    this.scheduler.reset();
    this.executionMap.clear();
  }

  /**
   * Shutdown
   */
  shutdown(): void {
    this.stop();
    this.clear();
  }
}

// ============================================
// FACTORY
// ============================================

/**
 * Create scheduler-kernel integration
 */
export function createSchedulerKernelIntegration(
  kernel: ExecutionKernel,
  config?: {
    maxConcurrency?: number;
    maxPerAgent?: number;
    tickIntervalMs?: number;
  }
): SchedulerKernelIntegration {
  return new SchedulerKernelIntegration(kernel, config);
}

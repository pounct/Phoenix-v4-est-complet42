/**
 * Phoenix v4 - RC-6.6: Execution Finalizer (Enhanced)
 * 
 * THE RECOVERY LAYER THAT ELIMINATES "SCARS"
 * 
 * Architect's Insight:
 *   "A mature runtime doesn't just TERMINATE executions.
 *    It FINALIZES → ARCHIVES → PURGES them.
 *    
 *    The goal: Phoenix returns to a clean state after destruction.
 *    No cicatrices (scars). No residue. Perfect recovery."
 * 
 * Critical Checks Added (per senior architect feedback):
 *   1. Reference Leak Check - No dangling references in maps/sets
 *   2. Async Cleanup - Cancel all timers, promises, abort controllers
 *   3. State Normalization - ARCHIVED state before purge
 *   4. Idempotency Guard - Safe to call finalize multiple times
 * 
 * This module implements the complete execution lifecycle:
 *   TERMINATED → FINALIZING → FINALIZED → ARCHIVED → PURGED
 */

import {
  Execution,
  ExecutionLifecycleState,
  ExecutionMetrics,
  TraceEntry,
  ExecutionDomain,
  ExecutionBudget,
  ProgressState,
  ExecutionContext,
} from './runtime_execution_model';

// ============================================
// EXTENDED LIFECYCLE STATES
// ============================================

/**
 * Extended lifecycle states for mature runtime
 * 
 * The complete lifecycle:
 *   CREATED → READY → RUNNING → TERMINATED → FINALIZING → FINALIZED → ARCHIVED → PURGED
 */
export type ExtendedLifecycleState = 
  | ExecutionLifecycleState
  | 'FINALIZING'   // Cleanup in progress
  | 'ARCHIVED';    // Archived, ready for purge

/**
 * Extended valid transitions
 */
export const MATURE_LIFECYCLE_TRANSITIONS: Record<string, string[]> = {
  'CREATED':     ['VALIDATED', 'FAILED'],
  'VALIDATED':   ['READY', 'FAILED'],
  'READY':       ['SCHEDULED', 'FAILED', 'TERMINATED'],
  'SCHEDULED':   ['RUNNING', 'TERMINATED'],
  'RUNNING':     ['WAITING', 'RETRYING', 'COMPLETED', 'FAILED', 'TERMINATED'],
  'WAITING':     ['RUNNING', 'RETRYING', 'FAILED', 'TERMINATED'],
  'RETRYING':    ['RUNNING', 'WAITING', 'FAILED', 'TERMINATED'],
  'COMPLETED':   ['FINALIZING'],
  'FAILED':      ['FINALIZING'],
  'TERMINATED':  ['FINALIZING'],
  'FINALIZING':  ['FINALIZED'],
  'FINALIZED':   ['ARCHIVED'],
  'ARCHIVED':    ['PURGED'],
  'CLEANED':     [],  // Legacy terminal
};

// ============================================
// EXECUTION ARCHIVE
// ============================================

/**
 * ExecutionArchive - Stores execution history for observability
 */
export interface ExecutionArchive {
  id: string;
  agentType: string;
  goal: string;
  
  // Timing
  createdAt: number;
  startedAt: number;
  completedAt: number;
  duration: number;
  
  // Outcome
  lifecycleState: string;
  success: boolean;
  failureReason?: string;
  
  // Metrics summary
  totalSteps: number;
  totalRetries: number;
  totalCapabilityCalls: number;
  memoryPeakMB: number;
  
  // Archive metadata
  archivedAt: number;
  archiveReason: string;
  finalizedAt?: number;
  purgedAt?: number;
}

/**
 * Archive store (in-memory, bounded)
 */
class ArchiveStore {
  private archives: Map<string, ExecutionArchive> = new Map();
  private maxSize: number = 1000;

  add(archive: ExecutionArchive): void {
    if (this.archives.size >= this.maxSize) {
      const oldest = this.archives.keys().next().value;
      if (oldest) {
        this.archives.delete(oldest);
      }
    }
    this.archives.set(archive.id, archive);
  }

  get(id: string): ExecutionArchive | undefined {
    return this.archives.get(id);
  }

  has(id: string): boolean {
    return this.archives.has(id);
  }

  getAll(): ExecutionArchive[] {
    return Array.from(this.archives.values());
  }

  clear(): void {
    this.archives.clear();
  }

  getSize(): number {
    return this.archives.size;
  }

  markPurged(id: string): void {
    const archive = this.archives.get(id);
    if (archive) {
      archive.purgedAt = Date.now();
    }
  }
}

const archiveStore = new ArchiveStore();

// ============================================
// ASYNC HANDLE TRACKER
// ============================================

/**
 * Tracks all async handles associated with an execution
 * This is CRITICAL for clean recovery
 */
interface AsyncHandles {
  timeouts: Set<NodeJS.Timeout>;
  intervals: Set<NodeJS.Timeout>;
  abortControllers: Set<AbortController>;
  listeners: Map<EventTarget, Map<string, EventListener>>;
}

/**
 * Global registry of async handles per execution
 */
class AsyncHandleRegistry {
  private handles: Map<string, AsyncHandles> = new Map();

  /**
   * Register an execution's async handles
   */
  registerExecution(executionId: string): void {
    this.handles.set(executionId, {
      timeouts: new Set(),
      intervals: new Set(),
      abortControllers: new Set(),
      listeners: new Map(),
    });
  }

  /**
   * Track a timeout
   */
  trackTimeout(executionId: string, timeout: NodeJS.Timeout): void {
    const handles = this.handles.get(executionId);
    if (handles) {
      handles.timeouts.add(timeout);
    }
  }

  /**
   * Track an interval
   */
  trackInterval(executionId: string, interval: NodeJS.Timeout): void {
    const handles = this.handles.get(executionId);
    if (handles) {
      handles.intervals.add(interval);
    }
  }

  /**
   * Track an abort controller
   */
  trackAbortController(executionId: string, controller: AbortController): void {
    const handles = this.handles.get(executionId);
    if (handles) {
      handles.abortControllers.add(controller);
    }
  }

  /**
   * Track an event listener
   */
  trackListener(
    executionId: string,
    target: EventTarget,
    event: string,
    listener: EventListener
  ): void {
    const handles = this.handles.get(executionId);
    if (handles) {
      if (!handles.listeners.has(target)) {
        handles.listeners.set(target, new Map());
      }
      handles.listeners.get(target)!.set(event, listener);
    }
  }

  /**
   * Cancel all async handles for an execution
   * THIS IS THE KEY METHOD FOR CLEAN RECOVERY
   */
  cancelAll(executionId: string): {
    cancelled: number;
    details: {
      timeouts: number;
      intervals: number;
      abortControllers: number;
      listeners: number;
    };
  } {
    const handles = this.handles.get(executionId);
    if (!handles) {
      return {
        cancelled: 0,
        details: { timeouts: 0, intervals: 0, abortControllers: 0, listeners: 0 },
      };
    }

    let cancelled = 0;
    const details = { timeouts: 0, intervals: 0, abortControllers: 0, listeners: 0 };

    // Clear all timeouts
    handles.timeouts.forEach((timeout) => {
      clearTimeout(timeout);
      cancelled++;
      details.timeouts++;
    });
    handles.timeouts.clear();

    // Clear all intervals
    handles.intervals.forEach((interval) => {
      clearInterval(interval);
      cancelled++;
      details.intervals++;
    });
    handles.intervals.clear();

    // Abort all abort controllers
    handles.abortControllers.forEach((controller) => {
      if (!controller.signal.aborted) {
        controller.abort();
        cancelled++;
        details.abortControllers++;
      }
    });
    handles.abortControllers.clear();

    // Remove all event listeners
    handles.listeners.forEach((events, target) => {
      events.forEach((listener, event) => {
        target.removeEventListener(event, listener);
        cancelled++;
        details.listeners++;
      });
    });
    handles.listeners.clear();

    // Remove from registry
    this.handles.delete(executionId);

    return { cancelled, details };
  }

  /**
   * Check if execution has any active async handles
   */
  hasActiveHandles(executionId: string): boolean {
    const handles = this.handles.get(executionId);
    if (!handles) return false;

    return (
      handles.timeouts.size > 0 ||
      handles.intervals.size > 0 ||
      handles.abortControllers.size > 0 ||
      handles.listeners.size > 0
    );
  }

  /**
   * Get count of active handles
   */
  getActiveHandleCount(executionId: string): number {
    const handles = this.handles.get(executionId);
    if (!handles) return 0;

    return (
      handles.timeouts.size +
      handles.intervals.size +
      handles.abortControllers.size +
      handles.listeners.size
    );
  }

  /**
   * Clear all handles (for testing)
   */
  clear(): void {
    this.handles.forEach((_, executionId) => {
      this.cancelAll(executionId);
    });
  }
}

const asyncHandleRegistry = new AsyncHandleRegistry();

// ============================================
// EXECUTION FINALIZER
// ============================================

/**
 * ExecutionFinalizer - The Recovery Layer
 * 
 * "Survives attacks AND fully recovers"
 * 
 * Key Principles:
 *   1. IDEMPOTENT - Safe to call multiple times
 *   2. COMPLETE - Cleans all resources
 *   3. VERIFIABLE - Can check for leaks
 */
export class ExecutionFinalizer {
  // Internal tracking stores
  private budgets: Map<string, ExecutionBudget> = new Map();
  private metrics: Map<string, ExecutionMetrics> = new Map();
  private traces: Map<string, TraceEntry[]> = new Map();
  private contexts: Map<string, ExecutionContext> = new Map();
  private domains: Map<string, ExecutionDomain> = new Map();
  private progressStates: Map<string, ProgressState> = new Map();
  
  // FINALIZED tracking for idempotency
  private finalizedExecutions: Set<string> = new Set();
  private archivedExecutions: Set<string> = new Set();
  private purgedExecutions: Set<string> = new Set();

  /**
   * Finalize an execution (IDEMPOTENT)
   * 
   * Safe to call multiple times - will only finalize once.
   * 
   * This is called after TERMINATED, before ARCHIVED.
   * It releases all resources and archives state.
   */
  finalize(execution: Execution): {
    success: boolean;
    execution: Execution;
    archive: ExecutionArchive | null;
    error?: string;
    wasAlreadyFinalized: boolean;
  } {
    // IDEMPOTENCY GUARD
    if (this.finalizedExecutions.has(execution.id)) {
      return {
        success: true,
        execution,
        archive: archiveStore.get(execution.id) || null,
        wasAlreadyFinalized: true,
      };
    }

    try {
      // CRITICAL: Capture terminal state BEFORE changing it
      // This preserves whether execution was TERMINATED, FAILED, or COMPLETED
      const terminalLifecycleState = execution.lifecycleState;
      
      // Mark as finalizing
      (execution as Record<string, unknown>).lifecycleState = 'FINALIZING';

      // Step 1: Cancel ALL async handles (CRITICAL)
      const asyncCleanup = asyncHandleRegistry.cancelAll(execution.id);

      // Step 2: Archive metrics before cleanup (with captured terminal state)
      const archive = this.createArchive(execution, terminalLifecycleState);

      // Step 3: Cleanup context
      this.cleanupContext(execution);

      // Step 4: Cleanup budgets
      this.cleanupBudgets(execution);

      // Step 5: Cleanup progress tracker
      this.cleanupProgress(execution);

      // Step 6: Cleanup capabilities
      this.cleanupCapabilities(execution);

      // Step 7: Archive trace
      this.archiveTrace(execution);

      // Step 8: Cleanup domain
      this.cleanupDomain(execution);

      // Step 9: Reset metrics
      this.resetMetrics(execution);

      // Step 10: Store archive
      archive.finalizedAt = Date.now();
      archiveStore.add(archive);

      // Mark as finalized
      (execution as Record<string, unknown>).lifecycleState = 'FINALIZED';
      this.finalizedExecutions.add(execution.id);

      return {
        success: true,
        execution,
        archive,
        wasAlreadyFinalized: false,
      };
    } catch (error) {
      return {
        success: false,
        execution,
        archive: null,
        error: error instanceof Error ? error.message : String(error),
        wasAlreadyFinalized: false,
      };
    }
  }

  /**
   * Archive an execution (state normalization)
   * 
   * After this, execution is marked ARCHIVED and ready for purge.
   */
  archive(execution: Execution): {
    success: boolean;
    archiveId: string;
    error?: string;
  } {
    // IDEMPOTENCY GUARD
    if (this.archivedExecutions.has(execution.id)) {
      return { success: true, archiveId: execution.id };
    }

    // Must be FINALIZED first
    if (!this.finalizedExecutions.has(execution.id)) {
      // Auto-finalize
      const finalizeResult = this.finalize(execution);
      if (!finalizeResult.success) {
        return {
          success: false,
          archiveId: execution.id,
          error: finalizeResult.error,
        };
      }
    }

    // Mark as ARCHIVED
    (execution as Record<string, unknown>).lifecycleState = 'ARCHIVED';
    this.archivedExecutions.add(execution.id);

    return { success: true, archiveId: execution.id };
  }

  /**
   * Purge an execution from runtime (COMPLETE CLEANUP)
   * 
   * This removes ALL traces of the execution from active memory.
   */
  purge(execution: Execution): {
    success: boolean;
    archiveId: string;
    error?: string;
    wasAlreadyPurged: boolean;
  } {
    // IDEMPOTENCY GUARD
    if (this.purgedExecutions.has(execution.id)) {
      return {
        success: true,
        archiveId: execution.id,
        wasAlreadyPurged: true,
      };
    }

    try {
      const archiveId = execution.id;

      // Ensure finalized first
      if (!this.finalizedExecutions.has(execution.id)) {
        this.finalize(execution);
      }

      // Ensure archived
      if (!this.archivedExecutions.has(execution.id)) {
        this.archive(execution);
      }

      // Cancel any remaining async handles
      asyncHandleRegistry.cancelAll(archiveId);

      // Remove from all internal stores
      this.budgets.delete(archiveId);
      this.metrics.delete(archiveId);
      this.traces.delete(archiveId);
      this.contexts.delete(archiveId);
      this.domains.delete(archiveId);
      this.progressStates.delete(archiveId);

      // Clear execution object references COMPLETELY
      execution.context = this.createEmptyContext(archiveId);
      execution.domain = null;
      execution.controller = null;
      execution.trace = { entries: [], maxSize: 0, currentSize: 0 };
      execution.progressState = this.createEmptyProgressState();
      execution.failure = null;

      // Mark as purged
      this.purgedExecutions.add(archiveId);
      archiveStore.markPurged(archiveId);

      return {
        success: true,
        archiveId,
        wasAlreadyPurged: false,
      };
    } catch (error) {
      return {
        success: false,
        archiveId: execution.id,
        error: error instanceof Error ? error.message : String(error),
        wasAlreadyPurged: false,
      };
    }
  }

  /**
   * Complete lifecycle: TERMINATED → FINALIZED → ARCHIVED → PURGED
   */
  terminateAndPurge(execution: Execution): {
    success: boolean;
    archive: ExecutionArchive | null;
    error?: string;
    steps: {
      finalized: boolean;
      archived: boolean;
      purged: boolean;
    };
    wasAlreadyProcessed: boolean;  // NEW: Indicates idempotency
  } {
    const steps = { finalized: false, archived: false, purged: false };
    let wasAlreadyProcessed = false;

    // Check if already purged (full idempotency)
    if (this.purgedExecutions.has(execution.id)) {
      return {
        success: true,
        archive: archiveStore.get(execution.id) || null,
        steps: { finalized: false, archived: false, purged: false },
        wasAlreadyProcessed: true,
      };
    }

    // Step 1: Finalize
    const finalizeResult = this.finalize(execution);
    if (!finalizeResult.success) {
      return {
        success: false,
        archive: null,
        error: finalizeResult.error,
        steps,
        wasAlreadyProcessed: false,
      };
    }
    // Only mark as finalized if it wasn't already
    steps.finalized = !finalizeResult.wasAlreadyFinalized;
    wasAlreadyProcessed = finalizeResult.wasAlreadyFinalized;

    // Step 2: Archive
    const archiveResult = this.archive(execution);
    if (!archiveResult.success) {
      return {
        success: false,
        archive: finalizeResult.archive,
        error: archiveResult.error,
        steps,
        wasAlreadyProcessed: false,
      };
    }
    steps.archived = !wasAlreadyProcessed;

    // Step 3: Purge
    const purgeResult = this.purge(execution);
    if (!purgeResult.success) {
      return {
        success: false,
        archive: finalizeResult.archive,
        error: purgeResult.error,
        steps,
        wasAlreadyProcessed: false,
      };
    }
    steps.purged = !purgeResult.wasAlreadyPurged && !wasAlreadyProcessed;

    return {
      success: true,
      archive: finalizeResult.archive,
      steps,
      wasAlreadyProcessed,
    };
  }

  // ============================================
  // CLEANUP METHODS
  // ============================================

  private cleanupContext(execution: Execution): void {
    const context = execution.context;
    if (context.memory) context.memory = {};
    if (context.decisions) context.decisions = [];
    if (context.plan) context.plan = null;
    if (context.results) context.results = [];
    if (context.intermediateState) context.intermediateState = {};
    if (context.tasks) context.tasks = [];
    context.currentTask = null;
  }

  private cleanupBudgets(execution: Execution): void {
    this.budgets.set(execution.id, { ...execution.budget });
    execution.budget.usedTimeMs = 0;
    execution.budget.usedMemoryBytes = 0;
    execution.budget.usedRetries = 0;
    execution.budget.usedSteps = 0;
    execution.budget.usedTraceSize = 0;
    execution.budget.usedCapabilityCalls = 0;
  }

  private cleanupProgress(execution: Execution): void {
    this.progressStates.set(execution.id, { ...execution.progressState });
    execution.progressState.stateFingerprints = [];
    execution.progressState.decisionHashes = [];
    execution.progressState.repeatedDecisions = 0;
    execution.progressState.noProgressCycles = 0;
    execution.progressState.totalProgress = 0;
    execution.progressState.isStagnant = false;
    execution.progressState.isLooping = false;
  }

  private cleanupCapabilities(execution: Execution): void {
    if (execution.domain?.isolatedCapabilities) {
      execution.domain.isolatedCapabilities.clear();
    }
  }

  private archiveTrace(execution: Execution): void {
    if (execution.trace.entries.length > 0) {
      this.traces.set(execution.id, [...execution.trace.entries]);
    }
    execution.trace.entries = [];
    execution.trace.currentSize = 0;
  }

  private cleanupDomain(execution: Execution): void {
    if (execution.domain) {
      this.domains.set(execution.id, { ...execution.domain });
      execution.domain.isolatedState = {};
      execution.domain.isolatedTrace = [];
      execution.domain.active = false;
      execution.domain.healthy = false;
      execution.domain.faultBoundary.failures = [];
      execution.domain.faultBoundary.lastFailure = null;
    }
  }

  private resetMetrics(execution: Execution): void {
    this.metrics.set(execution.id, { ...execution.metrics });
    execution.metrics.startTime = 0;
    execution.metrics.endTime = null;
    execution.metrics.duration = 0;
    execution.metrics.retryCount = 0;
    execution.metrics.capabilityCalls = 0;
    execution.metrics.memoryPeak = 0;
    execution.metrics.stateTransitions = 0;
  }

  // ============================================
  // HELPER METHODS
  // ============================================

  private createArchive(execution: Execution, terminalLifecycleState?: string): ExecutionArchive {
    // Use the captured terminal state if provided, otherwise use current state
    const lifecycleState = terminalLifecycleState || execution.lifecycleState;
    
    return {
      id: execution.id,
      agentType: execution.agentDefinition.type,
      goal: execution.agentDefinition.goal,
      createdAt: execution.createdAt,
      startedAt: execution.metrics.startTime,
      completedAt: execution.metrics.endTime || Date.now(),
      duration: execution.metrics.duration,
      lifecycleState: lifecycleState,
      success: lifecycleState === 'COMPLETED',
      failureReason: execution.failure?.message,
      totalSteps: execution.budget.usedSteps,
      totalRetries: execution.metrics.retryCount,
      totalCapabilityCalls: execution.metrics.capabilityCalls,
      memoryPeakMB: execution.metrics.memoryPeak / (1024 * 1024),
      archivedAt: Date.now(),
      archiveReason: execution.failure?.type || 'normal_completion',
    };
  }

  private createEmptyContext(executionId: string): ExecutionContext {
    return {
      goal: '',
      tasks: [],
      currentTask: null,
      memory: {},
      decisions: [],
      plan: null,
      results: [],
      intermediateState: {},
      executionId,
      isolated: true,
    };
  }

  private createEmptyProgressState(): ProgressState {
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

  // ============================================
  // REFERENCE LEAK CHECK (CRITICAL)
  // ============================================

  /**
   * Check for reference leaks
   * 
   * This verifies NO dangling references remain after purge.
   */
  checkReferenceLeaks(executionId: string): {
    hasLeaks: boolean;
    leaks: string[];
  } {
    const leaks: string[] = [];

    // Check budget store
    if (this.budgets.has(executionId)) {
      leaks.push(`Budget still in store`);
    }

    // Check metrics store
    if (this.metrics.has(executionId)) {
      leaks.push(`Metrics still in store`);
    }

    // Check traces store
    if (this.traces.has(executionId)) {
      leaks.push(`Traces still in store`);
    }

    // Check contexts store
    if (this.contexts.has(executionId)) {
      leaks.push(`Context still in store`);
    }

    // Check domains store
    if (this.domains.has(executionId)) {
      leaks.push(`Domain still in store`);
    }

    // Check progress states store
    if (this.progressStates.has(executionId)) {
      leaks.push(`Progress state still in store`);
    }

    // Check async handles
    if (asyncHandleRegistry.hasActiveHandles(executionId)) {
      leaks.push(`Async handles still active: ${asyncHandleRegistry.getActiveHandleCount(executionId)}`);
    }

    return {
      hasLeaks: leaks.length > 0,
      leaks,
    };
  }

  /**
   * Full leak check across all executions
   */
  checkAllReferenceLeaks(): {
    totalLeaks: number;
    details: Record<string, string[]>;
  } {
    const details: Record<string, string[]> = {};
    let totalLeaks = 0;

    // Check all known execution IDs
    const allIds = new Set([
      ...this.budgets.keys(),
      ...this.metrics.keys(),
      ...this.traces.keys(),
      ...this.contexts.keys(),
      ...this.domains.keys(),
      ...this.progressStates.keys(),
    ]);

    allIds.forEach((id) => {
      const check = this.checkReferenceLeaks(id);
      if (check.hasLeaks) {
        details[id] = check.leaks;
        totalLeaks += check.leaks.length;
      }
    });

    return { totalLeaks, details };
  }

  // ============================================
  // DIAGNOSTICS
  // ============================================

  getArchive(executionId: string): ExecutionArchive | undefined {
    return archiveStore.get(executionId);
  }

  getAllArchives(): ExecutionArchive[] {
    return archiveStore.getAll();
  }

  isFinalized(executionId: string): boolean {
    return this.finalizedExecutions.has(executionId);
  }

  isArchived(executionId: string): boolean {
    return this.archivedExecutions.has(executionId);
  }

  isPurged(executionId: string): boolean {
    return this.purgedExecutions.has(executionId);
  }

  isRuntimeClean(): {
    clean: boolean;
    issues: string[];
    stats: {
      finalizedCount: number;
      archivedCount: number;
      purgedCount: number;
      storeSize: number;
    };
  } {
    const issues: string[] = [];

    if (this.budgets.size > 100) {
      issues.push(`${this.budgets.size} budget entries in memory`);
    }
    if (this.contexts.size > 100) {
      issues.push(`${this.contexts.size} context entries in memory`);
    }
    if (this.traces.size > 100) {
      issues.push(`${this.traces.size} trace entries in memory`);
    }
    if (archiveStore.getSize() > 900) {
      issues.push(`Archive store near capacity: ${archiveStore.getSize()}/1000`);
    }

    return {
      clean: issues.length === 0,
      issues,
      stats: {
        finalizedCount: this.finalizedExecutions.size,
        archivedCount: this.archivedExecutions.size,
        purgedCount: this.purgedExecutions.size,
        storeSize: archiveStore.getSize(),
      },
    };
  }

  clearAll(): void {
    archiveStore.clear();
    this.budgets.clear();
    this.metrics.clear();
    this.traces.clear();
    this.contexts.clear();
    this.domains.clear();
    this.progressStates.clear();
    this.finalizedExecutions.clear();
    this.archivedExecutions.clear();
    this.purgedExecutions.clear();
    asyncHandleRegistry.clear();
  }

  /**
   * Get async handle registry for external tracking
   */
  getAsyncHandleRegistry(): AsyncHandleRegistry {
    return asyncHandleRegistry;
  }
}

// ============================================
// RUNTIME CLEANLINESS CHECKER
// ============================================

/**
 * RuntimeCleanlinessChecker - Verifies runtime returns to clean state
 */
export class RuntimeCleanlinessChecker {
  private beforeSnapshot: {
    heapUsed: number;
    archiveSize: number;
    timestamp: number;
    finalizedCount: number;
    purgedCount: number;
  } | null = null;

  takeBeforeSnapshot(): void {
    const mem = process.memoryUsage();
    const finalizer = getExecutionFinalizer();
    const stats = finalizer.isRuntimeClean();

    this.beforeSnapshot = {
      heapUsed: mem.heapUsed,
      archiveSize: archiveStore.getSize(),
      timestamp: Date.now(),
      finalizedCount: stats.stats.finalizedCount,
      purgedCount: stats.stats.purgedCount,
    };
  }

  takeAfterSnapshotAndCompare(): {
    clean: boolean;
    heapGrowthMB: number;
    archiveGrowth: number;
    durationMs: number;
    issues: string[];
    referenceLeaks: {
      totalLeaks: number;
      details: Record<string, string[]>;
    };
  } {
    const issues: string[] = [];

    if (!this.beforeSnapshot) {
      return {
        clean: false,
        heapGrowthMB: 0,
        archiveGrowth: 0,
        durationMs: 0,
        issues: ['No before snapshot taken'],
        referenceLeaks: { totalLeaks: 0, details: {} },
      };
    }

    const mem = process.memoryUsage();
    const finalizer = getExecutionFinalizer();
    const heapGrowthMB = (mem.heapUsed - this.beforeSnapshot.heapUsed) / (1024 * 1024);
    const archiveGrowth = archiveStore.getSize() - this.beforeSnapshot.archiveSize;
    const durationMs = Date.now() - this.beforeSnapshot.timestamp;

    if (heapGrowthMB > 50) {
      issues.push(`Heap grew ${heapGrowthMB.toFixed(2)}MB (threshold: 50MB)`);
    }

    const cleanCheck = finalizer.isRuntimeClean();
    issues.push(...cleanCheck.issues);

    // Check for reference leaks
    const referenceLeaks = finalizer.checkAllReferenceLeaks();
    if (referenceLeaks.totalLeaks > 0) {
      issues.push(`Reference leaks detected: ${referenceLeaks.totalLeaks}`);
    }

    return {
      clean: issues.length === 0 && heapGrowthMB < 50 && referenceLeaks.totalLeaks === 0,
      heapGrowthMB,
      archiveGrowth,
      durationMs,
      issues,
      referenceLeaks,
    };
  }
}

// ============================================
// SINGLETON EXPORT
// ============================================

let finalizerInstance: ExecutionFinalizer | null = null;

export function getExecutionFinalizer(): ExecutionFinalizer {
  if (!finalizerInstance) {
    finalizerInstance = new ExecutionFinalizer();
  }
  return finalizerInstance;
}

export { archiveStore, asyncHandleRegistry };

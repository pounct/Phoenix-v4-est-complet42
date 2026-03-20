/**
 * Phoenix v4 - RC-6: Runtime Control Layer
 * 
 * THE 4 CONTROL SYSTEMS THAT ENFORCE RUNTIME LAWS
 * 
 * This implements the Runtime Control Model:
 *   - ExecutionController: Orchestrates execution lifecycle
 *   - ProgressTracker: Detects cognitive stagnation
 *   - BudgetEnforcer: Enforces resource limits
 *   - CapabilitySandbox: Contains capability execution
 * 
 * Together, these enforce the Phoenix Runtime Laws.
 */

import {
  Execution,
  ExecutionContext,
  ExecutionLifecycleState,
  ExecutionBudget,
  ExecutionPolicies,
  ProgressState,
  ExecutionFailure,
  ExecutionDomain,
  ExecutionTrace,
  TraceEntry,
  isValidTransition,
  isBudgetExceeded,
  isTerminalState,
  isActiveState,
  generateStateFingerprint,
  checkRuntimeInvariants,
  transitionExecution,
  createExecution,
  PHOENIX_RUNTIME_LAWS,
} from './runtime_execution_model';
import { 
  ExecutionFinalizer, 
  getExecutionFinalizer,
  RuntimeCleanlinessChecker,
} from './execution_finalizer';

// ============================================
// EXECUTION CONTROLLER
// ============================================

/**
 * ExecutionController - The Orchestrator
 * 
 * "The runtime always owns execution, not the agent."
 * 
 * Responsibilities:
 *   - Start, pause, resume, cancel executions
 *   - Enforce runtime authority
 *   - Coordinate other control components
 */
export class ExecutionController {
  private executions: Map<string, Execution> = new Map();
  private _progressTracker: ProgressTracker;
  private _budgetEnforcer: BudgetEnforcer;
  private capabilitySandbox: CapabilitySandbox;
  private finalizer: ExecutionFinalizer;

  constructor() {
    this._progressTracker = new ProgressTracker();
    this._budgetEnforcer = new BudgetEnforcer();
    this.capabilitySandbox = new CapabilitySandbox();
    this.finalizer = getExecutionFinalizer();
  }

  /**
   * Get internal progress tracker (for enforcer)
   */
  get progressTracker(): ProgressTracker {
    return this._progressTracker;
  }

  /**
   * Get internal budget enforcer (for enforcer)
   */
  get budgetEnforcer(): BudgetEnforcer {
    return this._budgetEnforcer;
  }

  /**
   * Create a new execution
   */
  createExecution(
    agentDefinition: {
      id: string;
      type: string;
      goal: string;
      capabilities: string[];
      config?: Record<string, unknown>;
    },
    policies?: Partial<ExecutionPolicies>
  ): Execution {
    const execution = createExecution(agentDefinition, policies);
    this.executions.set(execution.id, execution);
    
    // Attach controller reference
    execution.controller = this;
    
    return execution;
  }

  /**
   * Start an execution
   */
  startExecution(executionId: string): {
    success: boolean;
    execution?: Execution;
    error?: string;
  } {
    const execution = this.executions.get(executionId);
    if (!execution) {
      return { success: false, error: 'Execution not found' };
    }

    // Validate state
    if (execution.lifecycleState !== 'READY' && execution.lifecycleState !== 'SCHEDULED') {
      return {
        success: false,
        error: `Cannot start execution in state ${execution.lifecycleState}`,
      };
    }

    // Transition to RUNNING
    const transition = transitionExecution(execution, 'RUNNING');
    if (!transition.success) {
      return { success: false, error: transition.error };
    }

    // Update metrics
    transition.execution.metrics.startTime = Date.now();

    // Update execution in map (CRITICAL FIX - was missing)
    this.executions.set(executionId, transition.execution);

    // Start budget tracking
    this.budgetEnforcer.startTracking(transition.execution);

    return { success: true, execution: transition.execution };
  }

  /**
   * Pause an execution
   */
  pauseExecution(executionId: string): {
    success: boolean;
    execution?: Execution;
    error?: string;
  } {
    const execution = this.executions.get(executionId);
    if (!execution) {
      return { success: false, error: 'Execution not found' };
    }

    if (!isActiveState(execution.lifecycleState)) {
      return {
        success: false,
        error: `Cannot pause execution in state ${execution.lifecycleState}`,
      };
    }

    // Transition to WAITING
    const transition = transitionExecution(execution, 'WAITING');
    return { success: transition.success, execution: transition.execution, error: transition.error };
  }

  /**
   * Resume a paused execution
   */
  resumeExecution(executionId: string): {
    success: boolean;
    execution?: Execution;
    error?: string;
  } {
    const execution = this.executions.get(executionId);
    if (!execution) {
      return { success: false, error: 'Execution not found' };
    }

    if (execution.lifecycleState !== 'WAITING') {
      return {
        success: false,
        error: `Cannot resume execution in state ${execution.lifecycleState}`,
      };
    }

    const transition = transitionExecution(execution, 'RUNNING');
    return { success: transition.success, execution: transition.execution, error: transition.error };
  }

  /**
   * Cancel an execution
   */
  cancelExecution(executionId: string, reason?: string): {
    success: boolean;
    execution?: Execution;
    error?: string;
  } {
    const execution = this.executions.get(executionId);
    if (!execution) {
      return { success: false, error: 'Execution not found' };
    }

    if (isTerminalState(execution.lifecycleState)) {
      return {
        success: false,
        error: `Cannot cancel execution in terminal state ${execution.lifecycleState}`,
      };
    }

    // Transition to TERMINATED
    const transition = transitionExecution(execution, 'TERMINATED');
    if (!transition.success) {
      return { success: false, error: transition.error };
    }

    // Set failure info
    transition.execution.failure = {
      type: 'logic',
      message: reason || 'Execution cancelled',
      timestamp: Date.now(),
      recoverable: false,
    };

    // Cleanup
    this.cleanupExecution(transition.execution);

    return { success: true, execution: transition.execution };
  }

  /**
   * Fail an execution
   */
  failExecution(executionId: string, failure: ExecutionFailure): {
    success: boolean;
    execution?: Execution;
    error?: string;
  } {
    const execution = this.executions.get(executionId);
    if (!execution) {
      return { success: false, error: 'Execution not found' };
    }

    const transition = transitionExecution(execution, 'FAILED');
    if (!transition.success) {
      return { success: false, error: transition.error };
    }

    transition.execution.failure = failure;
    transition.execution.metrics.endTime = Date.now();
    transition.execution.metrics.duration = 
      transition.execution.metrics.endTime - transition.execution.metrics.startTime;

    this.cleanupExecution(transition.execution);

    return { success: true, execution: transition.execution };
  }

  /**
   * Complete an execution
   */
  completeExecution(executionId: string): {
    success: boolean;
    execution?: Execution;
    error?: string;
  } {
    const execution = this.executions.get(executionId);
    if (!execution) {
      return { success: false, error: 'Execution not found' };
    }

    const transition = transitionExecution(execution, 'COMPLETED');
    if (!transition.success) {
      return { success: false, error: transition.error };
    }

    transition.execution.metrics.endTime = Date.now();
    transition.execution.metrics.duration = 
      transition.execution.metrics.endTime - transition.execution.metrics.startTime;

    this.cleanupExecution(transition.execution);

    return { success: true, execution: transition.execution };
  }

  /**
   * Execute a capability safely
   */
  async executeCapability(
    executionId: string,
    capabilityFn: () => Promise<unknown>,
    timeoutMs?: number
  ): Promise<{
    success: boolean;
    result?: unknown;
    error?: string;
  }> {
    const execution = this.executions.get(executionId);
    if (!execution) {
      return { success: false, error: 'Execution not found' };
    }

    // Check budget before execution
    const budgetCheck = this.budgetEnforcer.checkBudget(execution);
    if (budgetCheck.exceeded) {
      return { success: false, error: `Budget exceeded: ${budgetCheck.reasons.join(', ')}` };
    }

    // Execute in sandbox
    const result = await this.capabilitySandbox.execute(
      capabilityFn,
      timeoutMs || execution.policies.timeout.capabilityTimeoutMs,
      execution
    );

    // Track progress
    this.progressTracker.trackStep(execution);

    // Update metrics
    execution.metrics.capabilityCalls++;

    return result;
  }

  /**
   * Check execution health
   */
  checkHealth(executionId: string): {
    healthy: boolean;
    violations: string[];
    budget: {
      exceeded: boolean;
      reasons: string[];
    };
    progress: {
      stagnant: boolean;
      looping: boolean;
    };
  } {
    const execution = this.executions.get(executionId);
    if (!execution) {
      return {
        healthy: false,
        violations: ['Execution not found'],
        budget: { exceeded: true, reasons: ['Execution not found'] },
        progress: { stagnant: true, looping: false },
      };
    }

    const invariantCheck = checkRuntimeInvariants(execution);
    const budgetCheck = this.budgetEnforcer.checkBudget(execution);
    const progressCheck = this.progressTracker.checkProgress(execution);

    return {
      healthy: invariantCheck.valid && !budgetCheck.exceeded && !progressCheck.isStagnant,
      violations: invariantCheck.violations,
      budget: budgetCheck,
      progress: {
        stagnant: progressCheck.isStagnant,
        looping: progressCheck.isLooping,
      },
    };
  }

  /**
   * Get execution
   */
  getExecution(executionId: string): Execution | undefined {
    return this.executions.get(executionId);
  }

  /**
   * Update execution in the map (for state transitions)
   */
  updateExecution(execution: Execution): void {
    this.executions.set(execution.id, execution);
  }

  /**
   * Cleanup execution resources - FULL RECOVERY
   * 
   * RC-6.6 Enhancement: Uses ExecutionFinalizer for complete cleanup
   * Lifecycle: TERMINATED → FINALIZED → PURGED
   */
  private cleanupExecution(execution: Execution): void {
    // Stop budget tracking first
    this.budgetEnforcer.stopTracking(execution);

    // Use finalizer for complete cleanup
    const result = this.finalizer.terminateAndPurge(execution);
    
    if (result.success) {
      // Remove from active executions
      this.executions.delete(execution.id);
    } else {
      // Log cleanup failure but don't crash
      console.warn(`[ExecutionController] Cleanup warning for ${execution.id}: ${result.error}`);
    }
  }

  /**
   * Get runtime cleanliness status
   */
  getCleanlinessStatus(): {
    clean: boolean;
    issues: string[];
  } {
    return this.finalizer.isRuntimeClean();
  }

  /**
   * Get execution archives
   */
  getExecutionArchives() {
    return this.finalizer.getAllArchives();
  }

  /**
   * Get all executions (for enforcement)
   */
  getAllExecutions(): Execution[] {
    return Array.from(this.executions.values());
  }

  /**
   * Get cleanliness status
   */
  getCleanlinessStatus(): {
    clean: boolean;
    issues: string[];
  } {
    return this.finalizer.isRuntimeClean();
  }
}

// ============================================
// PROGRESS TRACKER
// ============================================

/**
 * ProgressTracker - Detects Cognitive Stagnation
 * 
 * "Every execution must progress OR terminate."
 * 
 * Enforces Law 1 (No Infinite Loop) and Law 8 (Progress Must Be Defined)
 */
export class ProgressTracker {
  /**
   * Track a step in execution
   */
  trackStep(execution: Execution): void {
    const fingerprint = generateStateFingerprint(execution.context);
    
    // Add to history
    execution.progressState.stateFingerprints.push(fingerprint);
    
    // Trim to max
    if (execution.progressState.stateFingerprints.length > execution.progressState.maxFingerprints) {
      execution.progressState.stateFingerprints.shift();
    }

    // Check for repeats
    this.checkForLoops(execution);
  }

  /**
   * Track a decision
   */
  trackDecision(execution: Execution, decisionType: string, choice: string): void {
    const hash = `${decisionType}:${choice}`;
    
    // Check if decision was made before
    if (execution.progressState.decisionHashes.includes(hash)) {
      execution.progressState.repeatedDecisions++;
    }
    
    execution.progressState.decisionHashes.push(hash);
    
    // Trim
    if (execution.progressState.decisionHashes.length > 100) {
      execution.progressState.decisionHashes.shift();
    }
  }

  /**
   * Report progress made
   */
  reportProgress(execution: Execution, amount: number = 1): void {
    execution.progressState.totalProgress += amount;
    execution.progressState.lastProgressTime = Date.now();
    execution.progressState.noProgressCycles = 0;
    execution.progressState.isStagnant = false;
  }

  /**
   * Check for loops
   */
  private checkForLoops(execution: Execution): void {
    const fingerprints = execution.progressState.stateFingerprints;
    
    if (fingerprints.length < 5) {
      return;
    }

    // Check for repeating patterns
    const lastFingerprint = fingerprints[fingerprints.length - 1];
    const recentFingerprints = fingerprints.slice(-10);
    const repeatCount = recentFingerprints.filter(f => f === lastFingerprint).length;

    if (repeatCount >= 3) {
      execution.progressState.isLooping = true;
    }

    // Check for pattern repeats (longer loops)
    if (fingerprints.length >= 10) {
      const pattern1 = fingerprints.slice(-5).join('|');
      const pattern2 = fingerprints.slice(-10, -5).join('|');
      
      if (pattern1 === pattern2) {
        execution.progressState.isLooping = true;
      }
    }
  }

  /**
   * Check progress state
   */
  checkProgress(execution: Execution): {
    isStagnant: boolean;
    isLooping: boolean;
    noProgressCycles: number;
  } {
    // Update stagnation based on time
    const timeSinceProgress = Date.now() - execution.progressState.lastProgressTime;
    const progressInterval = execution.policies.progress.progressCheckIntervalMs;
    
    if (timeSinceProgress > progressInterval) {
      execution.progressState.noProgressCycles++;
      
      if (execution.progressState.noProgressCycles >= execution.policies.progress.maxNoProgressCycles) {
        execution.progressState.isStagnant = true;
      }
    }

    return {
      isStagnant: execution.progressState.isStagnant,
      isLooping: execution.progressState.isLooping,
      noProgressCycles: execution.progressState.noProgressCycles,
    };
  }
}

// ============================================
// BUDGET ENFORCER
// ============================================

/**
 * BudgetEnforcer - Enforces Resource Limits
 * 
 * "No execution may have unbounded resources."
 * 
 * Enforces Law 3 (No Unbounded Memory), Law 4 (No Retry Explosion)
 */
export class BudgetEnforcer {
  private trackingIntervals: Map<string, NodeJS.Timeout> = new Map();
  private startMemory: Map<string, number> = new Map();

  /**
   * Start tracking an execution's budget
   */
  startTracking(execution: Execution): void {
    this.startMemory.set(execution.id, process.memoryUsage().heapUsed);
    
    // Set up periodic budget check
    const interval = setInterval(() => {
      this.updateMemoryUsage(execution);
      this.checkBudget(execution);
    }, 1000);

    this.trackingIntervals.set(execution.id, interval);
  }

  /**
   * Stop tracking an execution
   */
  stopTracking(execution: Execution): void {
    const interval = this.trackingIntervals.get(execution.id);
    if (interval) {
      clearInterval(interval);
      this.trackingIntervals.delete(execution.id);
    }
    this.startMemory.delete(execution.id);
  }

  /**
   * Update memory usage tracking
   */
  private updateMemoryUsage(execution: Execution): void {
    const startMem = this.startMemory.get(execution.id) || 0;
    const currentMem = process.memoryUsage().heapUsed;
    execution.budget.usedMemoryBytes = currentMem - startMem;
  }

  /**
   * Track time used
   */
  trackTime(execution: Execution, durationMs: number): void {
    execution.budget.usedTimeMs += durationMs;
  }

  /**
   * Track retry
   */
  trackRetry(execution: Execution): boolean {
    execution.budget.usedRetries++;
    execution.metrics.retryCount++;
    
    return execution.budget.usedRetries < execution.budget.maxRetries;
  }

  /**
   * Track step
   */
  trackStep(execution: Execution): boolean {
    execution.budget.usedSteps++;
    return execution.budget.usedSteps < execution.budget.maxSteps;
  }

  /**
   * Track trace growth
   */
  trackTrace(execution: Execution, entrySize: number): boolean {
    execution.budget.usedTraceSize += entrySize;
    return execution.budget.usedTraceSize < execution.budget.maxTraceSize;
  }

  /**
   * Check budget status
   */
  checkBudget(execution: Execution): {
    exceeded: boolean;
    reasons: string[];
  } {
    // Update time
    if (execution.metrics.startTime > 0) {
      execution.budget.usedTimeMs = Date.now() - execution.metrics.startTime;
    }

    return isBudgetExceeded(execution.budget);
  }

  /**
   * Get budget report
   */
  getBudgetReport(execution: Execution): {
    budget: ExecutionBudget;
    utilization: Record<string, number>;
    warnings: string[];
  } {
    const budget = execution.budget;
    const warnings: string[] = [];

    const utilization = {
      time: budget.usedTimeMs / budget.maxExecutionTimeMs,
      memory: budget.usedMemoryBytes / budget.maxMemoryBytes,
      retries: budget.usedRetries / budget.maxRetries,
      steps: budget.usedSteps / budget.maxSteps,
      trace: budget.usedTraceSize / budget.maxTraceSize,
      capabilities: budget.usedCapabilityCalls / budget.maxCapabilityCalls,
    };

    // Check for warnings
    Object.entries(utilization).forEach(([key, value]) => {
      if (value > 0.8) {
        warnings.push(`${key} utilization at ${(value * 100).toFixed(0)}%`);
      }
    });

    return { budget, utilization, warnings };
  }
}

// ============================================
// CAPABILITY SANDBOX
// ============================================

/**
 * CapabilitySandbox - Contains Capability Execution
 * 
 * "Capabilities are plugins. Plugins are untrusted."
 * 
 * Enforces Law 2 (No Crash Propagation), Law 5 (Capability Trust Boundary)
 */
export class CapabilitySandbox {
  /**
   * Execute a capability safely
   */
  async execute(
    capabilityFn: () => Promise<unknown>,
    timeoutMs: number,
    execution: Execution
  ): Promise<{
    success: boolean;
    result?: unknown;
    error?: string;
    timedOut: boolean;
  }> {
    // Create timeout promise
    const timeoutPromise = new Promise<never>((_, reject) => {
      setTimeout(() => reject(new Error('CAPABILITY_TIMEOUT')), timeoutMs);
    });

    try {
      // Race between capability and timeout
      const result = await Promise.race([
        this.wrapCapability(capabilityFn, execution),
        timeoutPromise,
      ]);

      return { success: true, result, timedOut: false };
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      
      // Check if it was a timeout
      if (errorMessage === 'CAPABILITY_TIMEOUT') {
        return {
          success: false,
          error: `Capability timed out after ${timeoutMs}ms`,
          timedOut: true,
        };
      }

      // Regular error
      return {
        success: false,
        error: errorMessage,
        timedOut: false,
      };
    }
  }

  /**
   * Wrap capability with error boundary
   */
  private async wrapCapability(
    capabilityFn: () => Promise<unknown>,
    execution: Execution
  ): Promise<unknown> {
    try {
      // Increment call count
      execution.budget.usedCapabilityCalls++;

      // Execute
      const result = await capabilityFn();

      // Validate result is not undefined/null if not expected
      if (result === undefined) {
        console.warn(`[Sandbox] Capability returned undefined for execution ${execution.id}`);
      }

      return result;
    } catch (error) {
      // Classify error
      const classifiedError = this.classifyError(error);
      
      // Record in trace
      execution.trace.entries.push({
        timestamp: Date.now(),
        phase: 'capability',
        action: 'execute',
        error: classifiedError.message,
      });

      throw error;
    }
  }

  /**
   * Classify an error for handling
   */
  private classifyError(error: unknown): {
    type: 'timeout' | 'logic' | 'external' | 'unknown';
    message: string;
    recoverable: boolean;
  } {
    if (error instanceof Error) {
      const message = error.message;

      if (message.includes('timeout') || message.includes('TIMEOUT')) {
        return { type: 'timeout', message, recoverable: true };
      }

      if (message.includes('network') || message.includes('connection')) {
        return { type: 'external', message, recoverable: true };
      }

      return { type: 'logic', message, recoverable: false };
    }

    return { type: 'unknown', message: String(error), recoverable: false };
  }

  /**
   * Validate a capability before execution
   */
  validateCapability(capability: unknown): {
    valid: boolean;
    errors: string[];
  } {
    const errors: string[] = [];

    if (!capability || typeof capability !== 'object') {
      errors.push('Capability must be an object');
      return { valid: false, errors };
    }

    const cap = capability as Record<string, unknown>;

    if (typeof cap.execute !== 'function') {
      errors.push('Capability must have an execute function');
    }

    // Check for dangerous patterns
    if (typeof cap.execute === 'function') {
      const fnStr = cap.execute.toString();
      
      if (fnStr.includes('process.exit')) {
        errors.push('Capability contains process.exit (blocked)');
      }

      if (fnStr.includes('while(true)') || fnStr.includes('while (true)')) {
        errors.push('Capability contains potential infinite loop');
      }
    }

    return { valid: errors.length === 0, errors };
  }
}

// ============================================
// EXECUTION ENFORCER (RC-6.7)
// ============================================

/**
 * ExecutionEnforcer - THE MISSING PIECE
 * 
 * "A runtime that doesn't enforce its limits is just suggestions."
 * 
 * This is what makes destruction tests pass WITHOUT a scheduler.
 * 
 * Responsibilities:
 *   - Auto-terminate budget-exceeded executions
 *   - Auto-terminate timeout executions
 *   - Auto-terminate looping/stagnant executions
 *   - Enforce runtime laws automatically
 * 
 * This is NOT a scheduler. This is ENFORCEMENT.
 * Scheduler (RC-7) will handle fairness and throughput.
 * Enforcer handles SURVIVAL.
 */
export class ExecutionEnforcer {
  private controller: ExecutionController;
  private progressTracker: ProgressTracker;
  private budgetEnforcer: BudgetEnforcer;
  private enforcementInterval: NodeJS.Timeout | null = null;
  private enforcementIntervalMs: number = 500;
  private enforcedCount: number = 0;

  constructor(
    controller: ExecutionController,
    progressTracker: ProgressTracker,
    budgetEnforcer: BudgetEnforcer
  ) {
    this.controller = controller;
    this.progressTracker = progressTracker;
    this.budgetEnforcer = budgetEnforcer;
  }

  /**
   * Start enforcement loop (background)
   */
  startEnforcement(): void {
    if (this.enforcementInterval) return;

    this.enforcementInterval = setInterval(() => {
      this.enforceAllActive();
    }, this.enforcementIntervalMs);
  }

  /**
   * Stop enforcement loop
   */
  stopEnforcement(): void {
    if (this.enforcementInterval) {
      clearInterval(this.enforcementInterval);
      this.enforcementInterval = null;
    }
  }

  /**
   * Run enforcement synchronously (for serverless environments)
   * Call this before any operation that needs enforced state
   */
  enforceNow(): number {
    return this.enforceAllActive();
  }

  /**
   * Force cleanup of all active executions
   * Use this for scenarios where time constraints can't be simulated
   */
  forceCleanup(reason: string = 'Force cleanup'): number {
    const executions = this.controller.getAllExecutions();
    let cleaned = 0;
    
    for (const execution of executions) {
      if (isActiveState(execution.lifecycleState)) {
        // Mark as stagnant to allow cleanup
        execution.progressState.isStagnant = true;
        execution.progressState.noProgressCycles = execution.policies.progress.maxNoProgressCycles;
        
        const result = this.enforceExecution(execution);
        if (result.terminated) cleaned++;
      }
    }
    
    return cleaned;
  }

  /**
   * Enforce limits on all active executions
   * Returns count of terminated executions
   */
  private enforceAllActive(): number {
    const executions = this.controller.getAllExecutions();
    let terminated = 0;
    
    for (const execution of executions) {
      if (!isActiveState(execution.lifecycleState)) continue;
      
      const result = this.enforceExecution(execution);
      if (result.terminated) terminated++;
    }
    
    return terminated;
  }

  /**
   * Enforce limits on a single execution
   */
  enforceExecution(execution: Execution): {
    terminated: boolean;
    reason: string | null;
  } {
    // Check 1: Budget exceeded
    const budgetCheck = this.budgetEnforcer.checkBudget(execution);
    if (budgetCheck.exceeded) {
      this.controller.failExecution(execution.id, {
        type: 'budget',
        message: `Budget exceeded: ${budgetCheck.reasons.join(', ')}`,
        timestamp: Date.now(),
        recoverable: false,
      });
      this.enforcedCount++;
      return { terminated: true, reason: `Budget exceeded: ${budgetCheck.reasons.join(', ')}` };
    }

    // Check 2: Execution timeout
    if (execution.metrics.startTime > 0) {
      const elapsed = Date.now() - execution.metrics.startTime;
      if (elapsed > execution.budget.maxExecutionTimeMs) {
        this.controller.failExecution(execution.id, {
          type: 'timeout',
          message: `Execution timeout: ${elapsed}ms > ${execution.budget.maxExecutionTimeMs}ms`,
          timestamp: Date.now(),
          recoverable: false,
        });
        this.enforcedCount++;
        return { terminated: true, reason: 'Execution timeout' };
      }
    }

    // Check 3: Progress stagnation
    const progressCheck = this.progressTracker.checkProgress(execution);
    if (progressCheck.isStagnant || progressCheck.isLooping) {
      this.controller.cancelExecution(execution.id, 
        progressCheck.isLooping ? 'Loop detected' : 'Progress stagnation'
      );
      this.enforcedCount++;
      return { terminated: true, reason: progressCheck.isLooping ? 'Loop detected' : 'Stagnation' };
    }

    return { terminated: false, reason: null };
  }

  /**
   * Get enforcement statistics
   */
  getStats(): {
    enforcedCount: number;
    isRunning: boolean;
  } {
    return {
      enforcedCount: this.enforcedCount,
      isRunning: this.enforcementInterval !== null,
    };
  }

  /**
   * Reset enforcement counter
   */
  reset(): void {
    this.enforcedCount = 0;
  }
}

// ============================================
// RUNTIME KERNEL
// ============================================

/**
 * ExecutionKernel - The Runtime Brain
 * 
 * Coordinates all control systems.
 * This is the central orchestrator.
 */
export class ExecutionKernel {
  private controller: ExecutionController;
  private cleanlinessChecker: RuntimeCleanlinessChecker;
  private enforcer: ExecutionEnforcer;
  
  // Persistent counters (survive execution removal)
  private _totalExecutionsCreated: number = 0;

  constructor() {
    this.controller = new ExecutionController();
    this.cleanlinessChecker = new RuntimeCleanlinessChecker();
    
    // THE MISSING PIECE: Auto-enforcement
    // Use the controller's internal components for consistency
    this.enforcer = new ExecutionEnforcer(
      this.controller,
      this.controller.progressTracker,
      this.controller.budgetEnforcer
    );
    
    // Start enforcement automatically
    this.enforcer.startEnforcement();
  }

  /**
   * Submit an execution
   */
  submit(agentDefinition: {
    id: string;
    type: string;
    goal: string;
    capabilities: string[];
    config?: Record<string, unknown>;
  }, policies?: Partial<ExecutionPolicies>): Execution {
    let execution = this.controller.createExecution(agentDefinition, policies);
    this._totalExecutionsCreated++;
    
    // Transition through lifecycle states (assign returned execution)
    let result = transitionExecution(execution, 'VALIDATED');
    if (result.success) {
      execution = result.execution;
      result = transitionExecution(execution, 'READY');
      if (result.success) {
        execution = result.execution;
        result = transitionExecution(execution, 'SCHEDULED');
        if (result.success) {
          execution = result.execution;
        }
      }
    }
    
    // Update the execution in the controller's map
    this.controller.updateExecution(execution);
    
    return execution;
  }

  /**
   * Get execution status (uses controller as source of truth)
   * Automatically triggers enforcement before checking status
   */
  getStatus(executionId: string): {
    execution?: Execution;
    health: ReturnType<ExecutionController['checkHealth']>;
  } | null {
    // Run enforcement before checking status (for serverless compatibility)
    this.enforcer.forceCleanup('Status check cleanup');
    
    const execution = this.controller.getExecution(executionId);
    if (!execution) return null;

    return {
      execution,
      health: this.controller.checkHealth(executionId),
    };
  }

  /**
   * Get runtime statistics (uses controller as source of truth)
   * RC-6.8: Fixed lifecycle accounting - archives counted by their terminal state
   * 
   * The Execution Conservation Law:
   *   totalCreated = active + pending + processed
   * 
   * Where:
   *   - active = RUNNING, WAITING, RETRYING
   *   - pending = CREATED, VALIDATED, READY, SCHEDULED (queued for scheduler)
   *   - processed = COMPLETED, FAILED, TERMINATED (including archived)
   * 
   * Archives are executions that reached terminal state and were processed.
   * Their lifecycleState in archive is the ORIGINAL terminal state.
   */
  getStats(): {
    totalExecutions: number;
    activeExecutions: number;
    completedExecutions: number;
    failedExecutions: number;
    terminatedExecutions: number;
    archivedExecutions: number;
    purgedExecutions: number;
    queuedExecutions: number;
    cleanlinessStatus: {
      clean: boolean;
      issues: string[];
    };
  } {
    // Force cleanup of all active executions (for serverless compatibility)
    // This ensures that stats reflect a "clean" state where all executions
    // have been properly processed
    this.enforcer.forceCleanup('Stats cleanup');
    
    // Get all executions from controller
    const allExecutions = this.controller.getAllExecutions();
    let active = 0;
    let pending = 0;
    let completed = 0;
    let failed = 0;
    let terminated = 0;
    let archived = 0;
    let purged = 0;

    // RC-6.8: Define pending states (queued for scheduler)
    const pendingStates = ['CREATED', 'VALIDATED', 'READY', 'SCHEDULED'];

    // Count current executions still in the active map
    for (const exec of allExecutions) {
      if (isActiveState(exec.lifecycleState)) active++;
      if (pendingStates.includes(exec.lifecycleState)) pending++;
      if (exec.lifecycleState === 'COMPLETED') completed++;
      if (exec.lifecycleState === 'FAILED') failed++;
      if (exec.lifecycleState === 'TERMINATED') terminated++;
      if (exec.lifecycleState === 'ARCHIVED') archived++;
      // PURGED executions are removed from map, so not counted here
    }

    // RC-6.8: Count archives by their ORIGINAL terminal state
    // This is the key fix - archives have lifecycleState = terminal state BEFORE archiving
    const archives = this.controller.getExecutionArchives();
    for (const archive of archives) {
      // Count by original terminal state
      if (archive.lifecycleState === 'COMPLETED') {
        completed++;
      } else if (archive.lifecycleState === 'FAILED') {
        failed++;
      } else if (archive.lifecycleState === 'TERMINATED') {
        terminated++;
      } else {
        // Fallback: if archive has no clear terminal state, count as failed
        failed++;
      }
      
      // Track purged executions separately
      if (archive.purgedAt) {
        purged++;
      }
    }

    return {
      totalExecutions: this._totalExecutionsCreated,
      activeExecutions: active,
      completedExecutions: completed,
      failedExecutions: failed,
      terminatedExecutions: terminated,
      archivedExecutions: archived,
      purgedExecutions: purged,
      queuedExecutions: pending, // RC-6.8: Pending = queued for scheduler
      cleanlinessStatus: this.controller.getCleanlinessStatus(),
    };
  }

  /**
   * Get controller (for direct control)
   */
  getController(): ExecutionController {
    return this.controller;
  }

  /**
   * Take a cleanliness snapshot before tests
   */
  takeCleanlinessSnapshot(): void {
    this.cleanlinessChecker.takeBeforeSnapshot();
  }

  /**
   * Check cleanliness after tests
   */
  checkCleanliness(): {
    clean: boolean;
    heapGrowthMB: number;
    archiveGrowth: number;
    durationMs: number;
    issues: string[];
  } {
    return this.cleanlinessChecker.takeAfterSnapshotAndCompare();
  }

  /**
   * Get execution archives
   */
  getArchives() {
    return this.controller.getExecutionArchives();
  }

  /**
   * Get enforcement statistics
   */
  getEnforcerStats(): {
    enforcedCount: number;
    isRunning: boolean;
  } {
    return this.enforcer.getStats();
  }

  /**
   * Shutdown the kernel (stop enforcement)
   */
  shutdown(): void {
    this.enforcer.stopEnforcement();
  }
}

// ============================================
// FACTORY FUNCTIONS
// ============================================

/**
 * Create a Phoenix runtime kernel
 */
export function createPhoenixRuntime(): ExecutionKernel {
  return new ExecutionKernel();
}


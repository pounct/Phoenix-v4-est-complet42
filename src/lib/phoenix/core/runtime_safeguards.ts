/**
 * Phoenix v4 - RC-5: Runtime Safeguards Layer
 * 
 * THE PROTECTION LAYER THAT SEPARATES FRAMEWORKS FROM RUNTIMES
 * 
 * Architect's Insight:
 *   "Runtime maturity comes from constraints, not features.
 *    More limits = more stability"
 * 
 * The 6 Internal Protections (that all real agent runtimes have):
 *   1. Execution Time Limits    - Prevent infinite execution
 *   2. Retry Caps               - Prevent retry explosion
 *   3. Memory Budgets           - Prevent memory leaks
 *   4. Trace Size Limits        - Prevent trace explosion
 *   5. Capability Timeouts      - Prevent hanging capabilities
 *   6. State Guards             - Prevent state corruption
 * 
 * The Critical Tests:
 *   - State Corruption Test: What happens when context is corrupted?
 *   - Misuse Test: What happens when developers do stupid things?
 * 
 * SDK Ready Criteria:
 *   "A runtime is SDK ready when it protects against:
 *      bad capabilities
 *      bad agents
 *      bad strategies
 *      bad configs
 *    
 *    Not just:
 *      bad execution"
 */

// ============================================
// SAFEGUARD CONFIGURATION
// ============================================

export interface SafeguardConfig {
  // Execution limits
  maxExecutionTimeMs: number;      // Default: 30000 (30 seconds)
  maxTotalRetries: number;          // Default: 10
  maxRetriesPerTask: number;        // Default: 3
  
  // Memory limits
  maxMemoryGrowthMB: number;        // Default: 100MB
  memoryCheckIntervalMs: number;    // Default: 1000
  
  // Trace limits
  maxTraceEntries: number;          // Default: 1000
  maxTraceSizeKB: number;           // Default: 500KB
  
  // Capability limits
  capabilityTimeoutMs: number;      // Default: 5000
  maxCapabilityExecutions: number;  // Default: 100
  
  // State guards
  enableStateGuards: boolean;       // Default: true
  immutableCoreState: boolean;      // Default: true
}

export const DEFAULT_SAFEGUARD_CONFIG: SafeguardConfig = {
  maxExecutionTimeMs: 30000,
  maxTotalRetries: 10,
  maxRetriesPerTask: 3,
  maxMemoryGrowthMB: 100,
  memoryCheckIntervalMs: 1000,
  maxTraceEntries: 1000,
  maxTraceSizeKB: 500,
  capabilityTimeoutMs: 5000,
  maxCapabilityExecutions: 100,
  enableStateGuards: true,
  immutableCoreState: true,
};

// ============================================
// SAFEGUARD VIOLATION TYPES
// ============================================

export type SafeguardViolationType =
  | 'execution_timeout'
  | 'retry_explosion'
  | 'memory_budget_exceeded'
  | 'trace_size_exceeded'
  | 'capability_timeout'
  | 'state_corruption'
  | 'invalid_config'
  | 'invalid_capability'
  | 'infinite_loop_detected';

export interface SafeguardViolation {
  type: SafeguardViolationType;
  message: string;
  severity: 'warning' | 'error' | 'critical';
  timestamp: Date;
  context?: Record<string, unknown>;
  recovered: boolean;
  recoveryStrategy?: string;
}

export interface SafeguardReport {
  violations: SafeguardViolation[];
  totalViolations: number;
  criticalCount: number;
  errorCount: number;
  warningCount: number;
  allRecovered: boolean;
  safeguardsActive: boolean;
}

// ============================================
// EXECUTION BUDGET TRACKER
// ============================================

export class ExecutionBudget {
  private startTime: number;
  private config: SafeguardConfig;
  private retriesUsed: number = 0;
  private capabilitiesExecuted: number = 0;
  private violations: SafeguardViolation[] = [];
  private initialMemory: number;

  constructor(config: Partial<SafeguardConfig> = {}) {
    this.config = { ...DEFAULT_SAFEGUARD_CONFIG, ...config };
    this.startTime = Date.now();
    this.initialMemory = process.memoryUsage().heapUsed;
  }

  /**
   * Check if execution budget allows more operations
   */
  canContinue(): { allowed: boolean; reason?: string } {
    const elapsed = Date.now() - this.startTime;
    
    // Check execution time
    if (elapsed > this.config.maxExecutionTimeMs) {
      return { allowed: false, reason: `Execution timeout: ${elapsed}ms > ${this.config.maxExecutionTimeMs}ms` };
    }
    
    // Check retry budget
    if (this.retriesUsed >= this.config.maxTotalRetries) {
      return { allowed: false, reason: `Retry budget exhausted: ${this.retriesUsed} >= ${this.config.maxTotalRetries}` };
    }
    
    // Check memory budget
    const currentMemory = process.memoryUsage().heapUsed;
    const memoryGrowthMB = (currentMemory - this.initialMemory) / (1024 * 1024);
    if (memoryGrowthMB > this.config.maxMemoryGrowthMB) {
      return { allowed: false, reason: `Memory budget exceeded: ${memoryGrowthMB.toFixed(1)}MB > ${this.config.maxMemoryGrowthMB}MB` };
    }
    
    // Check capability execution budget
    if (this.capabilitiesExecuted >= this.config.maxCapabilityExecutions) {
      return { allowed: false, reason: `Capability execution budget exhausted: ${this.capabilitiesExecuted}` };
    }
    
    return { allowed: true };
  }

  /**
   * Record a retry
   */
  recordRetry(): boolean {
    this.retriesUsed++;
    if (this.retriesUsed > this.config.maxTotalRetries) {
      this.addViolation({
        type: 'retry_explosion',
        message: `Retry count exceeded: ${this.retriesUsed}`,
        severity: 'error',
        timestamp: new Date(),
        recovered: false,
      });
      return false;
    }
    return true;
  }

  /**
   * Record a capability execution
   */
  recordCapabilityExecution(): boolean {
    this.capabilitiesExecuted++;
    if (this.capabilitiesExecuted > this.config.maxCapabilityExecutions) {
      this.addViolation({
        type: 'infinite_loop_detected',
        message: `Too many capability executions: ${this.capabilitiesExecuted}`,
        severity: 'critical',
        timestamp: new Date(),
        recovered: false,
      });
      return false;
    }
    return true;
  }

  /**
   * Add a violation
   */
  addViolation(violation: SafeguardViolation): void {
    this.violations.push(violation);
  }

  /**
   * Get current status
   */
  getStatus(): {
    elapsedMs: number;
    remainingMs: number;
    retriesUsed: number;
    retriesRemaining: number;
    capabilitiesExecuted: number;
    memoryGrowthMB: number;
    violations: SafeguardViolation[];
  } {
    const elapsed = Date.now() - this.startTime;
    const currentMemory = process.memoryUsage().heapUsed;
    const memoryGrowthMB = (currentMemory - this.initialMemory) / (1024 * 1024);
    
    return {
      elapsedMs: elapsed,
      remainingMs: Math.max(0, this.config.maxExecutionTimeMs - elapsed),
      retriesUsed: this.retriesUsed,
      retriesRemaining: Math.max(0, this.config.maxTotalRetries - this.retriesUsed),
      capabilitiesExecuted: this.capabilitiesExecuted,
      memoryGrowthMB,
      violations: this.violations,
    };
  }

  /**
   * Get safeguard report
   */
  getReport(): SafeguardReport {
    const criticalCount = this.violations.filter(v => v.severity === 'critical').length;
    const errorCount = this.violations.filter(v => v.severity === 'error').length;
    const warningCount = this.violations.filter(v => v.severity === 'warning').length;
    
    return {
      violations: this.violations,
      totalViolations: this.violations.length,
      criticalCount,
      errorCount,
      warningCount,
      allRecovered: this.violations.every(v => v.recovered),
      safeguardsActive: true,
    };
  }
}

// ============================================
// STATE GUARD
// ============================================

export class StateGuard {
  private protectedKeys: Set<string>;
  private config: SafeguardConfig;
  private violations: SafeguardViolation[] = [];

  constructor(config: Partial<SafeguardConfig> = {}) {
    this.config = { ...DEFAULT_SAFEGUARD_CONFIG, ...config };
    this.protectedKeys = new Set([
      'phase',
      'executionId',
      'startTime',
      'coreState',
    ]);
  }

  /**
   * Validate context before operation
   */
  validateContext(context: Record<string, unknown>): {
    valid: boolean;
    violations: string[];
  } {
    if (!this.config.enableStateGuards) {
      return { valid: true, violations: [] };
    }

    const violations: string[] = [];

    // Check for null/undefined critical fields
    for (const key of this.protectedKeys) {
      if (key in context && context[key] === null) {
        violations.push(`Protected key '${key}' was set to null`);
      }
    }

    // Check for type mutations
    if ('phase' in context && typeof context.phase !== 'string') {
      violations.push(`'phase' must be string, got ${typeof context.phase}`);
    }

    return {
      valid: violations.length === 0,
      violations,
    };
  }

  /**
   * Detect state corruption
   */
  detectCorruption(
    before: Record<string, unknown>,
    after: Record<string, unknown>
  ): SafeguardViolation[] {
    const corruptions: SafeguardViolation[] = [];

    if (!this.config.enableStateGuards) {
      return corruptions;
    }

    // Check for deleted protected keys
    for (const key of this.protectedKeys) {
      if (key in before && !(key in after)) {
        corruptions.push({
          type: 'state_corruption',
          message: `Protected key '${key}' was deleted`,
          severity: 'critical',
          timestamp: new Date(),
          context: { key, beforeValue: before[key] },
          recovered: false,
        });
      }
    }

    // Check for nullified protected keys
    for (const key of this.protectedKeys) {
      if (key in before && before[key] !== null && after[key] === null) {
        corruptions.push({
          type: 'state_corruption',
          message: `Protected key '${key}' was nullified`,
          severity: 'error',
          timestamp: new Date(),
          context: { key, beforeValue: before[key] },
          recovered: false,
        });
      }
    }

    this.violations.push(...corruptions);
    return corruptions;
  }

  /**
   * Create a protected proxy for context
   */
  createProtectedProxy<T extends Record<string, unknown>>(target: T): T {
    if (!this.config.immutableCoreState) {
      return target;
    }

    return new Proxy(target, {
      set: (obj, prop, value) => {
        // Allow any non-protected key
        if (!this.protectedKeys.has(prop as string)) {
          obj[prop as keyof T] = value;
          return true;
        }

        // Protected keys can only be set once
        if (obj[prop as keyof T] === undefined) {
          obj[prop as keyof T] = value;
          return true;
        }

        // Attempt to overwrite protected key
        this.violations.push({
          type: 'state_corruption',
          message: `Attempted to overwrite protected key '${String(prop)}'`,
          severity: 'warning',
          timestamp: new Date(),
          context: { key: String(prop), attemptedValue: value },
          recovered: true,
          recoveryStrategy: 'blocked',
        });

        return false; // Block the operation
      },

      deleteProperty: (obj, prop) => {
        // Block deletion of protected keys
        if (this.protectedKeys.has(prop as string)) {
          this.violations.push({
            type: 'state_corruption',
            message: `Attempted to delete protected key '${String(prop)}'`,
            severity: 'error',
            timestamp: new Date(),
            context: { key: String(prop) },
            recovered: true,
            recoveryStrategy: 'blocked',
          });
          return false;
        }

        delete obj[prop as keyof T];
        return true;
      },
    });
  }

  /**
   * Get violations
   */
  getViolations(): SafeguardViolation[] {
    return [...this.violations];
  }
}

// ============================================
// CAPABILITY VALIDATOR
// ============================================

export class CapabilityValidator {
  private config: SafeguardConfig;
  private violations: SafeguardViolation[] = [];

  constructor(config: Partial<SafeguardConfig> = {}) {
    this.config = { ...DEFAULT_SAFEGUARD_CONFIG, ...config };
  }

  /**
   * Validate a capability before registration
   */
  validateCapability(capability: unknown): {
    valid: boolean;
    violations: string[];
  } {
    const violations: string[] = [];

    // Check if capability is an object
    if (!capability || typeof capability !== 'object') {
      violations.push('Capability must be an object');
      return { valid: false, violations };
    }

    const cap = capability as Record<string, unknown>;

    // Check required fields
    if (!cap.id || typeof cap.id !== 'string') {
      violations.push('Capability must have a string id');
    }

    if (!cap.domain || typeof cap.domain !== 'string') {
      violations.push('Capability must have a string domain');
    }

    // Check execute function
    if (!cap.execute) {
      violations.push('Capability must have an execute function');
    } else if (typeof cap.execute !== 'function') {
      violations.push('Capability execute must be a function');
    }

    // Check for dangerous patterns
    const executeStr = cap.execute ? cap.execute.toString() : '';
    
    if (executeStr.includes('while(true)') || executeStr.includes('while (true)')) {
      violations.push('Capability contains potential infinite loop (while(true))');
    }

    if (executeStr.includes('process.exit')) {
      violations.push('Capability attempts to exit process');
    }

    // Record violations
    if (violations.length > 0) {
      this.violations.push({
        type: 'invalid_capability',
        message: `Capability validation failed: ${violations.join(', ')}`,
        severity: 'error',
        timestamp: new Date(),
        context: { capabilityId: cap.id, violations },
        recovered: false,
      });
    }

    return {
      valid: violations.length === 0,
      violations,
    };
  }

  /**
   * Validate execution config
   */
  validateConfig(config: unknown): {
    valid: boolean;
    violations: string[];
    sanitized?: Record<string, unknown>;
  } {
    const violations: string[] = [];
    
    if (!config || typeof config !== 'object') {
      return { valid: true, violations: [], sanitized: {} };
    }

    const cfg = config as Record<string, unknown>;
    const sanitized: Record<string, unknown> = { ...cfg };

    // Enforce retry limits
    if (typeof cfg.maxRetries === 'number') {
      if (cfg.maxRetries > this.config.maxRetriesPerTask) {
        violations.push(`maxRetries capped from ${cfg.maxRetries} to ${this.config.maxRetriesPerTask}`);
        sanitized.maxRetries = this.config.maxRetriesPerTask;
      }
      if (cfg.maxRetries < 0) {
        violations.push('maxRetries cannot be negative, set to 0');
        sanitized.maxRetries = 0;
      }
    }

    // Enforce timeout limits
    if (typeof cfg.timeout === 'number') {
      if (cfg.timeout > 60000) {
        violations.push(`timeout capped from ${cfg.timeout}ms to 60000ms`);
        sanitized.timeout = 60000;
      }
      if (cfg.timeout < 100) {
        violations.push('timeout too low, set to 100ms minimum');
        sanitized.timeout = 100;
      }
    }

    // Check for dangerous boolean flags
    if (cfg.retry === true && cfg.maxRetries === undefined) {
      violations.push('retry=true requires maxRetries to be set');
      sanitized.maxRetries = this.config.maxRetriesPerTask;
    }

    // Record violations
    if (violations.length > 0) {
      this.violations.push({
        type: 'invalid_config',
        message: `Config sanitized: ${violations.join('; ')}`,
        severity: 'warning',
        timestamp: new Date(),
        context: { originalConfig: cfg, sanitizedConfig: sanitized },
        recovered: true,
        recoveryStrategy: 'sanitized',
      });
    }

    return {
      valid: true, // Sanitized configs are valid
      violations,
      sanitized,
    };
  }

  /**
   * Get violations
   */
  getViolations(): SafeguardViolation[] {
    return [...this.violations];
  }
}

// ============================================
// TRACE LIMITER
// ============================================

export class TraceLimiter {
  private config: SafeguardConfig;
  private entries: unknown[] = [];
  private totalSize: number = 0;
  private violations: SafeguardViolation[] = [];

  constructor(config: Partial<SafeguardConfig> = {}) {
    this.config = { ...DEFAULT_SAFEGUARD_CONFIG, ...config };
  }

  /**
   * Add an entry to the trace
   */
  addEntry(entry: unknown): boolean {
    const entrySize = JSON.stringify(entry).length;
    
    // Check entry count limit
    if (this.entries.length >= this.config.maxTraceEntries) {
      this.violations.push({
        type: 'trace_size_exceeded',
        message: `Trace entry limit reached: ${this.config.maxTraceEntries}`,
        severity: 'warning',
        timestamp: new Date(),
        recovered: true,
        recoveryStrategy: 'oldest_evicted',
      });
      
      // Evict oldest
      const removed = this.entries.shift();
      this.totalSize -= JSON.stringify(removed).length;
    }

    // Check size limit
    const newSizeKB = (this.totalSize + entrySize) / 1024;
    if (newSizeKB > this.config.maxTraceSizeKB) {
      this.violations.push({
        type: 'trace_size_exceeded',
        message: `Trace size limit reached: ${newSizeKB.toFixed(1)}KB > ${this.config.maxTraceSizeKB}KB`,
        severity: 'warning',
        timestamp: new Date(),
        recovered: true,
        recoveryStrategy: 'oldest_evicted',
      });
      
      // Evict oldest until we have space
      while (this.entries.length > 0 && 
             (this.totalSize + entrySize) / 1024 > this.config.maxTraceSizeKB * 0.9) {
        const removed = this.entries.shift();
        this.totalSize -= JSON.stringify(removed).length;
      }
    }

    this.entries.push(entry);
    this.totalSize += entrySize;
    return true;
  }

  /**
   * Get trace entries
   */
  getEntries(): unknown[] {
    return [...this.entries];
  }

  /**
   * Get trace stats
   */
  getStats(): {
    entryCount: number;
    sizeKB: number;
    maxEntries: number;
    maxSizeKB: number;
  } {
    return {
      entryCount: this.entries.length,
      sizeKB: this.totalSize / 1024,
      maxEntries: this.config.maxTraceEntries,
      maxSizeKB: this.config.maxTraceSizeKB,
    };
  }

  /**
   * Get violations
   */
  getViolations(): SafeguardViolation[] {
    return [...this.violations];
  }
}

// ============================================
// RUNTIME SAFEGUARD MANAGER
// ============================================

export class RuntimeSafeguardManager {
  private config: SafeguardConfig;
  private budget: ExecutionBudget;
  private stateGuard: StateGuard;
  private capabilityValidator: CapabilityValidator;
  private traceLimiter: TraceLimiter;

  constructor(config: Partial<SafeguardConfig> = {}) {
    this.config = { ...DEFAULT_SAFEGUARD_CONFIG, ...config };
    this.budget = new ExecutionBudget(this.config);
    this.stateGuard = new StateGuard(this.config);
    this.capabilityValidator = new CapabilityValidator(this.config);
    this.traceLimiter = new TraceLimiter(this.config);
  }

  /**
   * Get execution budget
   */
  getBudget(): ExecutionBudget {
    return this.budget;
  }

  /**
   * Get state guard
   */
  getStateGuard(): StateGuard {
    return this.stateGuard;
  }

  /**
   * Get capability validator
   */
  getCapabilityValidator(): CapabilityValidator {
    return this.capabilityValidator;
  }

  /**
   * Get trace limiter
   */
  getTraceLimiter(): TraceLimiter {
    return this.traceLimiter;
  }

  /**
   * Check if execution can continue
   */
  canContinue(): { allowed: boolean; reason?: string } {
    return this.budget.canContinue();
  }

  /**
   * Record retry with budget check
   */
  recordRetry(): boolean {
    return this.budget.recordRetry();
  }

  /**
   * Record capability execution
   */
  recordCapabilityExecution(): boolean {
    return this.budget.recordCapabilityExecution();
  }

  /**
   * Validate and sanitize config
   */
  validateConfig(config: unknown): {
    valid: boolean;
    violations: string[];
    sanitized?: Record<string, unknown>;
  } {
    return this.capabilityValidator.validateConfig(config);
  }

  /**
   * Create protected context
   */
  createProtectedContext<T extends Record<string, unknown>>(context: T): T {
    return this.stateGuard.createProtectedProxy(context);
  }

  /**
   * Add trace entry with limits
   */
  addTraceEntry(entry: unknown): boolean {
    return this.traceLimiter.addEntry(entry);
  }

  /**
   * Get comprehensive safeguard report
   */
  getReport(): {
    budget: SafeguardReport;
    stateViolations: SafeguardViolation[];
    capabilityViolations: SafeguardViolation[];
    traceViolations: SafeguardViolation[];
    allViolations: SafeguardViolation[];
    totalViolations: number;
    runtimeHealthy: boolean;
  } {
    const budgetReport = this.budget.getReport();
    const stateViolations = this.stateGuard.getViolations();
    const capabilityViolations = this.capabilityValidator.getViolations();
    const traceViolations = this.traceLimiter.getViolations();
    
    const allViolations = [
      ...budgetReport.violations,
      ...stateViolations,
      ...capabilityViolations,
      ...traceViolations,
    ];

    const runtimeHealthy = 
      budgetReport.criticalCount === 0 &&
      allViolations.filter(v => v.severity === 'critical' && !v.recovered).length === 0;

    return {
      budget: budgetReport,
      stateViolations,
      capabilityViolations,
      traceViolations,
      allViolations,
      totalViolations: allViolations.length,
      runtimeHealthy,
    };
  }

  /**
   * Get current config
   */
  getConfig(): SafeguardConfig {
    return { ...this.config };
  }
}

// ============================================
// FACTORY FUNCTION
// ============================================

/**
 * Create a runtime safeguard manager
 */
export function createRuntimeSafeguards(
  config: Partial<SafeguardConfig> = {}
): RuntimeSafeguardManager {
  return new RuntimeSafeguardManager(config);
}

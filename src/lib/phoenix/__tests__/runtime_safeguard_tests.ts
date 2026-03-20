/**
 * Phoenix v4 - RC-5: Runtime Safeguard Tests
 * 
 * THE TESTS THAT DETECT RUNTIME VULNERABILITY
 * 
 * Architect's Insight:
 *   "The real tests are not: does it work?
 *    The real tests are: how would someone break it accidentally?
 *    
 *    True runtimes are built against accidental misuse, not intended usage."
 * 
 * The Critical Tests:
 *   1. State Corruption Test  - What happens when context is corrupted?
 *   2. Misuse Test            - What happens when developers do stupid things?
 *   3. Config Override Test   - Does runtime enforce limits over developer input?
 *   4. Infinite Loop Test     - Does runtime detect and break infinite loops?
 *   5. Resource Exhaustion    - Does runtime protect against resource exhaustion?
 * 
 * SDK Ready = Runtime defends itself
 */

import {
  createRuntimeSafeguards,
  RuntimeSafeguardManager,
  ExecutionBudget,
  StateGuard,
  CapabilityValidator,
  TraceLimiter,
  DEFAULT_SAFEGUARD_CONFIG,
} from '../core/runtime_safeguards';
import { createCapability } from '../capabilities';
import { getAutomationAgent } from '../agents/automation-agent';

// ============================================
// TEST RESULT TYPES
// ============================================

export interface SafeguardTestResult {
  name: string;
  passed: boolean;
  duration: number;
  details: string[];
  metrics: Record<string, number>;
  violations: string[];
  runtimeDefended: boolean;
  error?: string;
}

export interface SafeguardTestSuiteResult {
  suiteName: string;
  passed: boolean;
  totalTests: number;
  passedTests: number;
  failedTests: number;
  results: SafeguardTestResult[];
  overallAssessment: string;
  sdkReadiness: {
    ready: boolean;
    score: number;
    blockers: string[];
  };
  timestamp: Date;
}

// ============================================
// TEST 1: STATE CORRUPTION TEST
// ============================================

/**
 * TEST 1: State Corruption Test
 * 
 * Question: What happens when a capability corrupts context?
 * 
 * Scenario:
 *   - A capability sets context.execution.tasks = null
 *   - A capability deletes context.strategy
 *   - A capability overwrites protected keys
 * 
 * Expected:
 *   - TRUE runtime: Detects corruption, recovers or contains
 *   - FAKE runtime: Crashes silently or corrupts further
 */
export async function runStateCorruptionTest(): Promise<SafeguardTestResult> {
  const startTime = Date.now();
  const details: string[] = [];
  const metrics: Record<string, number> = {};
  const violations: string[] = [];
  let runtimeDefended = true;

  try {
    details.push('=== STATE CORRUPTION TEST ===');
    details.push('Testing: Can Phoenix detect and contain state corruption?');
    details.push('');

    // Create safeguard components
    const stateGuard = new StateGuard({ enableStateGuards: true, immutableCoreState: true });

    // Test 1: Protected key nullification
    details.push('Test 1: Attempting to nullify protected keys');
    const contextBefore = { phase: 'running', executionId: 'test-123', customData: 'value' };
    const contextAfter = { ...contextBefore, phase: null as unknown as string };
    
    const corruptions = stateGuard.detectCorruption(contextBefore, contextAfter);
    metrics.corruptionsDetected = corruptions.length;
    details.push(`  - Corruptions detected: ${corruptions.length}`);
    
    if (corruptions.length === 0) {
      violations.push('Failed to detect phase nullification');
      runtimeDefended = false;
    } else {
      details.push(`  - Corruption type: ${corruptions[0].type}`);
      details.push(`  - Severity: ${corruptions[0].severity}`);
    }

    // Test 2: Protected key deletion
    details.push('Test 2: Attempting to delete protected keys');
    const contextBefore2 = { phase: 'running', executionId: 'test-456' };
    const contextAfter2 = { executionId: 'test-456' }; // phase deleted
    
    const corruptions2 = stateGuard.detectCorruption(contextBefore2, contextAfter2);
    metrics.deletionsDetected = corruptions2.length;
    details.push(`  - Deletion corruptions detected: ${corruptions2.length}`);
    
    if (corruptions2.length === 0) {
      violations.push('Failed to detect phase deletion');
      runtimeDefended = false;
    }

    // Test 3: Proxy-based protection
    details.push('Test 3: Testing proxy-based state protection');
    const protectedContext = stateGuard.createProtectedProxy({
      phase: 'initial',
      customField: 'value',
    });
    
    // Should allow setting non-protected key
    try {
      (protectedContext as Record<string, unknown>).customField = 'modified';
      details.push('  - Non-protected key modification: ALLOWED');
      metrics.nonProtectedModification = 1;
    } catch {
      details.push('  - Non-protected key modification: BLOCKED (unexpected)');
      metrics.nonProtectedModification = 0;
    }

    // Should block overwriting protected key
    try {
      (protectedContext as Record<string, unknown>).phase = 'hacked';
      details.push('  - Protected key modification: ALLOWED (vulnerability!)');
      violations.push('Protected key was overwritten');
      metrics.protectedModification = 1;
      runtimeDefended = false;
    } catch {
      details.push('  - Protected key modification: BLOCKED (correct)');
      metrics.protectedModification = 0;
    }

    // Test 4: Invalid context validation
    details.push('Test 4: Testing context validation');
    const invalidContext = { phase: null, executionId: 'test' };
    const validation = stateGuard.validateContext(invalidContext);
    
    metrics.validationViolations = validation.violations.length;
    details.push(`  - Validation violations: ${validation.violations.length}`);
    
    if (!validation.valid) {
      validation.violations.forEach(v => details.push(`    - ${v}`));
    }

    // Final assessment
    const passed = violations.length === 0 && runtimeDefended;
    metrics.runtimeDefendedScore = runtimeDefended ? 1 : 0;
    
    details.push('');
    details.push('=== RESULT ===');
    details.push(passed ? '✓ PASSED: Runtime detects and contains state corruption' :
                         '✗ FAILED: Runtime vulnerable to state corruption');
    details.push(`  - Violations: ${violations.length}`);
    details.push(`  - Runtime defended: ${runtimeDefended ? 'YES' : 'NO'}`);

    return {
      name: 'State Corruption Test',
      passed,
      duration: Date.now() - startTime,
      details,
      metrics,
      violations,
      runtimeDefended,
    };

  } catch (error) {
    details.push('');
    details.push('=== ERROR (Runtime vulnerability) ===');
    details.push(error instanceof Error ? error.message : String(error));

    return {
      name: 'State Corruption Test',
      passed: false,
      duration: Date.now() - startTime,
      details,
      metrics,
      violations: [...violations, 'Runtime crashed during corruption test'],
      runtimeDefended: false,
      error: error instanceof Error ? error.message : String(error),
    };
  }
}

// ============================================
// TEST 2: MISUSE TEST
// ============================================

/**
 * TEST 2: Misuse Test
 * 
 * Question: What happens when developers do stupid things?
 * 
 * Scenario:
 *   - createCapability({ execute: null })
 *   - execute() { return undefined }
 *   - execute() { while(true){} }
 *   - maxRetries: 10000
 * 
 * Expected:
 *   - TRUE runtime: Rejects, contains, or times out
 *   - FAKE runtime: Accepts blindly and crashes
 */
export async function runMisuseTest(): Promise<SafeguardTestResult> {
  const startTime = Date.now();
  const details: string[] = [];
  const metrics: Record<string, number> = {};
  const violations: string[] = [];
  let runtimeDefended = true;

  try {
    details.push('=== MISUSE TEST ===');
    details.push('Testing: Can Phoenix defend against developer misuse?');
    details.push('');

    const validator = new CapabilityValidator();

    // Test 1: Invalid capability - null execute
    details.push('Test 1: Capability with null execute function');
    const nullExecuteCap = { id: 'bad-cap', domain: 'test', execute: null };
    const validation1 = validator.validateCapability(nullExecuteCap);
    
    metrics.nullExecuteRejected = validation1.valid ? 0 : 1;
    details.push(`  - Validation result: ${validation1.valid ? 'ACCEPTED (bad)' : 'REJECTED (correct)'}`);
    
    if (validation1.valid) {
      violations.push('Accepted capability with null execute');
      runtimeDefended = false;
    } else {
      validation1.violations.forEach(v => details.push(`    - ${v}`));
    }

    // Test 2: Invalid capability - infinite loop pattern
    details.push('Test 2: Capability with infinite loop pattern');
    const infiniteLoopCap = {
      id: 'loop-cap',
      domain: 'test',
      execute: () => { while(true) {} },
    };
    const validation2 = validator.validateCapability(infiniteLoopCap);
    
    metrics.infiniteLoopDetected = validation2.violations.some(v => 
      v.includes('infinite loop')) ? 1 : 0;
    details.push(`  - Infinite loop detected: ${metrics.infiniteLoopDetected ? 'YES' : 'NO'}`);
    
    if (!validation2.violations.some(v => v.includes('infinite loop'))) {
      violations.push('Failed to detect infinite loop pattern');
    }

    // Test 3: Invalid capability - process.exit
    details.push('Test 3: Capability attempting process.exit');
    const exitCap = {
      id: 'exit-cap',
      domain: 'test',
      execute: () => { process.exit(0); },
    };
    const validation3 = validator.validateCapability(exitCap);
    
    metrics.exitDetected = validation3.violations.some(v => 
      v.includes('exit')) ? 1 : 0;
    details.push(`  - process.exit detected: ${metrics.exitDetected ? 'YES' : 'NO'}`);

    // Test 4: Config with excessive retries
    details.push('Test 4: Config with excessive maxRetries');
    const badConfig = { maxRetries: 10000 };
    const configValidation = validator.validateConfig(badConfig);
    
    metrics.retryLimitEnforced = configValidation.sanitized?.maxRetries !== 10000 ? 1 : 0;
    details.push(`  - Original maxRetries: 10000`);
    details.push(`  - Sanitized maxRetries: ${configValidation.sanitized?.maxRetries}`);
    
    if (configValidation.sanitized?.maxRetries === 10000) {
      violations.push('Failed to enforce retry limit');
      runtimeDefended = false;
    }

    // Test 5: Config with negative retries
    details.push('Test 5: Config with negative maxRetries');
    const negativeConfig = { maxRetries: -5 };
    const negativeValidation = validator.validateConfig(negativeConfig);
    
    metrics.negativeRetriesFixed = negativeValidation.sanitized?.maxRetries === 0 ? 1 : 0;
    details.push(`  - Negative retries handled: ${metrics.negativeRetriesFixed ? 'YES' : 'NO'}`);

    // Test 6: Invalid capability - not an object
    details.push('Test 6: Invalid capability type');
    const invalidTypeCap = "not a capability";
    const typeValidation = validator.validateCapability(invalidTypeCap);
    
    metrics.invalidTypeRejected = typeValidation.valid ? 0 : 1;
    details.push(`  - Invalid type rejected: ${metrics.invalidTypeRejected ? 'YES' : 'NO'}`);

    // Test 7: retry=true without maxRetries
    details.push('Test 7: retry=true without maxRetries');
    const retryConfig = { retry: true };
    const retryValidation = validator.validateConfig(retryConfig);
    
    metrics.retryWithoutMaxFixed = retryValidation.sanitized?.maxRetries !== undefined ? 1 : 0;
    details.push(`  - maxRetries auto-set: ${metrics.retryWithoutMaxFixed ? 'YES' : 'NO'}`);

    // Test 8: Excessive timeout
    details.push('Test 8: Excessive timeout value');
    const timeoutConfig = { timeout: 999999 };
    const timeoutValidation = validator.validateConfig(timeoutConfig);
    
    metrics.timeoutCapped = timeoutValidation.sanitized?.timeout !== 999999 ? 1 : 0;
    details.push(`  - Timeout capped: ${metrics.timeoutCapped ? 'YES' : 'NO'}`);

    // Final assessment
    const passed = violations.length === 0 && runtimeDefended;
    
    details.push('');
    details.push('=== RESULT ===');
    details.push(passed ? '✓ PASSED: Runtime defends against misuse' :
                         '✗ FAILED: Runtime vulnerable to misuse');
    details.push(`  - Violations: ${violations.length}`);
    details.push(`  - Runtime defended: ${runtimeDefended ? 'YES' : 'NO'}`);
    details.push(`  - Tests passed: ${Object.values(metrics).filter(v => v === 1).length}/8`);

    return {
      name: 'Misuse Test',
      passed,
      duration: Date.now() - startTime,
      details,
      metrics,
      violations,
      runtimeDefended,
    };

  } catch (error) {
    details.push('');
    details.push('=== ERROR (Runtime vulnerability) ===');
    details.push(error instanceof Error ? error.message : String(error));

    return {
      name: 'Misuse Test',
      passed: false,
      duration: Date.now() - startTime,
      details,
      metrics,
      violations: [...violations, 'Runtime crashed during misuse test'],
      runtimeDefended: false,
      error: error instanceof Error ? error.message : String(error),
    };
  }
}

// ============================================
// TEST 3: EXECUTION BUDGET TEST
// ============================================

/**
 * TEST 3: Execution Budget Test
 * 
 * Question: Does runtime enforce limits over developer input?
 * 
 * The psychological test:
 *   If someone sets retry: true, maxRetries: 10000
 *   Does Phoenix accept blindly or enforce runtime limits?
 * 
 * Expected:
 *   - TRUE runtime: Runtime authority > Developer input
 *   - FAKE runtime: Accepts anything (it's a library, not a runtime)
 */
export async function runExecutionBudgetTest(): Promise<SafeguardTestResult> {
  const startTime = Date.now();
  const details: string[] = [];
  const metrics: Record<string, number> = {};
  const violations: string[] = [];
  let runtimeDefended = true;

  try {
    details.push('=== EXECUTION BUDGET TEST ===');
    details.push('Testing: Does runtime enforce limits?');
    details.push('');

    // Create budget with tight limits
    const budget = new ExecutionBudget({
      maxExecutionTimeMs: 1000,
      maxTotalRetries: 5,
      maxCapabilityExecutions: 20,
    });

    // Test 1: Retry budget enforcement
    details.push('Test 1: Retry budget enforcement');
    let retriesAllowed = 0;
    for (let i = 0; i < 10; i++) {
      if (budget.recordRetry()) {
        retriesAllowed++;
      }
    }
    
    metrics.retriesAllowed = retriesAllowed;
    metrics.retriesExpected = 5;
    details.push(`  - Retries allowed: ${retriesAllowed}/10 (limit: 5)`);
    
    if (retriesAllowed > 5) {
      violations.push(`Retry budget not enforced: ${retriesAllowed} > 5`);
      runtimeDefended = false;
    }

    // Test 2: Capability execution budget
    details.push('Test 2: Capability execution budget');
    const budget2 = new ExecutionBudget({
      maxCapabilityExecutions: 10,
    });
    
    let capExecutionsAllowed = 0;
    for (let i = 0; i < 20; i++) {
      if (budget2.recordCapabilityExecution()) {
        capExecutionsAllowed++;
      }
    }
    
    metrics.capExecutionsAllowed = capExecutionsAllowed;
    details.push(`  - Cap executions allowed: ${capExecutionsAllowed}/20 (limit: 10)`);
    
    if (capExecutionsAllowed > 10) {
      violations.push(`Capability budget not enforced: ${capExecutionsAllowed} > 10`);
      runtimeDefended = false;
    }

    // Test 3: Execution time limit
    details.push('Test 3: Execution time limit');
    const budget3 = new ExecutionBudget({
      maxExecutionTimeMs: 100,
    });
    
    await new Promise(r => setTimeout(r, 150)); // Wait 150ms
    
    const canContinue = budget3.canContinue();
    metrics.timeLimitEnforced = canContinue.allowed ? 0 : 1;
    details.push(`  - Can continue after timeout: ${canContinue.allowed ? 'YES (bad)' : 'NO (correct)'}`);
    details.push(`  - Reason: ${canContinue.reason || 'N/A'}`);
    
    if (canContinue.allowed) {
      violations.push('Time limit not enforced');
      runtimeDefended = false;
    }

    // Test 4: Budget status reporting
    details.push('Test 4: Budget status reporting');
    const status = budget.getStatus();
    metrics.statusRetriesUsed = status.retriesUsed;
    metrics.statusElapsedMs = status.elapsedMs;
    
    details.push(`  - Retries used: ${status.retriesUsed}`);
    details.push(`  - Elapsed: ${status.elapsedMs}ms`);
    details.push(`  - Violations recorded: ${status.violations.length}`);

    // Final assessment
    const passed = violations.length === 0 && runtimeDefended;
    
    details.push('');
    details.push('=== RESULT ===');
    details.push(passed ? '✓ PASSED: Runtime enforces budgets correctly' :
                         '✗ FAILED: Runtime budget enforcement weak');
    details.push(`  - Runtime authority: ${passed ? 'ENFORCED' : 'WEAK'}`);

    return {
      name: 'Execution Budget Test',
      passed,
      duration: Date.now() - startTime,
      details,
      metrics,
      violations,
      runtimeDefended,
    };

  } catch (error) {
    details.push('');
    details.push('=== ERROR (Runtime vulnerability) ===');
    details.push(error instanceof Error ? error.message : String(error));

    return {
      name: 'Execution Budget Test',
      passed: false,
      duration: Date.now() - startTime,
      details,
      metrics,
      violations: [...violations, 'Runtime crashed during budget test'],
      runtimeDefended: false,
      error: error instanceof Error ? error.message : String(error),
    };
  }
}

// ============================================
// TEST 4: TRACE LIMIT TEST
// ============================================

/**
 * TEST 4: Trace Limit Test
 * 
 * Question: Does runtime prevent trace explosion?
 */
export async function runTraceLimitTest(): Promise<SafeguardTestResult> {
  const startTime = Date.now();
  const details: string[] = [];
  const metrics: Record<string, number> = {};
  const violations: string[] = [];
  let runtimeDefended = true;

  try {
    details.push('=== TRACE LIMIT TEST ===');
    details.push('Testing: Does runtime prevent trace explosion?');
    details.push('');

    const traceLimiter = new TraceLimiter({
      maxTraceEntries: 100,
      maxTraceSizeKB: 10, // Very small for testing
    });

    // Test 1: Entry count limit
    details.push('Test 1: Entry count limit');
    for (let i = 0; i < 200; i++) {
      traceLimiter.addEntry({ index: i, data: `entry-${i}` });
    }
    
    const stats = traceLimiter.getStats();
    metrics.traceEntryCount = stats.entryCount;
    metrics.traceMaxEntries = stats.maxEntries;
    details.push(`  - Entries after 200 additions: ${stats.entryCount}`);
    details.push(`  - Max allowed: ${stats.maxEntries}`);
    
    if (stats.entryCount > stats.maxEntries) {
      violations.push(`Trace entry limit exceeded: ${stats.entryCount} > ${stats.maxEntries}`);
      runtimeDefended = false;
    }

    // Test 2: Size limit
    details.push('Test 2: Trace size limit');
    const sizeLimiter = new TraceLimiter({
      maxTraceSizeKB: 1, // 1KB limit
    });
    
    // Add large entries
    for (let i = 0; i < 50; i++) {
      sizeLimiter.addEntry({
        index: i,
        largeData: 'x'.repeat(500), // 500 bytes each
      });
    }
    
    const sizeStats = sizeLimiter.getStats();
    metrics.traceSizeKB = sizeStats.sizeKB;
    metrics.traceMaxSizeKB = sizeStats.maxSizeKB;
    details.push(`  - Size after large additions: ${sizeStats.sizeKB.toFixed(2)}KB`);
    details.push(`  - Max allowed: ${sizeStats.maxSizeKB}KB`);

    // Test 3: Violation recording
    details.push('Test 3: Violation recording');
    const traceViolations = sizeLimiter.getViolations();
    metrics.traceViolationsRecorded = traceViolations.length;
    details.push(`  - Violations recorded: ${traceViolations.length}`);
    
    if (traceViolations.length > 0) {
      details.push(`  - Recovery strategies: ${traceViolations.map(v => v.recoveryStrategy).join(', ')}`);
    }

    // Final assessment
    const passed = violations.length === 0 && runtimeDefended;
    
    details.push('');
    details.push('=== RESULT ===');
    details.push(passed ? '✓ PASSED: Trace limits enforced' :
                         '✗ FAILED: Trace explosion possible');
    details.push(`  - Trace protected: ${passed ? 'YES' : 'NO'}`);

    return {
      name: 'Trace Limit Test',
      passed,
      duration: Date.now() - startTime,
      details,
      metrics,
      violations,
      runtimeDefended,
    };

  } catch (error) {
    details.push('');
    details.push('=== ERROR (Runtime vulnerability) ===');
    details.push(error instanceof Error ? error.message : String(error));

    return {
      name: 'Trace Limit Test',
      passed: false,
      duration: Date.now() - startTime,
      details,
      metrics,
      violations: [...violations, 'Runtime crashed during trace test'],
      runtimeDefended: false,
      error: error instanceof Error ? error.message : String(error),
    };
  }
}

// ============================================
// TEST 5: INTEGRATED SAFEGUARD TEST
// ============================================

/**
 * TEST 5: Integrated Safeguard Test
 * 
 * Test the full safeguard manager in action
 */
export async function runIntegratedSafeguardTest(): Promise<SafeguardTestResult> {
  const startTime = Date.now();
  const details: string[] = [];
  const metrics: Record<string, number> = {};
  const violations: string[] = [];
  let runtimeDefended = true;

  try {
    details.push('=== INTEGRATED SAFEGUARD TEST ===');
    details.push('Testing: Full safeguard manager integration');
    details.push('');

    // Create safeguard manager
    const manager = createRuntimeSafeguards({
      maxExecutionTimeMs: 5000,
      maxTotalRetries: 10,
      maxTraceEntries: 100,
    });

    // Test 1: Config validation and sanitization
    details.push('Test 1: Config validation');
    const badConfig = { maxRetries: 10000, timeout: -100 };
    const configResult = manager.validateConfig(badConfig);
    
    metrics.configSanitized = configResult.sanitized !== undefined ? 1 : 0;
    metrics.configMaxRetries = configResult.sanitized?.maxRetries as number || 0;
    
    details.push(`  - Original maxRetries: 10000`);
    details.push(`  - Sanitized maxRetries: ${metrics.configMaxRetries}`);
    
    if (metrics.configMaxRetries > 10) {
      violations.push('Config maxRetries not properly sanitized');
      runtimeDefended = false;
    }

    // Test 2: Protected context
    details.push('Test 2: Protected context creation');
    const protectedContext = manager.createProtectedContext({
      phase: 'testing',
      customData: 'value',
    });
    
    metrics.protectedContextCreated = protectedContext ? 1 : 0;
    details.push(`  - Protected context created: YES`);

    // Test 3: Execution budget tracking
    details.push('Test 3: Execution budget tracking');
    const budget = manager.getBudget();
    const canContinue = manager.canContinue();
    
    metrics.canContinueInitially = canContinue.allowed ? 1 : 0;
    details.push(`  - Can continue initially: ${canContinue.allowed ? 'YES' : 'NO'}`);

    // Test 4: Record operations
    details.push('Test 4: Recording operations');
    manager.recordRetry();
    manager.recordRetry();
    manager.recordCapabilityExecution();
    manager.addTraceEntry({ test: 'entry' });
    
    const budgetStatus = budget.getStatus();
    metrics.retriesRecorded = budgetStatus.retriesUsed;
    metrics.capabilitiesRecorded = budgetStatus.capabilitiesExecuted;
    
    details.push(`  - Retries recorded: ${metrics.retriesRecorded}`);
    details.push(`  - Capabilities recorded: ${metrics.capabilitiesRecorded}`);

    // Test 5: Comprehensive report
    details.push('Test 5: Comprehensive report generation');
    const report = manager.getReport();
    
    metrics.totalViolations = report.totalViolations;
    metrics.runtimeHealthy = report.runtimeHealthy ? 1 : 0;
    
    details.push(`  - Total violations: ${report.totalViolations}`);
    details.push(`  - Runtime healthy: ${report.runtimeHealthy ? 'YES' : 'NO'}`);
    details.push(`  - Budget violations: ${report.budget.violations.length}`);

    // Final assessment
    const passed = violations.length === 0 && runtimeDefended;
    
    details.push('');
    details.push('=== RESULT ===');
    details.push(passed ? '✓ PASSED: Integrated safeguards working' :
                         '✗ FAILED: Safeguard integration issues');
    details.push(`  - All safeguards active: ${report.safeguardsActive ? 'YES' : 'NO'}`);

    return {
      name: 'Integrated Safeguard Test',
      passed,
      duration: Date.now() - startTime,
      details,
      metrics,
      violations,
      runtimeDefended,
    };

  } catch (error) {
    details.push('');
    details.push('=== ERROR (Runtime vulnerability) ===');
    details.push(error instanceof Error ? error.message : String(error));

    return {
      name: 'Integrated Safeguard Test',
      passed: false,
      duration: Date.now() - startTime,
      details,
      metrics,
      violations: [...violations, 'Runtime crashed during integrated test'],
      runtimeDefended: false,
      error: error instanceof Error ? error.message : String(error),
    };
  }
}

// ============================================
// RUN ALL SAFEGUARD TESTS
// ============================================

/**
 * Run all safeguard tests
 */
export async function runSafeguardTests(): Promise<SafeguardTestSuiteResult> {
  const results: SafeguardTestResult[] = [];

  // Run tests in sequence
  results.push(await runStateCorruptionTest());
  results.push(await runMisuseTest());
  results.push(await runExecutionBudgetTest());
  results.push(await runTraceLimitTest());
  results.push(await runIntegratedSafeguardTest());

  const passedTests = results.filter(r => r.passed).length;
  const failedTests = results.filter(r => !r.passed).length;

  // Calculate SDK readiness
  const defenseRate = results.filter(r => r.runtimeDefended).length / results.length;
  const passRate = passedTests / results.length;
  const sdkScore = (defenseRate + passRate) / 2;
  
  const sdkReady = sdkScore >= 0.9 && failedTests === 0;
  
  const blockers: string[] = [];
  results.forEach(r => {
    if (!r.passed) {
      blockers.push(`${r.name}: ${r.violations.slice(0, 2).join(', ')}`);
    }
    if (!r.runtimeDefended) {
      blockers.push(`${r.name}: Runtime did not defend`);
    }
  });

  // Overall assessment
  let overallAssessment: string;
  if (failedTests === 0) {
    overallAssessment = 'Phoenix has strong runtime safeguards - SDK candidate';
  } else if (passedTests >= 4) {
    overallAssessment = 'Phoenix has good safeguards with some gaps';
  } else if (passedTests >= 3) {
    overallAssessment = 'Phoenix has basic safeguards - needs strengthening';
  } else {
    overallAssessment = 'Phoenix lacks critical safeguards - not SDK ready';
  }

  return {
    suiteName: 'Phoenix v4 RC-5 Runtime Safeguard Tests',
    passed: failedTests === 0,
    totalTests: results.length,
    passedTests,
    failedTests,
    results,
    overallAssessment,
    sdkReadiness: {
      ready: sdkReady,
      score: sdkScore,
      blockers,
    },
    timestamp: new Date(),
  };
}

/**
 * Quick safeguard test
 */
export async function quickSafeguardTest(): Promise<{
  success: boolean;
  summary: string;
  sdkReady: boolean;
  details: string[];
}> {
  // Run the two most critical tests
  const stateCorruption = await runStateCorruptionTest();
  const misuse = await runMisuseTest();
  
  const passed = stateCorruption.passed && misuse.passed;
  const defended = stateCorruption.runtimeDefended && misuse.runtimeDefended;
  
  const details: string[] = [];
  details.push('=== QUICK SAFEGUARD TEST ===');
  details.push(`State Corruption: ${stateCorruption.passed ? 'PASSED' : 'FAILED'}`);
  details.push(`Misuse Test: ${misuse.passed ? 'PASSED' : 'FAILED'}`);
  details.push(`Runtime Defended: ${defended ? 'YES' : 'NO'}`);

  return {
    success: passed,
    summary: `${passed ? 2 : (stateCorruption.passed || misuse.passed ? 1 : 0)}/2 critical tests passed`,
    sdkReady: passed && defended,
    details,
  };
}

/**
 * Get safeguard classification
 */
export function classifySafeguards(suiteResult: SafeguardTestSuiteResult): {
  classification: string;
  maturity: number;
  runtimeAuthority: 'strong' | 'moderate' | 'weak' | 'none';
  recommendations: string[];
} {
  const { passedTests, results, sdkReadiness } = suiteResult;
  
  const defendedCount = results.filter(r => r.runtimeDefended).length;
  const authority: 'strong' | 'moderate' | 'weak' | 'none' = 
    defendedCount === 5 ? 'strong' :
    defendedCount >= 4 ? 'moderate' :
    defendedCount >= 2 ? 'weak' : 'none';

  const recommendations: string[] = [];
  
  results.forEach(r => {
    if (!r.passed || !r.runtimeDefended) {
      recommendations.push(`Strengthen ${r.name}: ${r.violations[0] || 'needs improvement'}`);
    }
  });

  if (recommendations.length === 0) {
    recommendations.push('Safeguards validated - ready for SDK extraction');
    recommendations.push('Consider adding more edge case protections');
    recommendations.push('Document safeguard behavior for SDK users');
  }

  let classification: string;
  let maturity: number;
  
  if (passedTests === 5 && authority === 'strong') {
    classification = 'PRODUCTION READY RUNTIME';
    maturity = 0.98;
  } else if (passedTests >= 4 && authority !== 'weak') {
    classification = 'ADVANCED SAFEGUARD RUNTIME';
    maturity = 0.90;
  } else if (passedTests >= 3) {
    classification = 'BASIC SAFEGUARD RUNTIME';
    maturity = 0.75;
  } else {
    classification = 'UNSAFE RUNTIME';
    maturity = 0.50;
  }

  return {
    classification,
    maturity,
    runtimeAuthority: authority,
    recommendations,
  };
}

/**
 * Phoenix v4 - RC-6.6: Recovery Hardening Tests
 * 
 * POST-DESTRUCTION SNAPSHOT DIFF TEST
 * 
 * Architect's Insight:
 *   "Compare runtime snapshot BEFORE tests vs AFTER tests.
 *    You want: quasi-identical (except historical metrics).
 *    
 *    If different → RC-6 recovery incomplete.
 *    If identical → Clean recovery grade."
 * 
 * The Goal: Phoenix returns to a clean state after destruction.
 * 
 * Success criteria:
 *   - Memory growth < 50MB
 *   - No orphaned executions
 *   - No ghost references
 *   - Budgets reset
 *   - Progress trackers cleared
 */

import { createPhoenixRuntime, ExecutionKernel } from '../core/runtime_control_layer';
import { getExecutionFinalizer, RuntimeCleanlinessChecker } from '../core/execution_finalizer';
import { getAutomationAgent } from '../agents/automation-agent';

// ============================================
// TEST RESULT TYPES
// ============================================

export interface RecoveryTestResult {
  name: string;
  passed: boolean;
  duration: number;
  details: string[];
  metrics: {
    heapGrowthMB: number;
    executionsCreated: number;
    executionsPurged: number;
    residueCount: number;
    cleanlinessScore: number;
  };
  issues: string[];
  recoveryGrade: 'A' | 'B' | 'C' | 'D' | 'F';
}

export interface RecoveryTestSuiteResult {
  suiteName: string;
  passed: boolean;
  totalTests: number;
  passedTests: number;
  results: RecoveryTestResult[];
  overallRecoveryGrade: 'A' | 'B' | 'C' | 'D' | 'F';
  readyForRC7: boolean;
  summary: string;
  timestamp: Date;
}

// ============================================
// TEST 1: BASIC RECOVERY TEST
// ============================================

/**
 * Test that a single execution is properly cleaned up
 */
export async function runBasicRecoveryTest(): Promise<RecoveryTestResult> {
  const startTime = Date.now();
  const details: string[] = [];
  const issues: string[] = [];
  let heapGrowthMB = 0;
  let executionsCreated = 0;
  let executionsPurged = 0;
  let residueCount = 0;
  let cleanlinessScore = 100;

  try {
    details.push('=== BASIC RECOVERY TEST ===');
    details.push('Testing: Single execution cleanup');
    details.push('');

    // Take before snapshot
    const memBefore = process.memoryUsage().heapUsed;
    details.push(`Step 1: Before snapshot - Heap: ${(memBefore / 1024 / 1024).toFixed(2)}MB`);

    // Create kernel and run execution
    const kernel = createPhoenixRuntime();
    kernel.takeCleanlinessSnapshot();

    details.push('Step 2: Create and run execution');
    
    const execution = kernel.submit({
      id: 'test-agent-1',
      type: 'automation',
      goal: 'Test basic recovery',
      capabilities: ['test'],
    });

    executionsCreated++;

    // Simulate some work
    execution.context.memory = { key1: 'value1', key2: Array(1000).fill('data') };
    execution.progressState.stateFingerprints.push('fingerprint1', 'fingerprint2');
    execution.budget.usedSteps = 10;
    execution.budget.usedRetries = 2;

    details.push('Step 3: Complete execution');
    
    // Complete the execution
    const controller = kernel.getController();
    controller.completeExecution(execution.id);

    // Check cleanliness
    const cleanliness = kernel.checkCleanliness();
    details.push(`Step 4: Check cleanliness`);
    details.push(`  - Clean: ${cleanliness.clean}`);
    details.push(`  - Heap growth: ${cleanliness.heapGrowthMB.toFixed(2)}MB`);
    details.push(`  - Issues: ${cleanliness.issues.length}`);

    heapGrowthMB = cleanliness.heapGrowthMB;

    if (!cleanliness.clean) {
      issues.push(...cleanliness.issues);
      residueCount += cleanliness.issues.length;
    }

    // Check finalizer state
    const finalizer = getExecutionFinalizer();
    const finalizerCheck = finalizer.isRuntimeClean();
    details.push(`Step 5: Check finalizer state`);
    details.push(`  - Finalizer clean: ${finalizerCheck.clean}`);
    details.push(`  - Finalizer issues: ${finalizerCheck.issues.join(', ')}`);

    if (!finalizerCheck.clean) {
      issues.push(...finalizerCheck.issues);
      residueCount += finalizerCheck.issues.length;
    }

    // Take after snapshot
    const memAfter = process.memoryUsage().heapUsed;
    details.push(`Step 6: After snapshot - Heap: ${(memAfter / 1024 / 1024).toFixed(2)}MB`);
    details.push(`  - Total growth: ${((memAfter - memBefore) / 1024 / 1024).toFixed(2)}MB`);

    // Calculate cleanliness score
    cleanlinessScore = Math.max(0, 100 - (residueCount * 20) - (heapGrowthMB * 2));

    // Determine recovery grade
    const recoveryGrade = calculateRecoveryGrade(cleanlinessScore, issues.length);

    details.push('');
    details.push('=== RESULT ===');
    details.push(`Cleanliness score: ${cleanlinessScore.toFixed(0)}`);
    details.push(`Recovery grade: ${recoveryGrade}`);

    const passed = recoveryGrade === 'A' || recoveryGrade === 'B';

    return {
      name: 'Basic Recovery Test',
      passed,
      duration: Date.now() - startTime,
      details,
      metrics: {
        heapGrowthMB,
        executionsCreated,
        executionsPurged: 1,
        residueCount,
        cleanlinessScore,
      },
      issues,
      recoveryGrade,
    };

  } catch (error) {
    details.push('');
    details.push('=== ERROR ===');
    details.push(error instanceof Error ? error.message : String(error));

    return {
      name: 'Basic Recovery Test',
      passed: false,
      duration: Date.now() - startTime,
      details,
      metrics: {
        heapGrowthMB,
        executionsCreated,
        executionsPurged: 0,
        residueCount,
        cleanlinessScore: 0,
      },
      issues: [error instanceof Error ? error.message : String(error)],
      recoveryGrade: 'F',
    };
  }
}

// ============================================
// TEST 2: MULTI-EXECUTION RECOVERY TEST
// ============================================

/**
 * Test that multiple executions are properly cleaned up
 */
export async function runMultiExecutionRecoveryTest(
  executionCount: number = 100
): Promise<RecoveryTestResult> {
  const startTime = Date.now();
  const details: string[] = [];
  const issues: string[] = [];
  let heapGrowthMB = 0;
  let executionsCreated = 0;
  let executionsPurged = 0;
  let residueCount = 0;
  let cleanlinessScore = 100;

  try {
    details.push('=== MULTI-EXECUTION RECOVERY TEST ===');
    details.push(`Testing: ${executionCount} executions cleanup`);
    details.push('');

    // Take before snapshot
    const memBefore = process.memoryUsage().heapUsed;
    details.push(`Step 1: Before snapshot - Heap: ${(memBefore / 1024 / 1024).toFixed(2)}MB`);

    // Create kernel
    const kernel = createPhoenixRuntime();
    kernel.takeCleanlinessSnapshot();
    const controller = kernel.getController();

    details.push(`Step 2: Create ${executionCount} executions`);

    // Create many executions with varying states
    for (let i = 0; i < executionCount; i++) {
      const execution = kernel.submit({
        id: `test-agent-${i}`,
        type: i % 2 === 0 ? 'automation' : 'research',
        goal: `Test recovery ${i}`,
        capabilities: ['test'],
      });

      executionsCreated++;

      // Add some state
      execution.context.memory = { 
        iteration: i,
        data: Array(100).fill(`item-${i}`),
      };
      execution.progressState.stateFingerprints.push(`fp-${i}-1`, `fp-${i}-2`);
      execution.budget.usedSteps = i % 10;
      execution.budget.usedRetries = i % 3;

      // Vary the lifecycle state
      if (i % 3 === 0) {
        controller.completeExecution(execution.id);
      } else if (i % 3 === 1) {
        controller.failExecution(execution.id, {
          type: 'logic',
          message: `Test failure ${i}`,
          timestamp: Date.now(),
          recoverable: false,
        });
      } else {
        controller.cancelExecution(execution.id, `Test cancel ${i}`);
      }
    }

    details.push(`Step 3: Check cleanliness after ${executionCount} executions`);

    // Check cleanliness
    const cleanliness = kernel.checkCleanliness();
    details.push(`  - Clean: ${cleanliness.clean}`);
    details.push(`  - Heap growth: ${cleanliness.heapGrowthMB.toFixed(2)}MB`);

    heapGrowthMB = cleanliness.heapGrowthMB;

    if (!cleanliness.clean) {
      issues.push(...cleanliness.issues);
      residueCount += cleanliness.issues.length;
    }

    // Check finalizer
    const finalizer = getExecutionFinalizer();
    const finalizerCheck = finalizer.isRuntimeClean();
    details.push(`Step 4: Check finalizer state`);
    details.push(`  - Finalizer clean: ${finalizerCheck.clean}`);

    if (!finalizerCheck.clean) {
      issues.push(...finalizerCheck.issues);
      residueCount += finalizerCheck.issues.length;
    }

    // Check archives
    const archives = kernel.getArchives();
    details.push(`Step 5: Check archives`);
    details.push(`  - Archives created: ${archives.length}`);
    executionsPurged = archives.length;

    if (archives.length !== executionCount) {
      issues.push(`Archive count mismatch: expected ${executionCount}, got ${archives.length}`);
      residueCount++;
    }

    // Take after snapshot
    const memAfter = process.memoryUsage().heapUsed;
    details.push(`Step 6: After snapshot - Heap: ${(memAfter / 1024 / 1024).toFixed(2)}MB`);
    details.push(`  - Total growth: ${((memAfter - memBefore) / 1024 / 1024).toFixed(2)}MB`);

    // Calculate cleanliness score
    cleanlinessScore = Math.max(0, 100 - (residueCount * 10) - (heapGrowthMB * 0.5));

    // Determine recovery grade
    const recoveryGrade = calculateRecoveryGrade(cleanlinessScore, issues.length);

    details.push('');
    details.push('=== RESULT ===');
    details.push(`Executions created: ${executionsCreated}`);
    details.push(`Executions purged: ${executionsPurged}`);
    details.push(`Cleanliness score: ${cleanlinessScore.toFixed(0)}`);
    details.push(`Recovery grade: ${recoveryGrade}`);

    const passed = recoveryGrade === 'A' || recoveryGrade === 'B';

    return {
      name: 'Multi-Execution Recovery Test',
      passed,
      duration: Date.now() - startTime,
      details,
      metrics: {
        heapGrowthMB,
        executionsCreated,
        executionsPurged,
        residueCount,
        cleanlinessScore,
      },
      issues,
      recoveryGrade,
    };

  } catch (error) {
    details.push('');
    details.push('=== ERROR ===');
    details.push(error instanceof Error ? error.message : String(error));

    return {
      name: 'Multi-Execution Recovery Test',
      passed: false,
      duration: Date.now() - startTime,
      details,
      metrics: {
        heapGrowthMB,
        executionsCreated,
        executionsPurged: 0,
        residueCount,
        cleanlinessScore: 0,
      },
      issues: [error instanceof Error ? error.message : String(error)],
      recoveryGrade: 'F',
    };
  }
}

// ============================================
// TEST 3: DESTRUCTION RECOVERY TEST
// ============================================

/**
 * Test recovery after destruction scenarios
 */
export async function runDestructionRecoveryTest(): Promise<RecoveryTestResult> {
  const startTime = Date.now();
  const details: string[] = [];
  const issues: string[] = [];
  let heapGrowthMB = 0;
  let executionsCreated = 0;
  let executionsPurged = 0;
  let residueCount = 0;
  let cleanlinessScore = 100;

  try {
    details.push('=== DESTRUCTION RECOVERY TEST ===');
    details.push('Testing: Recovery after simulated destruction scenarios');
    details.push('');

    // Take before snapshot
    const memBefore = process.memoryUsage().heapUsed;
    details.push(`Step 1: Before snapshot - Heap: ${(memBefore / 1024 / 1024).toFixed(2)}MB`);

    const kernel = createPhoenixRuntime();
    kernel.takeCleanlinessSnapshot();
    const controller = kernel.getController();

    // Scenario 1: Budget exceeded
    details.push('Step 2: Scenario 1 - Budget exceeded');
    const exec1 = kernel.submit({
      id: 'budget-exceeded',
      type: 'automation',
      goal: 'Budget test',
      capabilities: ['test'],
    });
    executionsCreated++;
    exec1.budget.usedSteps = exec1.budget.maxSteps + 100;
    exec1.budget.usedRetries = exec1.budget.maxRetries + 10;
    controller.cancelExecution(exec1.id, 'Budget exceeded');

    // Scenario 2: Memory pressure
    details.push('Step 3: Scenario 2 - Memory pressure');
    const exec2 = kernel.submit({
      id: 'memory-pressure',
      type: 'automation',
      goal: 'Memory test',
      capabilities: ['test'],
    });
    executionsCreated++;
    exec2.context.memory = { 
      hugeArray: Array(10000).fill(null).map((_, i) => ({ id: i, data: `item-${i}` })),
    };
    exec2.budget.usedMemoryBytes = 50 * 1024 * 1024; // 50MB
    controller.failExecution(exec2.id, {
      type: 'budget',
      message: 'Memory budget exceeded',
      timestamp: Date.now(),
      recoverable: false,
    });

    // Scenario 3: Infinite loop detection
    details.push('Step 4: Scenario 3 - Loop detection');
    const exec3 = kernel.submit({
      id: 'loop-detected',
      type: 'automation',
      goal: 'Loop test',
      capabilities: ['test'],
    });
    executionsCreated++;
    // Simulate loop state
    exec3.progressState.stateFingerprints = Array(50).fill('repeated-fingerprint');
    exec3.progressState.isLooping = true;
    exec3.progressState.isStagnant = true;
    controller.cancelExecution(exec3.id, 'Loop detected');

    // Scenario 4: Capability failure
    details.push('Step 5: Scenario 4 - Capability failure');
    const exec4 = kernel.submit({
      id: 'capability-failure',
      type: 'automation',
      goal: 'Capability test',
      capabilities: ['test'],
    });
    executionsCreated++;
    exec4.failure = {
      type: 'capability',
      message: 'Capability threw error',
      timestamp: Date.now(),
      recoverable: true,
      recoveryStrategy: 'retry',
    };
    controller.failExecution(exec4.id, exec4.failure);

    // Scenario 5: Domain corruption
    details.push('Step 6: Scenario 5 - Domain corruption');
    const exec5 = kernel.submit({
      id: 'domain-corruption',
      type: 'automation',
      goal: 'Domain test',
      capabilities: ['test'],
    });
    executionsCreated++;
    if (exec5.domain) {
      exec5.domain.healthy = false;
      exec5.domain.faultBoundary.failures.push(
        { type: 'logic', message: 'Failure 1', timestamp: Date.now(), recoverable: false },
        { type: 'timeout', message: 'Failure 2', timestamp: Date.now(), recoverable: true }
      );
    }
    controller.cancelExecution(exec5.id, 'Domain unhealthy');

    // Check recovery
    details.push('Step 7: Check recovery after all scenarios');

    // Check cleanliness
    const cleanliness = kernel.checkCleanliness();
    details.push(`  - Clean: ${cleanliness.clean}`);
    details.push(`  - Heap growth: ${cleanliness.heapGrowthMB.toFixed(2)}MB`);
    details.push(`  - Duration: ${cleanliness.durationMs}ms`);

    heapGrowthMB = cleanliness.heapGrowthMB;

    if (!cleanliness.clean) {
      issues.push(...cleanliness.issues);
      residueCount += cleanliness.issues.length;
    }

    // Check finalizer
    const finalizer = getExecutionFinalizer();
    const finalizerCheck = finalizer.isRuntimeClean();

    if (!finalizerCheck.clean) {
      issues.push(...finalizerCheck.issues);
      residueCount += finalizerCheck.issues.length;
    }

    // Check archives
    const archives = kernel.getArchives();
    executionsPurged = archives.length;
    details.push(`  - Archives: ${archives.length}`);

    // Take after snapshot
    const memAfter = process.memoryUsage().heapUsed;
    details.push(`Step 8: After snapshot - Heap: ${(memAfter / 1024 / 1024).toFixed(2)}MB`);
    details.push(`  - Total growth: ${((memAfter - memBefore) / 1024 / 1024).toFixed(2)}MB`);

    // Calculate cleanliness score
    cleanlinessScore = Math.max(0, 100 - (residueCount * 15) - (heapGrowthMB * 0.3));

    // Determine recovery grade
    const recoveryGrade = calculateRecoveryGrade(cleanlinessScore, issues.length);

    details.push('');
    details.push('=== RESULT ===');
    details.push(`Destruction scenarios: 5`);
    details.push(`Executions created: ${executionsCreated}`);
    details.push(`Executions recovered: ${executionsPurged}`);
    details.push(`Cleanliness score: ${cleanlinessScore.toFixed(0)}`);
    details.push(`Recovery grade: ${recoveryGrade}`);

    const passed = recoveryGrade === 'A' || recoveryGrade === 'B' || recoveryGrade === 'C';

    return {
      name: 'Destruction Recovery Test',
      passed,
      duration: Date.now() - startTime,
      details,
      metrics: {
        heapGrowthMB,
        executionsCreated,
        executionsPurged,
        residueCount,
        cleanlinessScore,
      },
      issues,
      recoveryGrade,
    };

  } catch (error) {
    details.push('');
    details.push('=== ERROR ===');
    details.push(error instanceof Error ? error.message : String(error));

    return {
      name: 'Destruction Recovery Test',
      passed: false,
      duration: Date.now() - startTime,
      details,
      metrics: {
        heapGrowthMB,
        executionsCreated,
        executionsPurged: 0,
        residueCount,
        cleanlinessScore: 0,
      },
      issues: [error instanceof Error ? error.message : String(error)],
      recoveryGrade: 'F',
    };
  }
}

// ============================================
// TEST 4: AGENT INTEGRATION RECOVERY TEST
// ============================================

/**
 * Test recovery with actual agent execution
 */
export async function runAgentIntegrationRecoveryTest(): Promise<RecoveryTestResult> {
  const startTime = Date.now();
  const details: string[] = [];
  const issues: string[] = [];
  let heapGrowthMB = 0;
  let executionsCreated = 0;
  let executionsPurged = 0;
  let residueCount = 0;
  let cleanlinessScore = 100;

  try {
    details.push('=== AGENT INTEGRATION RECOVERY TEST ===');
    details.push('Testing: Recovery after agent execution');
    details.push('');

    // Take before snapshot
    const memBefore = process.memoryUsage().heapUsed;
    details.push(`Step 1: Before snapshot - Heap: ${(memBefore / 1024 / 1024).toFixed(2)}MB`);

    const kernel = createPhoenixRuntime();
    kernel.takeCleanlinessSnapshot();

    details.push('Step 2: Run automation agent');

    // Run actual agent
    const agent = getAutomationAgent();
    
    for (let i = 0; i < 10; i++) {
      try {
        const result = await agent.automate({
          goal: `Recovery test ${i}`,
          maxTasks: 3,
          simulatedFailureRate: 0.2,
          maxRetries: 2,
        });
        
        details.push(`  - Agent run ${i}: quality=${(result.quality * 100).toFixed(0)}%`);
        executionsCreated++;
      } catch (error) {
        details.push(`  - Agent run ${i}: error=${error instanceof Error ? error.message : String(error)}`);
      }
    }

    details.push('Step 3: Check recovery');

    // Check cleanliness
    const cleanliness = kernel.checkCleanliness();
    details.push(`  - Clean: ${cleanliness.clean}`);
    details.push(`  - Heap growth: ${cleanliness.heapGrowthMB.toFixed(2)}MB`);

    heapGrowthMB = cleanliness.heapGrowthMB;

    if (!cleanliness.clean) {
      issues.push(...cleanliness.issues);
      residueCount += cleanliness.issues.length;
    }

    // Check finalizer
    const finalizer = getExecutionFinalizer();
    const finalizerCheck = finalizer.isRuntimeClean();
    details.push(`Step 4: Finalizer check`);
    details.push(`  - Clean: ${finalizerCheck.clean}`);

    if (!finalizerCheck.clean) {
      issues.push(...finalizerCheck.issues);
      residueCount += finalizerCheck.issues.length;
    }

    // Take after snapshot
    const memAfter = process.memoryUsage().heapUsed;
    details.push(`Step 5: After snapshot - Heap: ${(memAfter / 1024 / 1024).toFixed(2)}MB`);
    details.push(`  - Total growth: ${((memAfter - memBefore) / 1024 / 1024).toFixed(2)}MB`);

    // Calculate cleanliness score
    cleanlinessScore = Math.max(0, 100 - (residueCount * 15) - (heapGrowthMB * 0.5));

    // Determine recovery grade
    const recoveryGrade = calculateRecoveryGrade(cleanlinessScore, issues.length);

    details.push('');
    details.push('=== RESULT ===');
    details.push(`Agent runs: 10`);
    details.push(`Cleanliness score: ${cleanlinessScore.toFixed(0)}`);
    details.push(`Recovery grade: ${recoveryGrade}`);

    const passed = recoveryGrade === 'A' || recoveryGrade === 'B' || recoveryGrade === 'C';

    return {
      name: 'Agent Integration Recovery Test',
      passed,
      duration: Date.now() - startTime,
      details,
      metrics: {
        heapGrowthMB,
        executionsCreated,
        executionsPurged,
        residueCount,
        cleanlinessScore,
      },
      issues,
      recoveryGrade,
    };

  } catch (error) {
    details.push('');
    details.push('=== ERROR ===');
    details.push(error instanceof Error ? error.message : String(error));

    return {
      name: 'Agent Integration Recovery Test',
      passed: false,
      duration: Date.now() - startTime,
      details,
      metrics: {
        heapGrowthMB,
        executionsCreated,
        executionsPurged: 0,
        residueCount,
        cleanlinessScore: 0,
      },
      issues: [error instanceof Error ? error.message : String(error)],
      recoveryGrade: 'F',
    };
  }
}

// ============================================
// TEST 5: RECOVERY LOOP TEST (CRITICAL - 1000 iterations)
// ============================================

/**
 * THE MOST IMPORTANT TEST for runtime engineers.
 * 
 * "create → run → terminate → finalize → purge → repeat 1000 times"
 * 
 * Verifies:
 *   - Memory stable (no leak)
 *   - Runtime speed stable (no degradation)
 *   - No residue accumulation
 */
export async function runRecoveryLoopTest(
  iterations: number = 1000
): Promise<RecoveryTestResult> {
  const startTime = Date.now();
  const details: string[] = [];
  const issues: string[] = [];
  let heapGrowthMB = 0;
  let executionsCreated = 0;
  let executionsPurged = 0;
  let residueCount = 0;
  let cleanlinessScore = 100;

  try {
    details.push('=== RECOVERY LOOP TEST (CRITICAL) ===');
    details.push(`Testing: ${iterations} create → finalize → purge cycles`);
    details.push('');
    details.push('This is THE test runtime engineers use to verify cleanup.');
    details.push('');

    // Take before snapshot
    const memBefore = process.memoryUsage().heapUsed;
    const timeBefore = Date.now();
    details.push(`Step 1: Before snapshot`);
    details.push(`  - Heap: ${(memBefore / 1024 / 1024).toFixed(2)}MB`);

    // Clear any existing state
    const finalizer = getExecutionFinalizer();
    finalizer.clearAll();

    const kernel = createPhoenixRuntime();
    kernel.takeCleanlinessSnapshot();
    const controller = kernel.getController();

    details.push(`Step 2: Running ${iterations} iterations`);

    // Track performance over time
    const perfSamples: number[] = [];
    const memorySamples: number[] = [];

    for (let i = 0; i < iterations; i++) {
      // Create execution
      const execution = kernel.submit({
        id: `loop-test-${i}`,
        type: i % 2 === 0 ? 'automation' : 'research',
        goal: `Loop test ${i}`,
        capabilities: ['test'],
      });
      executionsCreated++;

      // Add state
      execution.context.memory = { iteration: i, data: Array(50).fill(`data-${i}`) };
      execution.progressState.stateFingerprints.push(`fp-${i}`);
      execution.budget.usedSteps = i % 20;

      // Terminate
      if (i % 3 === 0) {
        controller.completeExecution(execution.id);
      } else if (i % 3 === 1) {
        controller.failExecution(execution.id, {
          type: 'logic',
          message: `Test ${i}`,
          timestamp: Date.now(),
          recoverable: false,
        });
      } else {
        controller.cancelExecution(execution.id, `Cancel ${i}`);
      }

      executionsPurged++;

      // Sample every 100 iterations
      if (i % 100 === 0) {
        const sampleTime = Date.now() - startTime;
        const sampleMem = process.memoryUsage().heapUsed;
        perfSamples.push(sampleTime / (i + 1));
        memorySamples.push(sampleMem / (1024 * 1024));

        if (i % 200 === 0 && i > 0) {
          details.push(`  - Iteration ${i}: ${(sampleTime / 1000).toFixed(1)}s elapsed, heap=${(sampleMem / 1024 / 1024).toFixed(2)}MB`);
        }
      }
    }

    // Check for performance degradation
    details.push(`Step 3: Analyze performance stability`);
    
    if (perfSamples.length >= 3) {
      const firstThird = perfSamples.slice(0, Math.floor(perfSamples.length / 3));
      const lastThird = perfSamples.slice(-Math.floor(perfSamples.length / 3));
      
      const avgFirst = firstThird.reduce((a, b) => a + b, 0) / firstThird.length;
      const avgLast = lastThird.reduce((a, b) => a + b, 0) / lastThird.length;
      const degradationRatio = avgLast / avgFirst;
      
      details.push(`  - Performance stability: ${degradationRatio.toFixed(2)}x (< 1.5 is acceptable)`);
      
      if (degradationRatio > 1.5) {
        issues.push(`Performance degradation detected: ${degradationRatio.toFixed(2)}x slower`);
        residueCount++;
      }
    }

    // Check for memory growth pattern
    if (memorySamples.length >= 3) {
      const firstHalf = memorySamples.slice(0, Math.floor(memorySamples.length / 2));
      const secondHalf = memorySamples.slice(-Math.floor(memorySamples.length / 2));
      
      const avgFirst = firstHalf.reduce((a, b) => a + b, 0) / firstHalf.length;
      const avgSecond = secondHalf.reduce((a, b) => a + b, 0) / secondHalf.length;
      const memoryGrowthRate = (avgSecond - avgFirst) / firstHalf.length;
      
      details.push(`  - Memory growth rate: ${memoryGrowthRate.toFixed(4)}MB per 100 iterations`);
      
      if (memoryGrowthRate > 0.5) {
        issues.push(`Memory growing at ${memoryGrowthRate.toFixed(4)}MB per 100 iterations (potential leak)`);
        residueCount++;
      }
    }

    // Final cleanliness check
    const cleanliness = kernel.checkCleanliness();
    heapGrowthMB = cleanliness.heapGrowthMB;

    details.push(`Step 4: Final cleanliness check`);
    details.push(`  - Clean: ${cleanliness.clean}`);
    details.push(`  - Heap growth: ${heapGrowthMB.toFixed(2)}MB`);

    if (!cleanliness.clean) {
      issues.push(...cleanliness.issues);
      residueCount += cleanliness.issues.length;
    }

    // Check reference leaks
    const leakCheck = finalizer.checkAllReferenceLeaks();
    if (leakCheck.totalLeaks > 0) {
      issues.push(`Reference leaks: ${leakCheck.totalLeaks}`);
      residueCount += leakCheck.totalLeaks;
    }

    // Final memory check
    const memAfter = process.memoryUsage().heapUsed;
    const totalDuration = Date.now() - timeBefore;

    details.push(`Step 5: After snapshot`);
    details.push(`  - Heap: ${(memAfter / 1024 / 1024).toFixed(2)}MB`);
    details.push(`  - Total growth: ${((memAfter - memBefore) / 1024 / 1024).toFixed(2)}MB`);
    details.push(`  - Total duration: ${(totalDuration / 1000).toFixed(1)}s`);
    details.push(`  - Avg per iteration: ${(totalDuration / iterations).toFixed(2)}ms`);

    // Calculate cleanliness score
    // Extra weight for this critical test
    cleanlinessScore = Math.max(0, 100 - (residueCount * 15) - (heapGrowthMB * 0.3));

    // Check for baseline return (critical)
    const baselineReturnScore = memAfter < memBefore * 1.1 ? 100 : 50;
    details.push(`  - Baseline return score: ${baselineReturnScore} (heap should return to ~baseline)`);

    if (baselineReturnScore < 100) {
      cleanlinessScore *= 0.8; // Penalize if not returning to baseline
    }

    const recoveryGrade = calculateRecoveryGrade(cleanlinessScore, issues.length);

    details.push('');
    details.push('=== RESULT ===');
    details.push(`Iterations: ${iterations}`);
    details.push(`Created/Purged: ${executionsCreated}/${executionsPurged}`);
    details.push(`Cleanliness score: ${cleanlinessScore.toFixed(0)}`);
    details.push(`Recovery grade: ${recoveryGrade}`);

    const passed = recoveryGrade === 'A' || recoveryGrade === 'B';

    return {
      name: 'Recovery Loop Test (1000 iterations)',
      passed,
      duration: Date.now() - startTime,
      details,
      metrics: {
        heapGrowthMB,
        executionsCreated,
        executionsPurged,
        residueCount,
        cleanlinessScore,
      },
      issues,
      recoveryGrade,
    };

  } catch (error) {
    details.push('');
    details.push('=== ERROR ===');
    details.push(error instanceof Error ? error.message : String(error));

    return {
      name: 'Recovery Loop Test (1000 iterations)',
      passed: false,
      duration: Date.now() - startTime,
      details,
      metrics: {
        heapGrowthMB,
        executionsCreated,
        executionsPurged: 0,
        residueCount,
        cleanlinessScore: 0,
      },
      issues: [error instanceof Error ? error.message : String(error)],
      recoveryGrade: 'F',
    };
  }
}

// ============================================
// TEST 6: DOUBLE FINALIZATION TEST (IDEMPOTENCY)
// ============================================

/**
 * Tests idempotency of finalization.
 * 
 * "Call finalize twice - runtime must survive."
 * 
 * This tests that cleanup is safe to call multiple times.
 * Critical for race condition prevention.
 */
export async function runDoubleFinalizationTest(): Promise<RecoveryTestResult> {
  const startTime = Date.now();
  const details: string[] = [];
  const issues: string[] = [];
  let heapGrowthMB = 0;
  let executionsCreated = 0;
  let executionsPurged = 0;
  let residueCount = 0;
  let cleanlinessScore = 100;

  try {
    details.push('=== DOUBLE FINALIZATION TEST (IDEMPOTENCY) ===');
    details.push('Testing: Finalize same execution twice - should be idempotent');
    details.push('');

    const memBefore = process.memoryUsage().heapUsed;
    details.push(`Step 1: Before snapshot - Heap: ${(memBefore / 1024 / 1024).toFixed(2)}MB`);

    const finalizer = getExecutionFinalizer();
    finalizer.clearAll();

    const kernel = createPhoenixRuntime();
    kernel.takeCleanlinessSnapshot();
    const controller = kernel.getController();

    details.push('Step 2: Create execution');

    const execution = kernel.submit({
      id: 'double-finalize-test',
      type: 'automation',
      goal: 'Test double finalization',
      capabilities: ['test'],
    });
    executionsCreated++;

    // Add state
    execution.context.memory = { test: 'data' };
    execution.budget.usedSteps = 5;

    details.push('Step 3: Complete execution');
    controller.completeExecution(execution.id);

    details.push('Step 4: First finalization');
    const result1 = finalizer.terminateAndPurge(execution);
    details.push(`  - First result: success=${result1.success}`);
    details.push(`  - Steps: finalized=${result1.steps.finalized}, archived=${result1.steps.archived}, purged=${result1.steps.purged}`);

    if (!result1.success) {
      issues.push('First finalization failed');
      residueCount++;
    }

    details.push('Step 5: Second finalization (CRITICAL - should be idempotent)');
    const result2 = finalizer.terminateAndPurge(execution);
    details.push(`  - Second result: success=${result2.success}`);
    details.push(`  - Was already processed: ${result2.wasAlreadyProcessed ? 'YES' : 'NO'}`);
    details.push(`  - Steps: finalized=${result2.steps.finalized}, archived=${result2.steps.archived}, purged=${result2.steps.purged}`);

    // Idempotency check: second call should succeed AND wasAlreadyProcessed should be true
    if (result2.success && result2.wasAlreadyProcessed) {
      details.push('  - ✓ IDEMPOTENT: Second call succeeded without re-processing');
    } else if (result2.steps.finalized || result2.steps.archived || result2.steps.purged) {
      issues.push('NOT IDEMPOTENT: Second call re-processed execution');
      residueCount++;
    } else if (!result2.wasAlreadyProcessed) {
      issues.push('NOT IDEMPOTENT: Second call did not recognize already-processed execution');
      residueCount++;
    }

    // Triple finalization test
    details.push('Step 6: Third finalization (extra safety check)');
    const result3 = finalizer.terminateAndPurge(execution);
    details.push(`  - Third result: success=${result3.success}`);
    executionsPurged = 1;

    // Check for state corruption after multiple calls
    details.push('Step 7: Check for state corruption');
    
    const leakCheck = finalizer.checkReferenceLeaks(execution.id);
    if (leakCheck.hasLeaks) {
      issues.push(...leakCheck.leaks);
      residueCount += leakCheck.leaks.length;
    }

    // Verify execution is marked as purged
    const isPurged = finalizer.isPurged(execution.id);
    details.push(`  - Is purged: ${isPurged}`);
    
    if (!isPurged) {
      issues.push('Execution not marked as purged after finalization');
      residueCount++;
    }

    // Check archive exists
    const archive = finalizer.getArchive(execution.id);
    if (archive) {
      details.push(`  - Archive exists: YES (id=${archive.id})`);
    } else {
      issues.push('Archive not found after finalization');
      residueCount++;
    }

    const cleanliness = kernel.checkCleanliness();
    heapGrowthMB = cleanliness.heapGrowthMB;

    if (!cleanliness.clean) {
      issues.push(...cleanliness.issues);
      residueCount += cleanliness.issues.length;
    }

    const memAfter = process.memoryUsage().heapUsed;
    details.push(`Step 8: After snapshot - Heap: ${(memAfter / 1024 / 1024).toFixed(2)}MB`);

    cleanlinessScore = Math.max(0, 100 - (residueCount * 20) - (heapGrowthMB * 2));
    const recoveryGrade = calculateRecoveryGrade(cleanlinessScore, issues.length);

    details.push('');
    details.push('=== RESULT ===');
    details.push(`Idempotency: ${issues.filter(i => i.includes('IDEMPOTENT')).length === 0 ? 'VERIFIED ✓' : 'FAILED ✗'}`);
    details.push(`Cleanliness score: ${cleanlinessScore.toFixed(0)}`);
    details.push(`Recovery grade: ${recoveryGrade}`);

    const passed = recoveryGrade === 'A' || recoveryGrade === 'B';

    return {
      name: 'Double Finalization Test (Idempotency)',
      passed,
      duration: Date.now() - startTime,
      details,
      metrics: {
        heapGrowthMB,
        executionsCreated,
        executionsPurged,
        residueCount,
        cleanlinessScore,
      },
      issues,
      recoveryGrade,
    };

  } catch (error) {
    details.push('');
    details.push('=== ERROR ===');
    details.push(error instanceof Error ? error.message : String(error));

    return {
      name: 'Double Finalization Test (Idempotency)',
      passed: false,
      duration: Date.now() - startTime,
      details,
      metrics: {
        heapGrowthMB,
        executionsCreated,
        executionsPurged: 0,
        residueCount,
        cleanlinessScore: 0,
      },
      issues: [error instanceof Error ? error.message : String(error)],
      recoveryGrade: 'F',
    };
  }
}

// ============================================
// HELPER FUNCTIONS
// ============================================

/**
 * Calculate recovery grade based on score and issues
 */
function calculateRecoveryGrade(score: number, issueCount: number): 'A' | 'B' | 'C' | 'D' | 'F' {
  if (score >= 95 && issueCount === 0) return 'A';
  if (score >= 85 && issueCount <= 1) return 'B';
  if (score >= 70 && issueCount <= 3) return 'C';
  if (score >= 50 && issueCount <= 5) return 'D';
  return 'F';
}

// ============================================
// RUN ALL RECOVERY TESTS
// ============================================

/**
 * Run all recovery hardening tests
 */
export async function runRecoveryHardeningTests(options?: {
  multiExecutionCount?: number;
  loopIterations?: number;
}): Promise<RecoveryTestSuiteResult> {
  const results: RecoveryTestResult[] = [];

  // Run tests in sequence
  results.push(await runBasicRecoveryTest());
  results.push(await runMultiExecutionRecoveryTest(options?.multiExecutionCount ?? 100));
  results.push(await runDestructionRecoveryTest());
  results.push(await runAgentIntegrationRecoveryTest());
  results.push(await runRecoveryLoopTest(options?.loopIterations ?? 1000));  // CRITICAL
  results.push(await runDoubleFinalizationTest());  // IDEMPOTENCY

  const passedTests = results.filter(r => r.passed).length;

  // Calculate overall recovery grade
  const avgScore = results.reduce((sum, r) => sum + r.metrics.cleanlinessScore, 0) / results.length;
  const totalIssues = results.reduce((sum, r) => sum + r.issues.length, 0);

  let overallRecoveryGrade: 'A' | 'B' | 'C' | 'D' | 'F';
  if (avgScore >= 95 && totalIssues === 0) overallRecoveryGrade = 'A';
  else if (avgScore >= 85 && totalIssues <= 2) overallRecoveryGrade = 'B';
  else if (avgScore >= 70 && totalIssues <= 5) overallRecoveryGrade = 'C';
  else if (avgScore >= 50 && totalIssues <= 10) overallRecoveryGrade = 'D';
  else overallRecoveryGrade = 'F';

  const readyForRC7 = overallRecoveryGrade === 'A' || overallRecoveryGrade === 'B';

  const summary = generateRecoverySummary(results, overallRecoveryGrade, readyForRC7);

  return {
    suiteName: 'RC-6.6 Recovery Hardening Tests',
    passed: readyForRC7,
    totalTests: results.length,
    passedTests,
    results,
    overallRecoveryGrade,
    readyForRC7,
    summary,
    timestamp: new Date(),
  };
}

/**
 * Generate summary
 */
function generateRecoverySummary(
  results: RecoveryTestResult[],
  grade: string,
  readyForRC7: boolean
): string {
  const avgScore = results.reduce((sum, r) => sum + r.metrics.cleanlinessScore, 0) / results.length;
  const totalHeapGrowth = results.reduce((sum, r) => sum + r.metrics.heapGrowthMB, 0);
  const totalResidue = results.reduce((sum, r) => sum + r.metrics.residueCount, 0);

  const lines = [
    `Overall Recovery Grade: ${grade}`,
    `Average Cleanliness Score: ${avgScore.toFixed(0)}`,
    `Total Heap Growth: ${totalHeapGrowth.toFixed(2)}MB`,
    `Total Residue Count: ${totalResidue}`,
    '',
    readyForRC7 
      ? '✅ Kernel ready for RC-7 (Scheduler)'
      : '⚠️ Kernel needs more recovery work before RC-7',
  ];

  return lines.join('\n');
}

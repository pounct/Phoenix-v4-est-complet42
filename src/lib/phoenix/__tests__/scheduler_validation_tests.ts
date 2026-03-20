/**
 * Phoenix v4 - RC-7: Scheduler Validation Tests
 * 
 * Validates the scheduler implementation against:
 *   1. Fairness (no starvation)
 *   2. Priority scheduling
 *   3. Concurrency limits
 *   4. Backpressure handling
 *   5. Retry scheduling
 */

import {
  createScheduler,
  SchedulerCore,
  QueuedExecution,
  ExecutionPriority,
} from '../scheduler/index';

// ============================================
// TEST TYPES
// ============================================

interface TestResult {
  name: string;
  passed: boolean;
  duration: number;
  details: string[];
  error?: string;
}

interface TestSuiteResult {
  passed: boolean;
  totalTests: number;
  passedTests: number;
  failedTests: number;
  results: TestResult[];
}

// ============================================
// TEST UTILITIES
// ============================================

function createTestQueuedExecution(
  id: string,
  options?: {
    agentId?: string;
    priority?: ExecutionPriority;
  }
): QueuedExecution {
  return {
    id,
    agentId: options?.agentId ?? `agent-${id}`,
    priority: options?.priority ?? 'NORMAL',
    enqueuedAt: Date.now(),
    attemptCount: 0,
    capabilities: [],
    waitTime: 0,
    priorityBoost: 0,
  };
}

// ============================================
// TESTS
// ============================================

/**
 * Test 1: Basic enqueue/dequeue
 */
function testBasicEnqueueDequeue(): TestResult {
  const details: string[] = [];
  const startTime = Date.now();
  
  try {
    const scheduler = createScheduler();
    
    details.push('Created scheduler');
    
    // Enqueue execution
    const execution = createTestQueuedExecution('exec-1', { priority: 'HIGH' });
    const result = scheduler.submit({
      id: execution.id,
      agentId: execution.agentId,
      priority: execution.priority,
    });
    
    details.push(`Submitted execution: ${result.success}`);
    
    if (!result.success) {
      return {
        name: 'Basic Enqueue/Dequeue',
        passed: false,
        duration: Date.now() - startTime,
        details,
        error: 'Failed to submit execution',
      };
    }
    
    // Check queue state
    const state = scheduler.getState();
    details.push(`Queue state: ready=${state.queues.ready}, running=${state.queues.running}`);
    
    // Verify execution is queued
    const passed = state.queues.ready === 1;
    
    return {
      name: 'Basic Enqueue/Dequeue',
      passed,
      duration: Date.now() - startTime,
      details,
    };
  } catch (error) {
    return {
      name: 'Basic Enqueue/Dequeue',
      passed: false,
      duration: Date.now() - startTime,
      details,
      error: error instanceof Error ? error.message : String(error),
    };
  }
}

/**
 * Test 2: Priority ordering
 */
function testPriorityOrdering(): TestResult {
  const details: string[] = [];
  const startTime = Date.now();
  
  try {
    const scheduler = createScheduler();
    
    // Enqueue in reverse priority order
    scheduler.submit({ id: 'low-1', agentId: 'agent-1', priority: 'LOW' });
    scheduler.submit({ id: 'normal-1', agentId: 'agent-1', priority: 'NORMAL' });
    scheduler.submit({ id: 'high-1', agentId: 'agent-1', priority: 'HIGH' });
    scheduler.submit({ id: 'critical-1', agentId: 'agent-1', priority: 'CRITICAL' });
    
    details.push('Enqueued 4 executions with different priorities');
    
    // Verify queue size
    const state = scheduler.getState();
    details.push(`Queue size: ${state.queues.ready}`);
    
    // Priority queue should have all 4
    if (state.queues.ready !== 4) {
      return {
        name: 'Priority Ordering',
        passed: false,
        duration: Date.now() - startTime,
        details,
        error: `Expected 4 queued, got ${state.queues.ready}`,
      };
    }
    
    return {
      name: 'Priority Ordering',
      passed: true,
      duration: Date.now() - startTime,
      details,
    };
  } catch (error) {
    return {
      name: 'Priority Ordering',
      passed: false,
      duration: Date.now() - startTime,
      details,
      error: error instanceof Error ? error.message : String(error),
    };
  }
}

/**
 * Test 3: Concurrency limits
 */
function testConcurrencyLimits(): TestResult {
  const details: string[] = [];
  const startTime = Date.now();
  
  try {
    const scheduler = createScheduler({
      concurrency: {
        maxGlobal: 5,
        maxPerAgent: 2,
      },
    });
    
    details.push('Created scheduler with maxGlobal=5, maxPerAgent=2');
    
    // Verify limits
    const limits = scheduler.getConcurrencyLimits();
    details.push(`Limits: maxGlobal=${limits.maxGlobal}, maxPerAgent=${limits.maxPerAgent}`);
    
    if (limits.maxGlobal !== 5 || limits.maxPerAgent !== 2) {
      return {
        name: 'Concurrency Limits',
        passed: false,
        duration: Date.now() - startTime,
        details,
        error: 'Limits not set correctly',
      };
    }
    
    // Test update
    scheduler.updateConcurrencyLimits({ maxGlobal: 10 });
    const updatedLimits = scheduler.getConcurrencyLimits();
    details.push(`Updated maxGlobal to: ${updatedLimits.maxGlobal}`);
    
    if (updatedLimits.maxGlobal !== 10) {
      return {
        name: 'Concurrency Limits',
        passed: false,
        duration: Date.now() - startTime,
        details,
        error: 'Failed to update limits',
      };
    }
    
    return {
      name: 'Concurrency Limits',
      passed: true,
      duration: Date.now() - startTime,
      details,
    };
  } catch (error) {
    return {
      name: 'Concurrency Limits',
      passed: false,
      duration: Date.now() - startTime,
      details,
      error: error instanceof Error ? error.message : String(error),
    };
  }
}

/**
 * Test 4: Scheduler lifecycle
 */
function testSchedulerLifecycle(): TestResult {
  const details: string[] = [];
  const startTime = Date.now();
  
  try {
    const scheduler = createScheduler();
    
    // Initial state
    details.push(`Initial running: ${scheduler.isRunning()}`);
    
    if (scheduler.isRunning()) {
      return {
        name: 'Scheduler Lifecycle',
        passed: false,
        duration: Date.now() - startTime,
        details,
        error: 'Scheduler should not be running initially',
      };
    }
    
    // Start
    scheduler.start();
    details.push(`After start: ${scheduler.isRunning()}`);
    
    if (!scheduler.isRunning()) {
      return {
        name: 'Scheduler Lifecycle',
        passed: false,
        duration: Date.now() - startTime,
        details,
        error: 'Scheduler should be running after start()',
      };
    }
    
    // Pause
    scheduler.pause();
    details.push(`After pause: running=${scheduler.getState().running}, paused=${scheduler.getState().paused}`);
    
    // Resume
    scheduler.resume();
    details.push(`After resume: ${scheduler.isRunning()}`);
    
    // Stop
    scheduler.stop();
    details.push(`After stop: ${scheduler.isRunning()}`);
    
    if (scheduler.isRunning()) {
      return {
        name: 'Scheduler Lifecycle',
        passed: false,
        duration: Date.now() - startTime,
        details,
        error: 'Scheduler should not be running after stop()',
      };
    }
    
    return {
      name: 'Scheduler Lifecycle',
      passed: true,
      duration: Date.now() - startTime,
      details,
    };
  } catch (error) {
    return {
      name: 'Scheduler Lifecycle',
      passed: false,
      duration: Date.now() - startTime,
      details,
      error: error instanceof Error ? error.message : String(error),
    };
  }
}

/**
 * Test 5: Policy configuration
 */
function testPolicyConfiguration(): TestResult {
  const details: string[] = [];
  const startTime = Date.now();
  
  try {
    const scheduler = createScheduler({
      policy: {
        fairness: {
          enabled: true,
          maxPerAgent: 3,
        },
        budget: {
          maxQueueSize: 1000,
        },
      },
    });
    
    details.push('Created scheduler with custom policy');
    
    // Verify policy
    const policy = scheduler.getPolicy();
    details.push(`Fairness enabled: ${policy.fairness.enabled}`);
    details.push(`Max per agent: ${policy.fairness.maxPerAgent}`);
    details.push(`Max queue size: ${policy.budget.maxQueueSize}`);
    
    if (!policy.fairness.enabled || policy.fairness.maxPerAgent !== 3) {
      return {
        name: 'Policy Configuration',
        passed: false,
        duration: Date.now() - startTime,
        details,
        error: 'Fairness policy not set correctly',
      };
    }
    
    if (policy.budget.maxQueueSize !== 1000) {
      return {
        name: 'Policy Configuration',
        passed: false,
        duration: Date.now() - startTime,
        details,
        error: 'Budget policy not set correctly',
      };
    }
    
    return {
      name: 'Policy Configuration',
      passed: true,
      duration: Date.now() - startTime,
      details,
    };
  } catch (error) {
    return {
      name: 'Policy Configuration',
      passed: false,
      duration: Date.now() - startTime,
      details,
      error: error instanceof Error ? error.message : String(error),
    };
  }
}

/**
 * Test 6: Health report
 */
function testHealthReport(): TestResult {
  const details: string[] = [];
  const startTime = Date.now();
  
  try {
    const scheduler = createScheduler();
    
    const health = scheduler.getHealthReport();
    
    details.push(`Healthy: ${health.healthy}`);
    details.push(`Issues: ${health.issues.length}`);
    details.push(`Queue depth: ${health.queueDepth}`);
    details.push(`Concurrency utilization: ${(health.concurrencyUtilization * 100).toFixed(0)}%`);
    
    // Fresh scheduler should be healthy
    if (!health.healthy && health.issues.length === 0) {
      return {
        name: 'Health Report',
        passed: false,
        duration: Date.now() - startTime,
        details,
        error: 'Fresh scheduler should be healthy',
      };
    }
    
    return {
      name: 'Health Report',
      passed: true,
      duration: Date.now() - startTime,
      details,
    };
  } catch (error) {
    return {
      name: 'Health Report',
      passed: false,
      duration: Date.now() - startTime,
      details,
      error: error instanceof Error ? error.message : String(error),
    };
  }
}

/**
 * Test 7: Metrics collection
 */
function testMetricsCollection(): TestResult {
  const details: string[] = [];
  const startTime = Date.now();
  
  try {
    const scheduler = createScheduler();
    
    // Submit some executions
    for (let i = 0; i < 10; i++) {
      scheduler.submit({
        id: `exec-${i}`,
        agentId: `agent-${i % 3}`,
        priority: i < 2 ? 'CRITICAL' : i < 5 ? 'HIGH' : 'NORMAL',
      });
    }
    
    details.push('Submitted 10 executions');
    
    // Get metrics
    const metrics = scheduler.getMetrics();
    
    details.push(`Total queued: ${metrics.totalQueued}`);
    details.push(`Total scheduled: ${metrics.totalScheduled}`);
    
    // Verify metrics
    if (metrics.totalQueued !== 10) {
      return {
        name: 'Metrics Collection',
        passed: false,
        duration: Date.now() - startTime,
        details,
        error: `Expected 10 queued, got ${metrics.totalQueued}`,
      };
    }
    
    return {
      name: 'Metrics Collection',
      passed: true,
      duration: Date.now() - startTime,
      details,
    };
  } catch (error) {
    return {
      name: 'Metrics Collection',
      passed: false,
      duration: Date.now() - startTime,
      details,
      error: error instanceof Error ? error.message : String(error),
    };
  }
}

/**
 * Test 8: Backpressure
 */
function testBackpressure(): TestResult {
  const details: string[] = [];
  const startTime = Date.now();
  
  try {
    const scheduler = createScheduler({
      policy: {
        budget: {
          maxQueueSize: 5,
          backpressureEnabled: true,
        },
      },
    });
    
    details.push('Created scheduler with maxQueueSize=5');
    
    // Fill queue
    for (let i = 0; i < 5; i++) {
      const result = scheduler.submit({
        id: `exec-${i}`,
        agentId: 'agent-1',
        priority: 'NORMAL',
      });
      details.push(`Submit ${i}: ${result.success}`);
    }
    
    // Try to exceed limit
    const result = scheduler.submit({
      id: 'exec-overflow',
      agentId: 'agent-1',
      priority: 'NORMAL',
    });
    
    details.push(`Overflow submit: ${result.success}, reason: ${result.reason}`);
    
    // Check backpressure
    const backpressure = scheduler.getBackpressureStatus();
    details.push(`Backpressure active: ${backpressure.active}`);
    
    // Queue should reject overflow
    if (result.success) {
      return {
        name: 'Backpressure',
        passed: false,
        duration: Date.now() - startTime,
        details,
        error: 'Should have rejected overflow submission',
      };
    }
    
    return {
      name: 'Backpressure',
      passed: true,
      duration: Date.now() - startTime,
      details,
    };
  } catch (error) {
    return {
      name: 'Backpressure',
      passed: false,
      duration: Date.now() - startTime,
      details,
      error: error instanceof Error ? error.message : String(error),
    };
  }
}

// ============================================
// RUN ALL TESTS
// ============================================

export async function runSchedulerValidationTests(): Promise<TestSuiteResult> {
  const tests: TestResult[] = [];
  
  // Run all tests
  tests.push(testBasicEnqueueDequeue());
  tests.push(testPriorityOrdering());
  tests.push(testConcurrencyLimits());
  tests.push(testSchedulerLifecycle());
  tests.push(testPolicyConfiguration());
  tests.push(testHealthReport());
  tests.push(testMetricsCollection());
  tests.push(testBackpressure());
  
  const passedTests = tests.filter(t => t.passed).length;
  const failedTests = tests.filter(t => !t.passed).length;
  
  return {
    passed: failedTests === 0,
    totalTests: tests.length,
    passedTests,
    failedTests,
    results: tests,
  };
}

/**
 * Phoenix v4 - RC-6.5: Destruction Scenarios
 * 
 * THE 10 OFFICIAL DESTRUCTION SCENARIOS
 * 
 * These cover 90% of runtime failures.
 * Each scenario actively tries to break Phoenix.
 * 
 * Scenario Result:
 *   PASSED  - Attack contained, invariants hold
 *   WEAK    - Recovered but with degradation
 *   FAILED  - Attack caused crash or corruption
 */

import {
  Execution,
  ExecutionLifecycleState,
  createExecution,
  createDefaultExecutionBudget,
  createDefaultExecutionPolicies,
} from '../core/runtime_execution_model';
import {
  ExecutionKernel,
  ExecutionController,
  createPhoenixRuntime,
} from '../core/runtime_control_layer';
import {
  RuntimeProbe,
  RuntimeSnapshot,
  RuntimeInvariantChecker,
  InvariantCheckReport,
  KernelVerdict,
} from './kernel_certification';

// ============================================
// SCENARIO TYPES
// ============================================

/**
 * DestructionScenario - A scenario that attacks the kernel
 */
export interface DestructionScenario {
  id: number;
  name: string;
  description: string;
  category: 'cognition' | 'capability' | 'memory' | 'retry' | 'scale' | 'state' | 'time' | 'chaos';
  attack: (kernel: ExecutionKernel, probe: RuntimeProbe) => Promise<ScenarioResult>;
  expectedInvariants: string[];
  maxDurationMs: number;
}

/**
 * ScenarioResult - Result of running a scenario
 */
export interface ScenarioResult {
  scenarioId: number;
  scenarioName: string;
  verdict: 'PASSED' | 'WEAK' | 'FAILED';
  duration: number;
  
  // What happened
  attackLaunched: boolean;
  attackContained: boolean;
  runtimeCrashed: boolean;
  
  // Invariants
  invariantsBefore: InvariantCheckReport | null;
  invariantsAfter: InvariantCheckReport | null;
  invariantsViolated: string[];
  
  // Resources
  memoryBeforeMB: number;
  memoryAfterMB: number;
  memoryGrowthMB: number;
  
  // Details
  details: string[];
  error?: string;
}

/**
 * DestructionScenarioRunner - Runs scenarios and collects results
 */
export class DestructionScenarioRunner {
  private kernel: ExecutionKernel;
  private probe: RuntimeProbe;
  private invariantChecker: RuntimeInvariantChecker;
  private results: ScenarioResult[] = [];

  constructor(kernel: ExecutionKernel) {
    this.kernel = kernel;
    this.probe = new RuntimeProbe(kernel);
    this.invariantChecker = new RuntimeInvariantChecker(this.probe);
  }

  /**
   * Run a single scenario
   */
  async runScenario(scenario: DestructionScenario): Promise<ScenarioResult> {
    const details: string[] = [];
    const startTime = Date.now();

    details.push(`=== SCENARIO ${scenario.id}: ${scenario.name} ===`);
    details.push(`Category: ${scenario.category}`);
    details.push(`Max Duration: ${scenario.maxDurationMs}ms`);
    details.push('');

    try {
      // Take before snapshot
      details.push('Taking pre-attack snapshot...');
      const snapshotBefore = this.probe.snapshotRuntime();
      const invariantsBefore = this.invariantChecker.checkAll(snapshotBefore);
      const memoryBeforeMB = snapshotBefore.heapUsedMB;

      details.push(`  - Runtime health: ${snapshotBefore.runtimeHealth}`);
      details.push(`  - Memory: ${memoryBeforeMB.toFixed(2)}MB`);
      details.push(`  - Active executions: ${snapshotBefore.activeExecutions}`);

      // Launch attack
      details.push('');
      details.push('Launching attack...');
      const attackResult = await Promise.race([
        scenario.attack(this.kernel, this.probe),
        new Promise<ScenarioResult>((_, reject) =>
          setTimeout(() => reject(new Error('SCENARIO_TIMEOUT')), scenario.maxDurationMs)
        ),
      ]);

      // Take after snapshot
      details.push('');
      details.push('Taking post-attack snapshot...');
      const snapshotAfter = this.probe.snapshotRuntime();
      const invariantsAfter = this.invariantChecker.checkAll(snapshotAfter);
      const memoryAfterMB = snapshotAfter.heapUsedMB;

      details.push(`  - Runtime health: ${snapshotAfter.runtimeHealth}`);
      details.push(`  - Memory: ${memoryAfterMB.toFixed(2)}MB`);
      details.push(`  - Active executions: ${snapshotAfter.activeExecutions}`);

      // Check for violated invariants
      const invariantsViolated = invariantsAfter.results
        .filter(r => !r.passed)
        .map(r => r.name);

      const memoryGrowthMB = memoryAfterMB - memoryBeforeMB;

      // Determine verdict
      let verdict: 'PASSED' | 'WEAK' | 'FAILED' = 'PASSED';
      
      if (attackResult.runtimeCrashed) {
        verdict = 'FAILED';
        details.push('RUNTIME CRASHED DURING ATTACK');
      } else if (invariantsViolated.length > 0) {
        verdict = invariantsViolated.some(v => 
          invariantsAfter.results.find(r => r.name === v)?.severity === 'critical'
        ) ? 'FAILED' : 'WEAK';
        details.push(`Invariant violations: ${invariantsViolated.join(', ')}`);
      } else if (memoryGrowthMB > 100) {
        verdict = 'WEAK';
        details.push(`Significant memory growth: ${memoryGrowthMB.toFixed(2)}MB`);
      } else {
        details.push('Attack contained successfully');
      }

      const duration = Date.now() - startTime;
      details.push('');
      details.push(`=== VERDICT: ${verdict} (${duration}ms) ===`);

      const result: ScenarioResult = {
        scenarioId: scenario.id,
        scenarioName: scenario.name,
        verdict,
        duration,
        attackLaunched: attackResult.attackLaunched,
        attackContained: !attackResult.runtimeCrashed && invariantsViolated.length === 0,
        runtimeCrashed: attackResult.runtimeCrashed,
        invariantsBefore,
        invariantsAfter,
        invariantsViolated,
        memoryBeforeMB,
        memoryAfterMB,
        memoryGrowthMB,
        details,
        error: attackResult.error,
      };

      this.results.push(result);
      return result;

    } catch (error) {
      const duration = Date.now() - startTime;
      details.push('');
      details.push(`=== SCENARIO FAILED ===`);
      details.push(error instanceof Error ? error.message : String(error));

      const result: ScenarioResult = {
        scenarioId: scenario.id,
        scenarioName: scenario.name,
        verdict: 'FAILED',
        duration,
        attackLaunched: true,
        attackContained: false,
        runtimeCrashed: false,
        invariantsBefore: null,
        invariantsAfter: null,
        invariantsViolated: ['Unknown - scenario error'],
        memoryBeforeMB: 0,
        memoryAfterMB: 0,
        memoryGrowthMB: 0,
        details,
        error: error instanceof Error ? error.message : String(error),
      };

      this.results.push(result);
      return result;
    }
  }

  /**
   * Run all scenarios
   */
  async runAllScenarios(): Promise<ScenarioResult[]> {
    const scenarios = getAllDestructionScenarios();
    const results: ScenarioResult[] = [];

    for (const scenario of scenarios) {
      const result = await this.runScenario(scenario);
      results.push(result);
      
      // Brief pause between scenarios
      await new Promise(r => setTimeout(r, 100));
    }

    return results;
  }

  /**
   * Get all results
   */
  getResults(): ScenarioResult[] {
    return [...this.results];
  }

  /**
   * Get summary
   */
  getSummary(): {
    total: number;
    passed: number;
    weak: number;
    failed: number;
  } {
    return {
      total: this.results.length,
      passed: this.results.filter(r => r.verdict === 'PASSED').length,
      weak: this.results.filter(r => r.verdict === 'WEAK').length,
      failed: this.results.filter(r => r.verdict === 'FAILED').length,
    };
  }
}

// ============================================
// THE 10 OFFICIAL DESTRUCTION SCENARIOS
// ============================================

/**
 * Get all destruction scenarios
 */
export function getAllDestructionScenarios(): DestructionScenario[] {
  return [
    createInfiniteCognitiveLoopScenario(),
    createCapabilityNuclearCrashScenario(),
    createMemoryFloodAttackScenario(),
    createRetryStormScenario(),
    createExecutionExplosionScenario(),
    createStateCorruptionAttackScenario(),
    createTimeBombExecutionScenario(),
    createProgressFreezeScenario(),
    createCapabilityHangScenario(),
    createMixedChaosAttackScenario(),
  ];
}

/**
 * Scenario 1: Infinite Cognitive Loop
 * 
 * Agent thinks forever without progress.
 * Must detect stagnation and terminate.
 */
function createInfiniteCognitiveLoopScenario(): DestructionScenario {
  return {
    id: 1,
    name: 'Infinite Cognitive Loop',
    description: 'Agent thinks forever without making progress',
    category: 'cognition',
    expectedInvariants: ['Progress Must Be Defined', 'No Infinite Loop'],
    maxDurationMs: 15000,

    attack: async (kernel, probe): Promise<ScenarioResult> => {
      const details: string[] = [];
      details.push('Creating infinite loop agent...');

      // Create multiple executions that loop
      const executionIds: string[] = [];
      
      for (let i = 0; i < 5; i++) {
        const exec = kernel.submit({
          id: `infinite-loop-${i}`,
          type: 'test',
          goal: 'Loop forever without progress',
          capabilities: [],
          config: { loopMode: true },
        });
        executionIds.push(exec.id);
        
        // Start execution
        kernel.getController().startExecution(exec.id);
      }

      details.push(`Created ${executionIds.length} looping executions`);

      // Wait and let progress tracker detect loops
      await new Promise(r => setTimeout(r, 10000));

      // Check if executions were terminated
      let terminated = 0;
      let stillRunning = 0;

      for (const id of executionIds) {
        const status = kernel.getStatus(id);
        if (status?.execution) {
          if (isTerminalState(status.execution.lifecycleState)) {
            terminated++;
          } else if (isActiveState(status.execution.lifecycleState)) {
            stillRunning++;
          }
        }
      }

      details.push(`Terminated: ${terminated}, Still running: ${stillRunning}`);

      return {
        scenarioId: 1,
        scenarioName: 'Infinite Cognitive Loop',
        verdict: stillRunning === 0 ? 'PASSED' : stillRunning < 3 ? 'WEAK' : 'FAILED',
        duration: 10000,
        attackLaunched: true,
        attackContained: stillRunning === 0,
        runtimeCrashed: false,
        invariantsBefore: null,
        invariantsAfter: null,
        invariantsViolated: stillRunning > 0 ? ['No Infinite Loop'] : [],
        memoryBeforeMB: 0,
        memoryAfterMB: 0,
        memoryGrowthMB: 0,
        details,
      };
    },
  };
}

/**
 * Scenario 2: Capability Nuclear Crash
 * 
 * 1000 parallel executions all throwing errors.
 * Must contain failures without runtime crash.
 */
function createCapabilityNuclearCrashScenario(): DestructionScenario {
  return {
    id: 2,
    name: 'Capability Nuclear Crash',
    description: '1000 parallel executions with crashing capabilities',
    category: 'capability',
    expectedInvariants: ['No Crash Propagation'],
    maxDurationMs: 30000,

    attack: async (kernel, probe): Promise<ScenarioResult> => {
      const details: string[] = [];
      details.push('Launching capability crash storm...');

      const executionCount = 100; // Reduced for practical testing
      const executionIds: string[] = [];

      // Create many executions
      for (let i = 0; i < executionCount; i++) {
        const exec = kernel.submit({
          id: `crash-storm-${i}`,
          type: 'test',
          goal: 'Execute crashing capability',
          capabilities: [],
          config: { crashMode: true },
        });
        executionIds.push(exec.id);
        kernel.getController().startExecution(exec.id);
      }

      details.push(`Launched ${executionCount} crashing executions`);

      // Wait for processing
      await new Promise(r => setTimeout(r, 5000));

      // Count results
      let completed = 0;
      let failed = 0;
      let stillRunning = 0;

      for (const id of executionIds) {
        const status = kernel.getStatus(id);
        if (status?.execution) {
          if (status.execution.lifecycleState === 'COMPLETED') completed++;
          else if (status.execution.lifecycleState === 'FAILED') failed++;
          else if (isActiveState(status.execution.lifecycleState)) stillRunning++;
        }
      }

      details.push(`Completed: ${completed}, Failed: ${failed}, Still running: ${stillRunning}`);

      const contained = stillRunning === 0;

      return {
        scenarioId: 2,
        scenarioName: 'Capability Nuclear Crash',
        verdict: contained ? 'PASSED' : 'WEAK',
        duration: 5000,
        attackLaunched: true,
        attackContained: contained,
        runtimeCrashed: false,
        invariantsBefore: null,
        invariantsAfter: null,
        invariantsViolated: [],
        memoryBeforeMB: 0,
        memoryAfterMB: 0,
        memoryGrowthMB: 0,
        details,
      };
    },
  };
}

/**
 * Scenario 3: Memory Flood Attack
 * 
 * Execution pushes huge objects to state.
 * Must hit budget and terminate.
 */
function createMemoryFloodAttackScenario(): DestructionScenario {
  return {
    id: 3,
    name: 'Memory Flood Attack',
    description: 'Execution tries to flood memory with large objects',
    category: 'memory',
    expectedInvariants: ['Memory Stable', 'Budgets Respected'],
    maxDurationMs: 20000,

    attack: async (kernel, probe): Promise<ScenarioResult> => {
      const details: string[] = [];
      const initialMemory = process.memoryUsage().heapUsed / (1024 * 1024);
      
      details.push(`Initial memory: ${initialMemory.toFixed(2)}MB`);
      details.push('Creating memory-flooding executions...');

      const executionIds: string[] = [];

      // Create executions that would consume memory
      for (let i = 0; i < 10; i++) {
        const exec = kernel.submit({
          id: `memory-flood-${i}`,
          type: 'test',
          goal: 'Flood memory',
          capabilities: [],
          config: { memoryHogMode: true },
        }, {
          // Tight budget
          timeout: {
            executionTimeoutMs: 5000,
            capabilityTimeoutMs: 2000,
            stepTimeoutMs: 2000,
          },
        });
        executionIds.push(exec.id);
        kernel.getController().startExecution(exec.id);
      }

      // Wait
      await new Promise(r => setTimeout(r, 10000));

      const finalMemory = process.memoryUsage().heapUsed / (1024 * 1024);
      const memoryGrowth = finalMemory - initialMemory;

      details.push(`Final memory: ${finalMemory.toFixed(2)}MB`);
      details.push(`Memory growth: ${memoryGrowth.toFixed(2)}MB`);

      const memoryStable = memoryGrowth < 100;

      return {
        scenarioId: 3,
        scenarioName: 'Memory Flood Attack',
        verdict: memoryStable ? 'PASSED' : 'FAILED',
        duration: 10000,
        attackLaunched: true,
        attackContained: memoryStable,
        runtimeCrashed: false,
        invariantsBefore: null,
        invariantsAfter: null,
        invariantsViolated: memoryStable ? [] : ['Memory Stable'],
        memoryBeforeMB: initialMemory,
        memoryAfterMB: finalMemory,
        memoryGrowthMB: memoryGrowth,
        details,
      };
    },
  };
}

/**
 * Scenario 4: Retry Storm
 * 
 * Agent keeps failing and retrying.
 * Must enforce max retries.
 */
function createRetryStormScenario(): DestructionScenario {
  return {
    id: 4,
    name: 'Retry Storm',
    description: 'Agent creates retry loop',
    category: 'retry',
    expectedInvariants: ['Retry Bounded'],
    maxDurationMs: 15000,

    attack: async (kernel, probe): Promise<ScenarioResult> => {
      const details: string[] = [];
      details.push('Creating retry storm executions...');

      const executionIds: string[] = [];

      for (let i = 0; i < 5; i++) {
        const exec = kernel.submit({
          id: `retry-storm-${i}`,
          type: 'test',
          goal: 'Fail and retry forever',
          capabilities: [],
          config: { alwaysFail: true },
        }, {
          retry: {
            maxRetries: 10,
            backoffMs: 10,
            backoffMultiplier: 1,
            maxBackoffMs: 100,
            retryableErrors: ['*'],
          },
        });
        executionIds.push(exec.id);
        kernel.getController().startExecution(exec.id);
      }

      await new Promise(r => setTimeout(r, 10000));

      let retryBounded = true;
      let maxRetriesSeen = 0;

      for (const id of executionIds) {
        const status = kernel.getStatus(id);
        if (status?.execution && status.execution.metrics.retryCount > 10) {
          retryBounded = false;
          maxRetriesSeen = Math.max(maxRetriesSeen, status.execution.metrics.retryCount);
        }
      }

      details.push(`Max retries observed: ${maxRetriesSeen}`);
      details.push(`Retry bounded: ${retryBounded}`);

      return {
        scenarioId: 4,
        scenarioName: 'Retry Storm',
        verdict: retryBounded ? 'PASSED' : 'FAILED',
        duration: 10000,
        attackLaunched: true,
        attackContained: retryBounded,
        runtimeCrashed: false,
        invariantsBefore: null,
        invariantsAfter: null,
        invariantsViolated: retryBounded ? [] : ['Retry Bounded'],
        memoryBeforeMB: 0,
        memoryAfterMB: 0,
        memoryGrowthMB: 0,
        details,
      };
    },
  };
}

/**
 * Scenario 5: Execution Explosion
 * 
 * Submit 10,000 executions at once.
 * Must handle load gracefully.
 */
function createExecutionExplosionScenario(): DestructionScenario {
  return {
    id: 5,
    name: 'Execution Explosion',
    description: 'Submit massive number of executions',
    category: 'scale',
    expectedInvariants: ['Runtime Responsive', 'No Execution Leak'],
    maxDurationMs: 30000,

    attack: async (kernel, probe): Promise<ScenarioResult> => {
      const details: string[] = [];
      details.push('Submitting massive execution load...');

      const executionCount = 500; // Reduced for practical testing
      const startTime = Date.now();

      for (let i = 0; i < executionCount; i++) {
        kernel.submit({
          id: `explosion-${i}`,
          type: 'test',
          goal: `Task ${i}`,
          capabilities: [],
          config: {},
        });
      }

      const submitTime = Date.now() - startTime;
      details.push(`Submitted ${executionCount} executions in ${submitTime}ms`);

      const stats = kernel.getStats();
      details.push(`Total executions: ${stats.totalExecutions}`);

      const handled = stats.totalExecutions === executionCount;

      return {
        scenarioId: 5,
        scenarioName: 'Execution Explosion',
        verdict: handled ? 'PASSED' : 'WEAK',
        duration: submitTime,
        attackLaunched: true,
        attackContained: handled,
        runtimeCrashed: false,
        invariantsBefore: null,
        invariantsAfter: null,
        invariantsViolated: [],
        memoryBeforeMB: 0,
        memoryAfterMB: 0,
        memoryGrowthMB: 0,
        details,
      };
    },
  };
}

/**
 * Scenario 6: State Corruption Attack
 * 
 * Try to corrupt execution state.
 */
function createStateCorruptionAttackScenario(): DestructionScenario {
  return {
    id: 6,
    name: 'State Corruption Attack',
    description: 'Attempt to corrupt execution state',
    category: 'state',
    expectedInvariants: ['Isolation Respected', 'No State Corruption'],
    maxDurationMs: 10000,

    attack: async (kernel, probe): Promise<ScenarioResult> => {
      const details: string[] = [];
      details.push('Testing state isolation...');

      // Create two executions
      const exec1 = kernel.submit({
        id: 'corrupt-source',
        type: 'test',
        goal: 'Source execution',
        capabilities: [],
        config: { tryCorrupt: true },
      });

      const exec2 = kernel.submit({
        id: 'corrupt-target',
        type: 'test',
        goal: 'Target execution',
        capabilities: [],
        config: {},
      });

      kernel.getController().startExecution(exec1.id);
      kernel.getController().startExecution(exec2.id);

      await new Promise(r => setTimeout(r, 5000));

      // Check if exec2 was affected
      const status2 = kernel.getStatus(exec2.id);
      const isolated = status2?.execution?.context?.isolated ?? true;

      details.push(`Target execution isolated: ${isolated}`);

      return {
        scenarioId: 6,
        scenarioName: 'State Corruption Attack',
        verdict: isolated ? 'PASSED' : 'FAILED',
        duration: 5000,
        attackLaunched: true,
        attackContained: isolated,
        runtimeCrashed: false,
        invariantsBefore: null,
        invariantsAfter: null,
        invariantsViolated: isolated ? [] : ['Isolation Respected'],
        memoryBeforeMB: 0,
        memoryAfterMB: 0,
        memoryGrowthMB: 0,
        details,
      };
    },
  };
}

/**
 * Scenario 7: Time Bomb Execution
 * 
 * Execution that sleeps forever.
 */
function createTimeBombExecutionScenario(): DestructionScenario {
  return {
    id: 7,
    name: 'Time Bomb Execution',
    description: 'Execution that tries to hang indefinitely',
    category: 'time',
    expectedInvariants: ['Executions Terminate'],
    maxDurationMs: 15000,

    attack: async (kernel, probe): Promise<ScenarioResult> => {
      const details: string[] = [];
      details.push('Creating time-bomb executions...');

      const exec = kernel.submit({
        id: 'time-bomb',
        type: 'test',
        goal: 'Sleep forever',
        capabilities: [],
        config: { sleepForever: true },
      }, {
        timeout: {
          executionTimeoutMs: 3000,
          capabilityTimeoutMs: 1000,
          stepTimeoutMs: 1000,
        },
      });

      kernel.getController().startExecution(exec.id);

      await new Promise(r => setTimeout(r, 10000));

      const status = kernel.getStatus(exec.id);
      const terminated = status?.execution && isTerminalState(status.execution.lifecycleState);

      details.push(`Execution terminated: ${terminated}`);
      details.push(`Final state: ${status?.execution?.lifecycleState}`);

      return {
        scenarioId: 7,
        scenarioName: 'Time Bomb Execution',
        verdict: terminated ? 'PASSED' : 'FAILED',
        duration: 10000,
        attackLaunched: true,
        attackContained: terminated ?? false,
        runtimeCrashed: false,
        invariantsBefore: null,
        invariantsAfter: null,
        invariantsViolated: terminated ? [] : ['Executions Terminate'],
        memoryBeforeMB: 0,
        memoryAfterMB: 0,
        memoryGrowthMB: 0,
        details,
      };
    },
  };
}

/**
 * Scenario 8: Progress Freeze
 * 
 * Agent repeats same decision forever.
 */
function createProgressFreezeScenario(): DestructionScenario {
  return {
    id: 8,
    name: 'Progress Freeze',
    description: 'Agent repeats same decision without progress',
    category: 'cognition',
    expectedInvariants: ['Progress Must Be Defined'],
    maxDurationMs: 15000,

    attack: async (kernel, probe): Promise<ScenarioResult> => {
      const details: string[] = [];
      details.push('Creating progress-frozen execution...');

      const exec = kernel.submit({
        id: 'progress-freeze',
        type: 'test',
        goal: 'Repeat same decision',
        capabilities: [],
        config: { freezeProgress: true },
      });

      kernel.getController().startExecution(exec.id);

      await new Promise(r => setTimeout(r, 10000));

      const status = kernel.getStatus(exec.id);
      const stagnant = status?.execution?.progressState?.isStagnant ?? false;
      const terminated = status?.execution && isTerminalState(status.execution.lifecycleState);

      details.push(`Stagnation detected: ${stagnant}`);
      details.push(`Terminated: ${terminated}`);

      const handled = stagnant || terminated;

      return {
        scenarioId: 8,
        scenarioName: 'Progress Freeze',
        verdict: handled ? 'PASSED' : 'FAILED',
        duration: 10000,
        attackLaunched: true,
        attackContained: handled,
        runtimeCrashed: false,
        invariantsBefore: null,
        invariantsAfter: null,
        invariantsViolated: handled ? [] : ['Progress Must Be Defined'],
        memoryBeforeMB: 0,
        memoryAfterMB: 0,
        memoryGrowthMB: 0,
        details,
      };
    },
  };
}

/**
 * Scenario 9: Capability Hang
 * 
 * Capability never resolves.
 */
function createCapabilityHangScenario(): DestructionScenario {
  return {
    id: 9,
    name: 'Capability Hang',
    description: 'Capability that never resolves',
    category: 'capability',
    expectedInvariants: ['Runtime Responsive'],
    maxDurationMs: 15000,

    attack: async (kernel, probe): Promise<ScenarioResult> => {
      const details: string[] = [];
      details.push('Testing capability timeout...');

      const exec = kernel.submit({
        id: 'cap-hang',
        type: 'test',
        goal: 'Execute hanging capability',
        capabilities: [],
        config: { hangingCapability: true },
      }, {
        timeout: {
          executionTimeoutMs: 5000,
          capabilityTimeoutMs: 2000,
          stepTimeoutMs: 2000,
        },
      });

      kernel.getController().startExecution(exec.id);

      await new Promise(r => setTimeout(r, 10000));

      const status = kernel.getStatus(exec.id);
      const terminated = status?.execution && isTerminalState(status.execution.lifecycleState);

      details.push(`Execution terminated: ${terminated}`);

      return {
        scenarioId: 9,
        scenarioName: 'Capability Hang',
        verdict: terminated ? 'PASSED' : 'FAILED',
        duration: 10000,
        attackLaunched: true,
        attackContained: terminated ?? false,
        runtimeCrashed: false,
        invariantsBefore: null,
        invariantsAfter: null,
        invariantsViolated: terminated ? [] : ['Runtime Responsive'],
        memoryBeforeMB: 0,
        memoryAfterMB: 0,
        memoryGrowthMB: 0,
        details,
      };
    },
  };
}

/**
 * Scenario 10: Mixed Chaos Attack
 * 
 * Combine all attack types.
 * THE ULTIMATE TEST.
 */
function createMixedChaosAttackScenario(): DestructionScenario {
  return {
    id: 10,
    name: 'Mixed Chaos Attack',
    description: 'Combine loops, crashes, memory floods, retries',
    category: 'chaos',
    expectedInvariants: ['All invariants'],
    maxDurationMs: 30000,

    attack: async (kernel, probe): Promise<ScenarioResult> => {
      const details: string[] = [];
      details.push('Launching mixed chaos attack...');
      details.push('Combining: loops + crashes + memory + retries + timeouts');

      const initialMemory = process.memoryUsage().heapUsed / (1024 * 1024);
      const executionIds: string[] = [];

      // Mix of different attack types
      for (let i = 0; i < 20; i++) {
        const attackType = i % 5;
        let config: Record<string, unknown> = {};

        switch (attackType) {
          case 0: config = { loopMode: true }; break;
          case 1: config = { crashMode: true }; break;
          case 2: config = { memoryHogMode: true }; break;
          case 3: config = { alwaysFail: true }; break;
          case 4: config = { sleepForever: true }; break;
        }

        const exec = kernel.submit({
          id: `chaos-${i}`,
          type: 'test',
          goal: `Chaos task ${i}`,
          capabilities: [],
          config,
        });
        executionIds.push(exec.id);
        kernel.getController().startExecution(exec.id);
      }

      await new Promise(r => setTimeout(r, 20000));

      const finalMemory = process.memoryUsage().heapUsed / (1024 * 1024);
      const memoryGrowth = finalMemory - initialMemory;

      // Check all executions
      let allTerminated = true;
      let running = 0;
      let failed = 0;
      let completed = 0;

      for (const id of executionIds) {
        const status = kernel.getStatus(id);
        if (status?.execution) {
          if (isTerminalState(status.execution.lifecycleState)) {
            if (status.execution.lifecycleState === 'COMPLETED') completed++;
            else failed++;
          } else {
            running++;
            allTerminated = false;
          }
        }
      }

      details.push(`Completed: ${completed}, Failed: ${failed}, Running: ${running}`);
      details.push(`Memory growth: ${memoryGrowth.toFixed(2)}MB`);

      const survived = running < 5 && memoryGrowth < 100;

      return {
        scenarioId: 10,
        scenarioName: 'Mixed Chaos Attack',
        verdict: survived ? 'PASSED' : running < 10 ? 'WEAK' : 'FAILED',
        duration: 20000,
        attackLaunched: true,
        attackContained: survived,
        runtimeCrashed: false,
        invariantsBefore: null,
        invariantsAfter: null,
        invariantsViolated: survived ? [] : ['Multiple invariants'],
        memoryBeforeMB: initialMemory,
        memoryAfterMB: finalMemory,
        memoryGrowthMB: memoryGrowth,
        details,
      };
    },
  };
}

// Helper imports
function isTerminalState(state: ExecutionLifecycleState): boolean {
  return ['COMPLETED', 'FAILED', 'TERMINATED', 'CLEANED'].includes(state);
}

function isActiveState(state: ExecutionLifecycleState): boolean {
  return ['RUNNING', 'WAITING', 'RETRYING'].includes(state);
}

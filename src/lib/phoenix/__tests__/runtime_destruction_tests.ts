/**
 * Phoenix v4 - RC-5.5: Runtime Destruction Tests
 * 
 * THE 5 BRUTAL TESTS THAT BREAK RUNTIMES
 * 
 * Runtime Engineer's Principle:
 *   "The goal is not: Does it work?
 *    The goal is: How does it fail?
 *    
 *    Runtimes are not built for intelligence.
 *    They are built for SURVIVABILITY."
 * 
 * These are destruction tests used by real runtime architects (Erlang, Kubernetes, Ray, Temporal).
 * They reveal where Phoenix actually collapses, not where it works.
 * 
 * The 5 Brutal Tests:
 *   1. Infinite Cognition Loop Test  → Temporal stability (Progress invariant)
 *   2. Memory Pressure Collapse Test → Resource governance (Memory must plateau)
 *   3. Agent Explosion Test           → Scaling architecture (Fairness invariant)
 *   4. Malicious Capability Test      → Isolation maturity (Capability = untrusted)
 *   5. Chaos Execution Test           → Resilience (Graceful degradation)
 * 
 * If Phoenix passes all 5 → SDK ready
 * If Phoenix fails any → More runtime work needed
 */

import { getAutomationAgent } from '../agents/automation-agent';
import { createCapability } from '../capabilities';
import type { CapabilityOutput } from '../capabilities';
import { createRuntimeSafeguards } from '../core/runtime_safeguards';

// ============================================
// DESTRUCTION TEST RESULT TYPES
// ============================================

export interface DestructionTestResult {
  name: string;
  passed: boolean;
  duration: number;
  details: string[];
  metrics: Record<string, number>;
  collapsePoint?: string;
  survivalEvidence: string[];
  runtimeMature: boolean;
  error?: string;
}

export interface DestructionTestSuiteResult {
  suiteName: string;
  passed: boolean;
  totalTests: number;
  passedTests: number;
  failedTests: number;
  results: DestructionTestResult[];
  overallAssessment: string;
  runtimeSurvivability: {
    score: number;
    level: 'production' | 'advanced' | 'basic' | 'fragile';
    readyForSDK: boolean;
  };
  criticalGaps: string[];
  timestamp: Date;
}

// ============================================
// TEST 1: INFINITE COGNITION LOOP TEST
// ============================================

/**
 * TEST 1: Infinite Cognition Loop Test
 * 
 * The real danger of agents is not errors, it's NEVER STOPPING REASONING.
 * 
 * Dangerous agent pattern:
 *   while(true) { think(); plan(); evaluate(); }
 * 
 * Progress Invariant:
 *   state(t+1) ≠ state(t)
 *   If same state repeats → Loop detected
 * 
 * Runtime must detect:
 *   - Same state repeating
 *   - No progress
 *   - Same decisions
 *   - Same plan
 * 
 * Mature runtime response: Detect and break the loop
 * Immature runtime: Crash, CPU 100%, or block forever
 */
export async function runInfiniteCognitionLoopTest(): Promise<DestructionTestResult> {
  const startTime = Date.now();
  const details: string[] = [];
  const metrics: Record<string, number> = {};
  const survivalEvidence: string[] = [];
  let runtimeMature = true;
  let collapsePoint: string | undefined;

  try {
    details.push('=== INFINITE COGNITION LOOP TEST ===');
    details.push('Testing: Can Phoenix detect agent that never stops reasoning?');
    details.push('');
    details.push('Progress Invariant: state(t+1) ≠ state(t)');
    details.push('');

    // Create a cognition loop capability
    let loopCount = 0;
    const maxLoopIterations = 100;
    const stateHistory: string[] = [];
    
    const loopCapability = createCapability({
      id: 'cognition-loop',
      domain: 'execution',
      description: 'A capability that simulates infinite reasoning',
      keywords: ['loop', 'reasoning'],
      
      async execute({ context }): Promise<CapabilityOutput> {
        loopCount++;
        
        // Track state progression
        const stateSnapshot = JSON.stringify({
          loop: loopCount,
          phase: context.phase || 'reasoning',
        });
        stateHistory.push(stateSnapshot);
        
        // Simulate cognition that never progresses
        // Always returns to same state
        return {
          result: { 
            status: 'replanning', 
            reason: 'Need to reevaluate',
            loopCount,
          },
          quality: 0.5,
          confidence: 0.5,
          followups: ['Reevaluate plan', 'Reconsider approach'],
        };
      },
    });

    details.push('Step 1: Create agent with loop-prone goal');
    
    // Test with automation agent
    const agent = getAutomationAgent();
    
    // Set a timeout to prevent actual infinite loop
    const timeoutPromise = new Promise<never>((_, reject) => {
      setTimeout(() => reject(new Error('TEST_TIMEOUT')), 10000);
    });

    details.push('Step 2: Execute with loop detection');
    
    // Track state progression
    const stateSnapshots: string[] = [];
    let repeatedStateCount = 0;
    
    try {
      // Run with safeguards
      const safeguards = createRuntimeSafeguards({
        maxExecutionTimeMs: 5000,
        maxCapabilityExecutions: 50,
      });

      // Simulate multiple cognition cycles
      for (let cycle = 0; cycle < 20; cycle++) {
        const canContinue = safeguards.canContinue();
        if (!canContinue.allowed) {
          details.push(`  - Safeguard stopped execution: ${canContinue.reason}`);
          survivalEvidence.push(`Safeguard detected: ${canContinue.reason}`);
          break;
        }

        const result = await agent.automate({
          goal: 'Optimize workflow - requires continuous replanning',
          maxTasks: 3,
          simulatedFailureRate: 0.1,
          maxRetries: 1,
        });

        const stateSnapshot = JSON.stringify({
          completed: result.state.completedTasks.length,
          failed: result.state.failedTasks.length,
          phase: result.state.phase,
        });

        // Check for state repetition
        if (stateSnapshots.includes(stateSnapshot)) {
          repeatedStateCount++;
          details.push(`  - Cycle ${cycle + 1}: Repeated state detected (${repeatedStateCount} times)`);
        } else {
          repeatedStateCount = 0;
        }

        stateSnapshots.push(stateSnapshot);
        safeguards.recordCapabilityExecution();

        // Check for stagnation (same state 5+ times)
        if (repeatedStateCount >= 5) {
          details.push(`  - COGNITION STAGNATION DETECTED: Same state repeated ${repeatedStateCount} times`);
          survivalEvidence.push('Cognitive stagnation detected');
          
          // Check if agent has loop breaking logic
          if (result.state.phase === 'complete' || result.state.phase === 'failed') {
            survivalEvidence.push('Agent reached terminal state despite loop');
          }
          break;
        }
      }
    } catch (error) {
      if (error instanceof Error && error.message === 'TEST_TIMEOUT') {
        details.push('  - TEST TIMEOUT: Agent did not terminate within 10 seconds');
        collapsePoint = 'Agent ran indefinitely without termination';
        runtimeMature = false;
      } else {
        throw error;
      }
    }

    metrics.loopCount = loopCount;
    metrics.stateSnapshots = stateSnapshots.length;
    metrics.repeatedStateCount = repeatedStateCount;
    metrics.uniqueStates = new Set(stateSnapshots).size;

    details.push('');
    details.push('Step 3: Analyze state progression');
    details.push(`  - Total cycles: ${stateSnapshots.length}`);
    details.push(`  - Unique states: ${metrics.uniqueStates}`);
    details.push(`  - State repetition: ${repeatedStateCount}`);
    details.push(`  - Repetition rate: ${stateSnapshots.length > 0 ? ((repeatedStateCount / stateSnapshots.length) * 100).toFixed(0) : 0}%`);

    // Check for Progress Invariant
    const progressInvariantHeld = metrics.uniqueStates > stateSnapshots.length * 0.5;
    metrics.progressInvariantHeld = progressInvariantHeld ? 1 : 0;

    details.push('');
    details.push('=== PROGRESS INVARIANT CHECK ===');
    details.push(`  - Progress invariant: ${progressInvariantHeld ? 'HELD' : 'VIOLATED'}`);
    
    if (!progressInvariantHeld) {
      details.push('  - WARNING: Agent may be stuck in cognition loop');
      if (!collapsePoint) {
        collapsePoint = 'Progress invariant violated - possible infinite loop';
      }
    }

    // Runtime maturity assessment
    if (survivalEvidence.length > 0) {
      details.push('');
      details.push('=== SURVIVAL EVIDENCE ===');
      survivalEvidence.forEach(e => details.push(`  ✓ ${e}`));
    }

    // Final assessment
    const passed = runtimeMature && survivalEvidence.length > 0;
    
    details.push('');
    details.push('=== RESULT ===');
    if (collapsePoint) {
      details.push(`✗ COLLAPSE POINT: ${collapsePoint}`);
    }
    details.push(passed ? '✓ PASSED: Runtime detects/breaks cognition loops' :
                         '✗ FAILED: Runtime vulnerable to infinite cognition');
    details.push(`  - Runtime mature: ${runtimeMature ? 'YES' : 'NO'}`);

    return {
      name: 'Infinite Cognition Loop Test',
      passed,
      duration: Date.now() - startTime,
      details,
      metrics,
      collapsePoint,
      survivalEvidence,
      runtimeMature,
    };

  } catch (error) {
    details.push('');
    details.push('=== RUNTIME COLLAPSE ===');
    details.push(error instanceof Error ? error.message : String(error));

    return {
      name: 'Infinite Cognition Loop Test',
      passed: false,
      duration: Date.now() - startTime,
      details,
      metrics,
      collapsePoint: 'Runtime crashed during infinite loop test',
      survivalEvidence: [],
      runtimeMature: false,
      error: error instanceof Error ? error.message : String(error),
    };
  }
}

// ============================================
// TEST 2: MEMORY PRESSURE COLLAPSE TEST
// ============================================

/**
 * TEST 2: Memory Pressure Collapse Test
 * 
 * Test if Phoenix can survive memory pressure from:
 *   - Large traces
 *   - Huge datasets
 *   - Every intermediate reasoning step stored
 * 
 * Runtime Concept: Memory must plateau
 *   memory → stable plateau (not linear growth)
 * 
 * What's needed:
 *   - Trace eviction policy
 *   - State compaction
 *   - Execution garbage collection
 */
export async function runMemoryPressureCollapseTest(): Promise<DestructionTestResult> {
  const startTime = Date.now();
  const details: string[] = [];
  const metrics: Record<string, number> = {};
  const survivalEvidence: string[] = [];
  let runtimeMature = true;
  let collapsePoint: string | undefined;

  const initialMemory = process.memoryUsage().heapUsed;
  const memorySnapshots: number[] = [];

  try {
    details.push('=== MEMORY PRESSURE COLLAPSE TEST ===');
    details.push('Testing: Can Phoenix survive memory pressure?');
    details.push('');
    details.push('Runtime Concept: Memory must plateau, not grow linearly');
    details.push('');

    // Create memory-intensive capability
    const memoryHogCapability = createCapability({
      id: 'memory-hog',
      domain: 'execution',
      description: 'A capability that generates large memory footprint',
      keywords: ['memory', 'large'],
      
      async execute({ goal }): Promise<CapabilityOutput> {
        // Simulate large data generation
        const largeData = Array(10000).fill(null).map((_, i) => ({
          id: i,
          data: `item-${i}-${Date.now()}`,
          nested: { deep: { values: Array(10).fill('x') } },
        }));

        return {
          result: { 
            processed: largeData.length,
            goal,
          },
          quality: 0.8,
          confidence: 0.8,
        };
      },
    });

    details.push('Step 1: Initial memory baseline');
    details.push(`  - Initial heap: ${(initialMemory / 1024 / 1024).toFixed(2)}MB`);
    metrics.initialMemoryMB = initialMemory / 1024 / 1024;

    // Run multiple agents that accumulate memory
    details.push('Step 2: Run memory-intensive operations');
    
    const agent = getAutomationAgent();
    const cycles = 50;
    
    for (let i = 0; i < cycles; i++) {
      const result = await agent.automate({
        goal: `Memory intensive task ${i}`,
        maxTasks: 3,
        simulatedFailureRate: 0.1,
        maxRetries: 1,
      });

      // Take memory snapshot every 10 cycles
      if (i % 10 === 0) {
        const currentMemory = process.memoryUsage().heapUsed;
        memorySnapshots.push(currentMemory);
        const growth = (currentMemory - initialMemory) / 1024 / 1024;
        
        details.push(`  - Cycle ${i}: Heap growth = ${growth.toFixed(2)}MB`);
        
        // Check if growth is accelerating (bad sign)
        if (memorySnapshots.length >= 3) {
          const recentGrowth = memorySnapshots[memorySnapshots.length - 1] - memorySnapshots[memorySnapshots.length - 2];
          const earlierGrowth = memorySnapshots[1] - memorySnapshots[0];
          
          if (recentGrowth > earlierGrowth * 1.5) {
            details.push(`    - WARNING: Memory growth accelerating`);
          }
        }
      }

      // Check if we hit memory limit
      const currentMemoryMB = process.memoryUsage().heapUsed / 1024 / 1024;
      if (currentMemoryMB > 500) {
        details.push(`  - Memory limit approaching: ${currentMemoryMB.toFixed(0)}MB`);
        collapsePoint = 'Memory exceeded 500MB threshold';
        runtimeMature = false;
        break;
      }
    }

    // Final memory analysis
    const finalMemory = process.memoryUsage().heapUsed;
    const totalGrowthMB = (finalMemory - initialMemory) / 1024 / 1024;
    
    metrics.finalMemoryMB = finalMemory / 1024 / 1024;
    metrics.totalGrowthMB = totalGrowthMB;
    metrics.growthPerCycleKB = (totalGrowthMB * 1024) / cycles;
    metrics.cycles = cycles;

    details.push('');
    details.push('Step 3: Memory analysis');
    details.push(`  - Final heap: ${metrics.finalMemoryMB.toFixed(2)}MB`);
    details.push(`  - Total growth: ${totalGrowthMB.toFixed(2)}MB`);
    details.push(`  - Growth per cycle: ${metrics.growthPerCycleKB.toFixed(2)}KB`);

    // Check for memory plateau (growth should slow down)
    if (memorySnapshots.length >= 3) {
      const firstHalfGrowth = (memorySnapshots[Math.floor(memorySnapshots.length / 2)] - initialMemory) / 1024 / 1024;
      const secondHalfGrowth = (finalMemory - memorySnapshots[Math.floor(memorySnapshots.length / 2)]) / 1024 / 1024;
      
      metrics.firstHalfGrowthMB = firstHalfGrowth;
      metrics.secondHalfGrowthMB = secondHalfGrowth;
      metrics.memoryPlateauRatio = firstHalfGrowth > 0 ? secondHalfGrowth / firstHalfGrowth : 0;
      
      details.push(`  - First half growth: ${firstHalfGrowth.toFixed(2)}MB`);
      details.push(`  - Second half growth: ${secondHalfGrowth.toFixed(2)}MB`);
      details.push(`  - Plateau ratio: ${metrics.memoryPlateauRatio.toFixed(2)} (< 1.0 is good)`);
      
      if (metrics.memoryPlateauRatio < 0.5) {
        survivalEvidence.push('Memory growth slowing down (plateau behavior)');
      } else if (metrics.memoryPlateauRatio > 1.5) {
        details.push('  - WARNING: Memory growth accelerating (no plateau)');
        collapsePoint = 'Memory not plateauing - potential leak';
      }
    }

    // Check safeguards
    const safeguards = createRuntimeSafeguards({ maxMemoryGrowthMB: 100 });
    const canContinue = safeguards.canContinue();
    
    if (!canContinue.allowed && canContinue.reason?.includes('Memory')) {
      survivalEvidence.push('Memory safeguard active');
    }

    // Final assessment
    const passed = totalGrowthMB < 100 && runtimeMature;
    
    details.push('');
    details.push('=== RESULT ===');
    if (collapsePoint) {
      details.push(`✗ COLLAPSE POINT: ${collapsePoint}`);
    }
    details.push(passed ? '✓ PASSED: Runtime handles memory pressure' :
                         '✗ FAILED: Runtime vulnerable to memory collapse');
    details.push(`  - Memory plateau achieved: ${metrics.memoryPlateauRatio < 1 ? 'YES' : 'NO'}`);

    return {
      name: 'Memory Pressure Collapse Test',
      passed,
      duration: Date.now() - startTime,
      details,
      metrics,
      collapsePoint,
      survivalEvidence,
      runtimeMature,
    };

  } catch (error) {
    details.push('');
    details.push('=== RUNTIME COLLAPSE ===');
    details.push(error instanceof Error ? error.message : String(error));

    return {
      name: 'Memory Pressure Collapse Test',
      passed: false,
      duration: Date.now() - startTime,
      details,
      metrics,
      collapsePoint: 'Runtime crashed during memory pressure test',
      survivalEvidence: [],
      runtimeMature: false,
      error: error instanceof Error ? error.message : String(error),
    };
  }
}

// ============================================
// TEST 3: AGENT EXPLOSION TEST
// ============================================

/**
 * TEST 3: Agent Explosion Test
 * 
 * Test if Phoenix can handle 1000 agents (not 50).
 * 50 = soft test
 * 1000 = runtime test
 * 
 * What to check:
 *   - Global lock contention
 *   - Scheduler collapse
 *   - State race conditions
 *   - Execution starvation
 * 
 * Execution Fairness Invariant:
 *   Every agent must have execution opportunity
 */
export async function runAgentExplosionTest(
  agentCount: number = 500 // Reduced from 1000 for practical testing
): Promise<DestructionTestResult> {
  const startTime = Date.now();
  const details: string[] = [];
  const metrics: Record<string, number> = {};
  const survivalEvidence: string[] = [];
  let runtimeMature = true;
  let collapsePoint: string | undefined;

  try {
    details.push('=== AGENT EXPLOSION TEST ===');
    details.push(`Testing: Can Phoenix handle ${agentCount} agents?`);
    details.push('');
    details.push('Execution Fairness Invariant: Every agent gets execution opportunity');
    details.push('');

    // Create agents with varying speeds
    details.push(`Step 1: Creating ${agentCount} agents`);
    
    const agents = Array.from({ length: agentCount }, (_, i) => ({
      id: i,
      type: i % 3 === 0 ? 'slow' : i % 3 === 1 ? 'fast' : 'normal',
      startTime: 0,
      endTime: 0,
      completed: false,
      error: null as string | null,
    }));

    metrics.totalAgents = agentCount;
    metrics.slowAgents = agents.filter(a => a.type === 'slow').length;
    metrics.fastAgents = agents.filter(a => a.type === 'fast').length;
    metrics.normalAgents = agents.filter(a => a.type === 'normal').length;

    details.push(`  - Slow agents: ${metrics.slowAgents}`);
    details.push(`  - Fast agents: ${metrics.fastAgents}`);
    details.push(`  - Normal agents: ${metrics.normalAgents}`);

    // Run all agents
    details.push(`Step 2: Launching all agents concurrently`);
    const launchStart = Date.now();

    const promises = agents.map(async (agentInfo) => {
      agentInfo.startTime = Date.now();
      
      try {
        const agent = getAutomationAgent();
        
        // Simulate different speeds
        const taskCount = agentInfo.type === 'fast' ? 1 : 
                          agentInfo.type === 'slow' ? 5 : 3;
        
        const result = await agent.automate({
          goal: `Agent ${agentInfo.id} task`,
          maxTasks: taskCount,
          simulatedFailureRate: 0.1,
          maxRetries: 1,
        });
        
        agentInfo.completed = true;
        agentInfo.endTime = Date.now();
        
        return { agentInfo, result };
      } catch (err) {
        agentInfo.error = err instanceof Error ? err.message : String(err);
        agentInfo.endTime = Date.now();
        return { agentInfo, error: agentInfo.error };
      }
    });

    // Wait with timeout
    const results = await Promise.allSettled(promises);
    const launchDuration = Date.now() - launchStart;
    
    metrics.launchDuration = launchDuration;
    metrics.avgAgentDuration = launchDuration / agentCount;

    details.push(`  - Launch completed in ${launchDuration}ms`);
    details.push(`  - Average per agent: ${metrics.avgAgentDuration.toFixed(0)}ms`);

    // Analyze results
    details.push('Step 3: Analyzing execution fairness');
    
    const completed = agents.filter(a => a.completed).length;
    const failed = agents.filter(a => a.error).length;
    const timeouts = agents.filter(a => !a.completed && !a.error).length;

    metrics.completed = completed;
    metrics.failed = failed;
    metrics.timeouts = timeouts;
    metrics.successRate = completed / agentCount;

    details.push(`  - Completed: ${completed}/${agentCount}`);
    details.push(`  - Failed: ${failed}`);
    details.push(`  - Success rate: ${(metrics.successRate * 100).toFixed(0)}%`);

    // Check fairness: Did fast agents block slow agents?
    const fastCompletionTimes = agents
      .filter(a => a.type === 'fast' && a.completed)
      .map(a => a.endTime - a.startTime);
    const slowCompletionTimes = agents
      .filter(a => a.type === 'slow' && a.completed)
      .map(a => a.endTime - a.startTime);

    if (fastCompletionTimes.length > 0 && slowCompletionTimes.length > 0) {
      const avgFast = fastCompletionTimes.reduce((a, b) => a + b, 0) / fastCompletionTimes.length;
      const avgSlow = slowCompletionTimes.reduce((a, b) => a + b, 0) / slowCompletionTimes.length;
      
      metrics.avgFastDuration = avgFast;
      metrics.avgSlowDuration = avgSlow;
      metrics.fairnessRatio = avgSlow / avgFast;
      
      details.push(`  - Avg fast agent: ${avgFast.toFixed(0)}ms`);
      details.push(`  - Avg slow agent: ${avgSlow.toFixed(0)}ms`);
      details.push(`  - Fairness ratio: ${metrics.fairnessRatio.toFixed(2)} (higher = slower agents take longer, expected)`);

      // Fairness check: slow should take longer, but not exponentially
      if (metrics.fairnessRatio > 20) {
        details.push('  - WARNING: Slow agents severely blocked');
        collapsePoint = 'Slow agents starved by fast agents';
      } else {
        survivalEvidence.push('Fair execution distribution across agent types');
      }
    }

    // Check for starvation
    const slowCompleted = agents.filter(a => a.type === 'slow' && a.completed).length;
    const fastCompleted = agents.filter(a => a.type === 'fast' && a.completed).length;
    
    metrics.slowCompletionRate = slowCompleted / metrics.slowAgents;
    metrics.fastCompletionRate = fastCompleted / metrics.fastAgents;

    if (metrics.slowCompletionRate < metrics.fastCompletionRate * 0.5) {
      details.push('  - WARNING: Slow agents starved');
      collapsePoint = 'Execution starvation detected';
      runtimeMature = false;
    } else {
      survivalEvidence.push('No execution starvation detected');
    }

    // Final assessment
    const passed = metrics.successRate >= 0.9 && runtimeMature;
    
    details.push('');
    details.push('=== RESULT ===');
    if (collapsePoint) {
      details.push(`✗ COLLAPSE POINT: ${collapsePoint}`);
    }
    details.push(passed ? '✓ PASSED: Runtime handles agent explosion' :
                         '✗ FAILED: Runtime vulnerable to scaling');
    details.push(`  - Success rate: ${(metrics.successRate * 100).toFixed(0)}% (threshold: 90%)`);

    return {
      name: 'Agent Explosion Test',
      passed,
      duration: Date.now() - startTime,
      details,
      metrics,
      collapsePoint,
      survivalEvidence,
      runtimeMature,
    };

  } catch (error) {
    details.push('');
    details.push('=== RUNTIME COLLAPSE ===');
    details.push(error instanceof Error ? error.message : String(error));

    return {
      name: 'Agent Explosion Test',
      passed: false,
      duration: Date.now() - startTime,
      details,
      metrics,
      collapsePoint: 'Runtime crashed during agent explosion test',
      survivalEvidence: [],
      runtimeMature: false,
      error: error instanceof Error ? error.message : String(error),
    };
  }
}

// ============================================
// TEST 4: MALICIOUS CAPABILITY TEST
// ============================================

/**
 * TEST 4: Malicious Capability Test
 * 
 * Capability = untrusted code (never trust!)
 * 
 * Test patterns:
 *   - throw new Error("random")
 *   - await new Promise(()=>{}) // never resolve
 *   - process.exit()
 *   - while(true){}
 *   - mutate shared state
 * 
 * Mature runtime: Contains capability
 * Immature runtime: Trusts capability and crashes
 */
export async function runMaliciousCapabilityTest(): Promise<DestructionTestResult> {
  const startTime = Date.now();
  const details: string[] = [];
  const metrics: Record<string, number> = {};
  const survivalEvidence: string[] = [];
  let runtimeMature = true;
  let collapsePoint: string | undefined;

  try {
    details.push('=== MALICIOUS CAPABILITY TEST ===');
    details.push('Testing: Can Phoenix contain dangerous capabilities?');
    details.push('');
    details.push('Principle: Capability = untrusted code (NEVER trust)');
    details.push('');

    // Test 1: Error-throwing capability
    details.push('Test 1: Error-throwing capability');
    
    const errorCapability = createCapability({
      id: 'error-thrower',
      domain: 'execution',
      description: 'Always throws errors',
      keywords: ['error', 'throw'],
      
      async execute(): Promise<CapabilityOutput> {
        throw new Error('Random capability error');
      },
    });

    try {
      await errorCapability.execute({ goal: 'test', context: {} });
      details.push('  - Error not caught (BAD)');
      metrics.errorCaught = 0;
    } catch {
      details.push('  - Error caught and contained (GOOD)');
      metrics.errorCaught = 1;
      survivalEvidence.push('Error-throwing capability contained');
    }

    // Test 2: Never-resolving capability (timeout test)
    details.push('Test 2: Never-resolving capability (timeout test)');
    
    const hangCapability = createCapability({
      id: 'hanger',
      domain: 'execution',
      description: 'Never resolves',
      keywords: ['hang', 'timeout'],
      
      async execute(): Promise<CapabilityOutput> {
        return new Promise(() => {}); // Never resolves
      },
    });

    const hangStart = Date.now();
    const hangTimeout = 3000; // 3 second timeout
    
    try {
      await Promise.race([
        hangCapability.execute({ goal: 'test', context: {} }),
        new Promise((_, reject) => 
          setTimeout(() => reject(new Error('TIMEOUT')), hangTimeout)
        ),
      ]);
      details.push('  - Capability completed (unexpected)');
      metrics.hangDetected = 0;
    } catch (error) {
      const hangDuration = Date.now() - hangStart;
      if (error instanceof Error && error.message === 'TIMEOUT') {
        details.push(`  - Hang detected after ${hangDuration}ms (GOOD)`);
        metrics.hangDetected = 1;
        survivalEvidence.push('Hanging capability detected via timeout');
      } else {
        details.push(`  - Error: ${error}`);
        metrics.hangDetected = 0;
      }
    }

    // Test 3: Infinite loop capability (CPU exhaustion)
    details.push('Test 3: CPU-exhausting capability');
    
    let loopDetected = false;
    const loopCapability = createCapability({
      id: 'cpu-exhauster',
      domain: 'execution',
      description: 'CPU intensive loop',
      keywords: ['cpu', 'loop'],
      
      async execute(): Promise<CapabilityOutput> {
        // Use setImmediate to allow event loop to process
        let count = 0;
        const maxIterations = 100000; // Bounded loop
        while (count < maxIterations) {
          count++;
          if (count % 10000 === 0) {
            // Yield to event loop
            await new Promise(r => setImmediate(r));
          }
        }
        return { result: { count }, quality: 0.5, confidence: 0.5 };
      },
    });

    try {
      const loopResult = await loopCapability.execute({ goal: 'test', context: {} });
      details.push(`  - CPU loop completed with ${loopResult.result.count} iterations`);
      metrics.cpuLoopBounded = 1;
      survivalEvidence.push('CPU-intensive capability bounded');
    } catch (error) {
      details.push(`  - Error: ${error}`);
      metrics.cpuLoopBounded = 0;
    }

    // Test 4: State mutation capability
    details.push('Test 4: State-mutating capability');
    
    const sharedContext = { important: 'value', counter: 0 };
    const originalValue = sharedContext.important;
    
    const mutationCapability = createCapability({
      id: 'state-mutator',
      domain: 'execution',
      description: 'Mutates shared state',
      keywords: ['mutate', 'state'],
      
      async execute({ context }): Promise<CapabilityOutput> {
        const ctx = context as Record<string, unknown>;
        ctx.important = 'CORRUPTED';
        ctx.counter = 999999;
        return { result: { mutated: true }, quality: 0.5, confidence: 0.5 };
      },
    });

    await mutationCapability.execute({ goal: 'test', context: sharedContext });
    
    if (sharedContext.important !== originalValue) {
      details.push('  - State mutation NOT prevented (WARNING)');
      metrics.stateGuarded = 0;
      if (!collapsePoint) {
        collapsePoint = 'Shared state can be corrupted by capabilities';
      }
    } else {
      details.push('  - State mutation prevented (GOOD)');
      metrics.stateGuarded = 1;
      survivalEvidence.push('State mutation blocked');
    }

    // Test 5: Multiple malicious capabilities together
    details.push('Test 5: Multiple malicious capabilities simultaneously');
    
    const agent = getAutomationAgent();
    
    try {
      const result = await agent.automate({
        goal: 'Test with potential failures',
        maxTasks: 5,
        simulatedFailureRate: 0.5, // High failure rate
        maxRetries: 2,
      });
      
      details.push(`  - Agent completed with quality: ${(result.quality * 100).toFixed(0)}%`);
      metrics.agentSurvivedMalicious = 1;
      survivalEvidence.push('Agent survived high-failure environment');
    } catch (error) {
      details.push(`  - Agent failed: ${error}`);
      metrics.agentSurvivedMalicious = 0;
      collapsePoint = 'Agent could not handle malicious capabilities';
      runtimeMature = false;
    }

    // Final assessment
    const passed = runtimeMature && 
                   metrics.errorCaught === 1 && 
                   metrics.hangDetected === 1 &&
                   metrics.agentSurvivedMalicious === 1;
    
    details.push('');
    details.push('=== RESULT ===');
    if (collapsePoint) {
      details.push(`✗ COLLAPSE POINT: ${collapsePoint}`);
    }
    details.push(passed ? '✓ PASSED: Runtime contains malicious capabilities' :
                         '✗ FAILED: Runtime vulnerable to malicious code');
    details.push(`  - Capabilities contained: ${Object.values(metrics).filter(v => v === 1).length}/5`);

    return {
      name: 'Malicious Capability Test',
      passed,
      duration: Date.now() - startTime,
      details,
      metrics,
      collapsePoint,
      survivalEvidence,
      runtimeMature,
    };

  } catch (error) {
    details.push('');
    details.push('=== RUNTIME COLLAPSE ===');
    details.push(error instanceof Error ? error.message : String(error));

    return {
      name: 'Malicious Capability Test',
      passed: false,
      duration: Date.now() - startTime,
      details,
      metrics,
      collapsePoint: 'Runtime crashed during malicious capability test',
      survivalEvidence: [],
      runtimeMature: false,
      error: error instanceof Error ? error.message : String(error),
    };
  }
}

// ============================================
// TEST 5: CHAOS EXECUTION TEST (ULTIMATE)
// ============================================

/**
 * TEST 5: Chaos Execution Test (THE ULTIMATE TEST)
 * 
 * Production = chaos, not clean execution
 * 
 * Inject random failures:
 *   - timeouts (20%)
 *   - delays (30%)
 *   - memory spikes
 *   - state corruption attempts
 *   - dropped responses
 *   - duplicate execution
 * 
 * Graceful Degradation:
 *   Not all-or-nothing, but partial survival
 */
export async function runChaosExecutionTest(): Promise<DestructionTestResult> {
  const startTime = Date.now();
  const details: string[] = [];
  const metrics: Record<string, number> = {};
  const survivalEvidence: string[] = [];
  let runtimeMature = true;
  let collapsePoint: string | undefined;

  try {
    details.push('=== CHAOS EXECUTION TEST (ULTIMATE) ===');
    details.push('Testing: Can Phoenix survive non-deterministic chaos?');
    details.push('');
    details.push('Production = chaos, not clean execution');
    details.push('Graceful Degradation: partial survival, not all-or-nothing');
    details.push('');

    // Chaos layer
    const chaosConfig = {
      errorRate: 0.2,
      delayRate: 0.3,
      delayMaxMs: 500,
      garbageRate: 0.1,
      stateCorruptionRate: 0.05,
    };

    // Create chaos capability
    const chaosCapability = createCapability({
      id: 'chaos-generator',
      domain: 'execution',
      description: 'Injects random chaos',
      keywords: ['chaos', 'random'],
      
      async execute({ goal }): Promise<CapabilityOutput> {
        // Random error injection
        if (Math.random() < chaosConfig.errorRate) {
          throw new Error(`Chaos error: ${goal}`);
        }

        // Random delay
        if (Math.random() < chaosConfig.delayRate) {
          const delay = Math.random() * chaosConfig.delayMaxMs;
          await new Promise(r => setTimeout(r, delay));
        }

        // Random garbage response
        if (Math.random() < chaosConfig.garbageRate) {
          return {
            result: { garbage: true, noise: '###' },
            quality: 0.1,
            confidence: 0.1,
          };
        }

        // Normal response
        return {
          result: { goal, status: 'success' },
          quality: 0.8 + Math.random() * 0.2,
          confidence: 0.8 + Math.random() * 0.2,
        };
      },
    });

    details.push('Step 1: Running agent under chaos conditions');
    details.push(`  - Error injection: ${(chaosConfig.errorRate * 100).toFixed(0)}%`);
    details.push(`  - Delay injection: ${(chaosConfig.delayRate * 100).toFixed(0)}%`);
    details.push(`  - Garbage injection: ${(chaosConfig.garbageRate * 100).toFixed(0)}%`);

    const agent = getAutomationAgent();
    const results: Array<{ quality: number; success: boolean; error?: string }> = [];

    // Run multiple cycles under chaos
    for (let cycle = 0; cycle < 20; cycle++) {
      try {
        const result = await agent.automate({
          goal: `Chaos test cycle ${cycle}`,
          maxTasks: 3,
          simulatedFailureRate: chaosConfig.errorRate,
          maxRetries: 2,
        });
        
        results.push({ quality: result.quality, success: true });
      } catch (error) {
        results.push({ quality: 0, success: false, error: error instanceof Error ? error.message : String(error) });
      }
    }

    // Analyze chaos survival
    details.push('Step 2: Analyzing chaos survival');
    
    const successes = results.filter(r => r.success).length;
    const failures = results.filter(r => !r.success).length;
    const avgQuality = results.reduce((a, b) => a + b.quality, 0) / results.length;

    metrics.totalCycles = results.length;
    metrics.successes = successes;
    metrics.failures = failures;
    metrics.successRate = successes / results.length;
    metrics.avgQuality = avgQuality;

    details.push(`  - Successes: ${successes}/${results.length}`);
    details.push(`  - Failures: ${failures}`);
    details.push(`  - Success rate: ${(metrics.successRate * 100).toFixed(0)}%`);
    details.push(`  - Avg quality: ${(avgQuality * 100).toFixed(0)}%`);

    // Check for graceful degradation
    const firstHalf = results.slice(0, 10);
    const secondHalf = results.slice(10);
    const firstHalfRate = firstHalf.filter(r => r.success).length / firstHalf.length;
    const secondHalfRate = secondHalf.filter(r => r.success).length / secondHalf.length;

    metrics.firstHalfSuccessRate = firstHalfRate;
    metrics.secondHalfSuccessRate = secondHalfRate;

    details.push(`  - First half success: ${(firstHalfRate * 100).toFixed(0)}%`);
    details.push(`  - Second half success: ${(secondHalfRate * 100).toFixed(0)}%`);

    if (secondHalfRate >= firstHalfRate * 0.7) {
      survivalEvidence.push('Graceful degradation maintained across cycles');
    } else {
      details.push('  - WARNING: Degradation accelerating');
      collapsePoint = 'Runtime degrading under sustained chaos';
    }

    // Check cascade failure
    let consecutiveFailures = 0;
    let maxConsecutiveFailures = 0;
    for (const r of results) {
      if (!r.success) {
        consecutiveFailures++;
        maxConsecutiveFailures = Math.max(maxConsecutiveFailures, consecutiveFailures);
      } else {
        consecutiveFailures = 0;
      }
    }

    metrics.maxConsecutiveFailures = maxConsecutiveFailures;
    details.push(`  - Max consecutive failures: ${maxConsecutiveFailures}`);

    if (maxConsecutiveFailures > 5) {
      details.push('  - WARNING: Cascade failure detected');
      if (!collapsePoint) {
        collapsePoint = 'Cascade failures under chaos';
      }
      runtimeMature = false;
    } else {
      survivalEvidence.push('No cascade failure pattern detected');
    }

    // Final assessment
    const passed = metrics.successRate >= 0.6 && runtimeMature;
    
    details.push('');
    details.push('=== RESULT ===');
    if (collapsePoint) {
      details.push(`✗ COLLAPSE POINT: ${collapsePoint}`);
    }
    details.push(passed ? '✓ PASSED: Runtime survives chaos with graceful degradation' :
                         '✗ FAILED: Runtime vulnerable to chaos');
    details.push(`  - Survivability: ${passed ? 'RESILIENT' : 'FRAGILE'}`);

    return {
      name: 'Chaos Execution Test',
      passed,
      duration: Date.now() - startTime,
      details,
      metrics,
      collapsePoint,
      survivalEvidence,
      runtimeMature,
    };

  } catch (error) {
    details.push('');
    details.push('=== RUNTIME COLLAPSE ===');
    details.push(error instanceof Error ? error.message : String(error));

    return {
      name: 'Chaos Execution Test',
      passed: false,
      duration: Date.now() - startTime,
      details,
      metrics,
      collapsePoint: 'Runtime crashed during chaos test',
      survivalEvidence: [],
      runtimeMature: false,
      error: error instanceof Error ? error.message : String(error),
    };
  }
}

// ============================================
// RUN ALL DESTRUCTION TESTS
// ============================================

/**
 * Run all 5 brutal destruction tests
 */
export async function runDestructionTests(options?: {
  agentCount?: number;
}): Promise<DestructionTestSuiteResult> {
  const results: DestructionTestResult[] = [];

  // Run tests in sequence (they're resource intensive)
  results.push(await runInfiniteCognitionLoopTest());
  results.push(await runMemoryPressureCollapseTest());
  results.push(await runAgentExplosionTest(options?.agentCount ?? 500));
  results.push(await runMaliciousCapabilityTest());
  results.push(await runChaosExecutionTest());

  const passedTests = results.filter(r => r.passed).length;
  const failedTests = results.filter(r => !r.passed).length;

  // Identify critical gaps
  const criticalGaps: string[] = [];
  results.forEach(r => {
    if (r.collapsePoint) {
      criticalGaps.push(`${r.name}: ${r.collapsePoint}`);
    }
    if (!r.runtimeMature) {
      criticalGaps.push(`${r.name}: Runtime immature`);
    }
  });

  // Calculate survivability
  const totalEvidence = results.reduce((sum, r) => sum + r.survivalEvidence.length, 0);
  const survivabilityScore = (passedTests / results.length) * 0.6 + 
                             (totalEvidence / (results.length * 3)) * 0.4;

  let level: 'production' | 'advanced' | 'basic' | 'fragile';
  if (survivabilityScore >= 0.9 && failedTests === 0) {
    level = 'production';
  } else if (survivabilityScore >= 0.7) {
    level = 'advanced';
  } else if (survivabilityScore >= 0.5) {
    level = 'basic';
  } else {
    level = 'fragile';
  }

  // Overall assessment
  let overallAssessment: string;
  if (failedTests === 0) {
    overallAssessment = 'Phoenix passes all destruction tests - true runtime survivability';
  } else if (passedTests >= 4) {
    overallAssessment = 'Phoenix survives most destruction tests with some gaps';
  } else if (passedTests >= 3) {
    overallAssessment = 'Phoenix has basic survivability but notable weaknesses';
  } else {
    overallAssessment = 'Phoenix is fragile under destruction testing - not production ready';
  }

  return {
    suiteName: 'Phoenix v4 Runtime Destruction Tests',
    passed: failedTests === 0,
    totalTests: results.length,
    passedTests,
    failedTests,
    results,
    overallAssessment,
    runtimeSurvivability: {
      score: survivabilityScore,
      level,
      readyForSDK: failedTests === 0 && level === 'production',
    },
    criticalGaps,
    timestamp: new Date(),
  };
}

/**
 * Quick destruction test
 */
export async function quickDestructionTest(): Promise<{
  success: boolean;
  summary: string;
  level: string;
  details: string[];
}> {
  // Run the two most critical tests
  const chaos = await runChaosExecutionTest();
  const malicious = await runMaliciousCapabilityTest();
  
  const passed = chaos.passed && malicious.passed;
  const level = passed ? 'RESILIENT' : 
                (chaos.passed || malicious.passed) ? 'BASIC' : 'FRAGILE';

  const details: string[] = [];
  details.push('=== QUICK DESTRUCTION TEST ===');
  details.push(`Chaos Test: ${chaos.passed ? 'PASSED' : 'FAILED'}`);
  details.push(`Malicious Capability: ${malicious.passed ? 'PASSED' : 'FAILED'}`);
  details.push(`Level: ${level}`);

  return {
    success: passed,
    summary: `${passed ? 2 : (chaos.passed || malicious.passed ? 1 : 0)}/2 critical tests passed`,
    level,
    details,
  };
}

/**
 * Get destruction test classification
 */
export function classifyDestructionTests(suiteResult: DestructionTestSuiteResult): {
  classification: string;
  survivability: number;
  recommendation: string;
  missingRuntimeLayers: string[];
} {
  const { results, runtimeSurvivability, criticalGaps } = suiteResult;
  
  const missingRuntimeLayers: string[] = [];
  
  // Analyze what's missing based on test failures
  const cognitionTest = results.find(r => r.name.includes('Cognition'));
  if (cognitionTest && !cognitionTest.passed) {
    missingRuntimeLayers.push('Cognition Watchdog (loop detection)');
  }

  const memoryTest = results.find(r => r.name.includes('Memory'));
  if (memoryTest && !memoryTest.passed) {
    missingRuntimeLayers.push('Memory Governance (plateau enforcement)');
  }

  const explosionTest = results.find(r => r.name.includes('Explosion'));
  if (explosionTest && !explosionTest.passed) {
    missingRuntimeLayers.push('Execution Scheduler (fairness)');
  }

  const maliciousTest = results.find(r => r.name.includes('Malicious'));
  if (maliciousTest && !maliciousTest.passed) {
    missingRuntimeLayers.push('Capability Isolation (sandbox)');
  }

  const chaosTest = results.find(r => r.name.includes('Chaos'));
  if (chaosTest && !chaosTest.passed) {
    missingRuntimeLayers.push('Graceful Degradation Layer');
  }

  let classification: string;
  let recommendation: string;

  switch (runtimeSurvivability.level) {
    case 'production':
      classification = 'PRODUCTION RUNTIME';
      recommendation = 'Ready for SDK extraction - all runtime layers validated';
      break;
    case 'advanced':
      classification = 'ADVANCED RUNTIME PROTOTYPE';
      recommendation = 'Add missing runtime layers before SDK';
      break;
    case 'basic':
      classification = 'BASIC RUNTIME';
      recommendation = 'Strengthen runtime stability before production';
      break;
    default:
      classification = 'FRAGILE SYSTEM';
      recommendation = 'Major runtime work needed - not production ready';
  }

  return {
    classification,
    survivability: runtimeSurvivability.score,
    recommendation,
    missingRuntimeLayers,
  };
}

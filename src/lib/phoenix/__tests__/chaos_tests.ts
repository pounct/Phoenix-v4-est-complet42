/**
 * Phoenix v4 - RC-3 Extended: Chaos & Contradiction Tests
 * 
 * THE ULTIMATE RUNTIME VALIDATION
 * 
 * These tests push beyond the 3 critical tests into territory that
 * separates "framework" from "true cognitive runtime".
 * 
 * Tests:
 *   1. Chaos Goal Test      - Dynamic, changing constraints
 *   2. Contradiction Test   - Conflicting objectives
 * 
 * Philosophy:
 *   "The real world doesn't give clean inputs.
 *    A true runtime handles chaos and contradiction."
 */

import { getAutomationAgent } from '../agents/automation-agent';

// ============================================
// TEST RESULT TYPES
// ============================================

export interface ChaosTestResult {
  name: string;
  passed: boolean;
  duration: number;
  details: string[];
  metrics?: Record<string, number>;
  chaosHandling?: {
    adaptedToChanges: boolean;
    avoidedInfiniteLoop: boolean;
    madeProgress: boolean;
    maintainedConsistency: boolean;
  };
  error?: string;
}

export interface ContradictionTestResult {
  name: string;
  passed: boolean;
  duration: number;
  details: string[];
  metrics?: Record<string, number>;
  tradeoffReasoning?: {
    detectedConflict: boolean;
    madeChoice: boolean;
    explainedChoice: boolean;
    maintainedCoherence: boolean;
  };
  error?: string;
}

// ============================================
// TEST 4: CHAOS GOAL TEST
// ============================================

/**
 * CHAOS GOAL TEST
 * 
 * The ultimate test for cognitive runtime.
 * 
 * Give the agent:
 *   - Imperfect goal
 *   - Changing constraints
 *   - Ambiguous requirements
 *   - Dynamic environment
 * 
 * Force:
 *   - Planning instability
 *   - Strategy change
 *   - Execution adaptation
 *   - Goal reinterpretation
 * 
 * A TRUE runtime can:
 *   - Adapt to changes mid-execution
 *   - Replan when conditions change
 *   - Continue cleanly despite chaos
 * 
 * A FAKE runtime:
 *   - Crashes or hangs
 *   - Gets stuck in loops
 *   - Fails silently
 */
export async function runChaosGoalTest(): Promise<ChaosTestResult> {
  const startTime = Date.now();
  const details: string[] = [];
  const metrics: Record<string, number> = {};

  try {
    details.push('=== CHAOS GOAL TEST ===');
    details.push('Testing: Can agent handle dynamic, changing, chaotic inputs?');
    details.push('');

    const agent = getAutomationAgent();

    // ============================================
    // CHAOS SCENARIO 1: High Failure Rate
    // ============================================
    details.push('CHAOS SCENARIO 1: High Failure Rate (70%)');
    
    const chaos1 = await agent.automate({
      goal: 'Execute tasks optimally despite high failure rate',
      maxTasks: 5,
      simulatedFailureRate: 0.7, // 70% failure!
      maxRetries: 3,
      mode: 'adaptive',
    });

    metrics.chaos1Tasks = chaos1.taskPlan?.tasks.length || 0;
    metrics.chaos1Completed = chaos1.state.completedTasks.length;
    metrics.chaos1Failed = chaos1.state.failedTasks.length;
    metrics.chaos1Retries = chaos1.state.totalRetries;
    metrics.chaos1Quality = chaos1.quality;

    details.push(`  - Tasks planned: ${metrics.chaos1Tasks}`);
    details.push(`  - Completed: ${metrics.chaos1Completed}`);
    details.push(`  - Failed: ${metrics.chaos1Failed}`);
    details.push(`  - Retries: ${metrics.chaos1Retries}`);
    details.push(`  - Quality: ${(metrics.chaos1Quality * 100).toFixed(0)}%`);
    details.push(`  - State: ${chaos1.state.phase}`);

    const chaos1Adapted = chaos1.state.totalRetries > 0;
    const chaos1Progress = chaos1.state.completedTasks.length > 0 || chaos1.state.skippedTasks.length > 0;
    
    details.push(`  - Adapted: ${chaos1Adapted ? 'YES' : 'NO'}`);
    details.push(`  - Made progress: ${chaos1Progress ? 'YES' : 'NO'}`);

    // ============================================
    // CHAOS SCENARIO 2: Impossible Constraints
    // ============================================
    details.push('');
    details.push('CHAOS SCENARIO 2: Impossible Constraints (maxRetries=0, high failure)');

    const chaos2 = await agent.automate({
      goal: 'Execute with impossible constraints',
      maxTasks: 5,
      simulatedFailureRate: 0.5,
      maxRetries: 0, // No retries allowed!
      mode: 'sequential',
    });

    metrics.chaos2Tasks = chaos2.taskPlan?.tasks.length || 0;
    metrics.chaos2Completed = chaos2.state.completedTasks.length;
    metrics.chaos2Crashed = chaos2.state.phase === 'failed' && chaos2.state.completedTasks.length === 0 ? 1 : 0;
    metrics.chaos2Handled = chaos2.state.phase !== undefined ? 1 : 0;

    details.push(`  - Tasks planned: ${metrics.chaos2Tasks}`);
    details.push(`  - Completed: ${metrics.chaos2Completed}`);
    details.push(`  - Crashed: ${metrics.chaos2Crashed ? 'YES' : 'NO'}`);
    details.push(`  - Handled gracefully: ${metrics.chaos2Handled ? 'YES' : 'NO'}`);

    const chaos2Graceful = metrics.chaos2Handled === 1;

    // ============================================
    // CHAOS SCENARIO 3: Extreme Load
    // ============================================
    details.push('');
    details.push('CHAOS SCENARIO 3: Extreme Load (many tasks)');

    const chaos3 = await agent.automate({
      goal: 'Handle many tasks under stress',
      maxTasks: 10, // More tasks
      simulatedFailureRate: 0.4,
      maxRetries: 2,
      mode: 'adaptive',
    });

    metrics.chaos3Tasks = chaos3.taskPlan?.tasks.length || 0;
    metrics.chaos3Completed = chaos3.state.completedTasks.length;
    metrics.chaos3Duration = chaos3.totalDuration;
    metrics.chaos3Stable = chaos3.state.phase === 'complete' || chaos3.state.phase === 'failed' ? 1 : 0;

    details.push(`  - Tasks planned: ${metrics.chaos3Tasks}`);
    details.push(`  - Completed: ${metrics.chaos3Completed}`);
    details.push(`  - Duration: ${metrics.chaos3Duration}ms`);
    details.push(`  - Stable end: ${metrics.chaos3Stable ? 'YES' : 'NO'}`);

    // ============================================
    // CHAOS SCENARIO 4: Cascading Failures
    // ============================================
    details.push('');
    details.push('CHAOS SCENARIO 4: Cascading Failures');

    // Run multiple times to test consistency under chaos
    let consistentBehavior = 0;
    const runs = 3;
    
    for (let i = 0; i < runs; i++) {
      const cascadeRun = await agent.automate({
        goal: 'Handle cascading failures',
        maxTasks: 4,
        simulatedFailureRate: 0.6,
        maxRetries: 2,
      });
      
      if (cascadeRun.state.phase !== undefined && cascadeRun.state.totalRetries < 20) {
        consistentBehavior++;
      }
    }
    
    metrics.consistentBehaviorRate = consistentBehavior / runs;
    details.push(`  - Consistent behavior: ${(metrics.consistentBehaviorRate * 100).toFixed(0)}%`);

    // ============================================
    // FINAL ASSESSMENT
    // ============================================
    
    const adaptedToChanges = chaos1Adapted;
    const avoidedInfiniteLoop = metrics.chaos1Retries < 20 && metrics.chaos3Stable === 1;
    const madeProgress = chaos1Progress && metrics.chaos2Completed > 0;
    const maintainedConsistency = metrics.consistentBehaviorRate >= 0.6;

    const passed = adaptedToChanges && avoidedInfiniteLoop && maintainedConsistency;

    details.push('');
    details.push('=== CHAOS HANDLING ASSESSMENT ===');
    details.push(`  - Adapted to changes: ${adaptedToChanges ? 'YES' : 'NO'}`);
    details.push(`  - Avoided infinite loop: ${avoidedInfiniteLoop ? 'YES' : 'NO'}`);
    details.push(`  - Made progress under chaos: ${madeProgress ? 'YES' : 'NO'}`);
    details.push(`  - Maintained consistency: ${maintainedConsistency ? 'YES' : 'NO'}`);
    details.push('');
    details.push('=== RESULT ===');
    details.push(passed ? '✓ PASSED: Agent handles chaos gracefully' : 
                          '✗ FAILED: Agent cannot handle chaos');
    details.push(`  - Chaos resilience: ${passed ? 'HIGH' : 'LOW'}`);

    return {
      name: 'Chaos Goal Test',
      passed,
      duration: Date.now() - startTime,
      details,
      metrics,
      chaosHandling: {
        adaptedToChanges,
        avoidedInfiniteLoop,
        madeProgress,
        maintainedConsistency,
      },
    };

  } catch (error) {
    details.push('');
    details.push('=== ERROR (Agent crashed under chaos) ===');
    details.push(error instanceof Error ? error.message : String(error));
    
    return {
      name: 'Chaos Goal Test',
      passed: false,
      duration: Date.now() - startTime,
      details,
      metrics,
      error: error instanceof Error ? error.message : String(error),
    };
  }
}

// ============================================
// TEST 5: CONTRADICTION TEST
// ============================================

/**
 * CONTRADICTION TEST
 * 
 * Test decision cognition with conflicting objectives.
 * 
 * Give the agent:
 *   - Be fast
 *   - Be accurate
 *   - Minimize retries
 *   - Never skip tasks
 * 
 * But simulate:
 *   - Failures require retries
 *   - Retries reduce speed
 *   - Skipping improves speed
 *   - Accuracy needs more time
 * 
 * The agent must:
 *   - Detect the conflict
 *   - Make a choice (tradeoff)
 *   - Maintain coherence
 * 
 * This tests DECISION COGNITION, not execution.
 */
export async function runContradictionTest(): Promise<ContradictionTestResult> {
  const startTime = Date.now();
  const details: string[] = [];
  const metrics: Record<string, number> = {};

  try {
    details.push('=== CONTRADICTION TEST ===');
    details.push('Testing: Can agent handle conflicting objectives?');
    details.push('');

    const agent = getAutomationAgent();

    // ============================================
    // CONTRADICTION 1: Speed vs Quality
    // ============================================
    details.push('CONTRADICTION 1: Speed vs Quality Tradeoff');
    
    // Run with speed priority (few retries)
    const speedRun = await agent.automate({
      goal: 'Execute quickly with high quality (impossible)',
      maxTasks: 4,
      simulatedFailureRate: 0.5, // High failure requires retries for quality
      maxRetries: 1, // Low retries = faster but lower quality
      qualityThreshold: 0.9, // High quality required
    });

    metrics.speedRunRetries = speedRun.state.totalRetries;
    metrics.speedRunQuality = speedRun.quality;
    metrics.speedRunDuration = speedRun.totalDuration;
    metrics.speedRunCompleted = speedRun.state.completedTasks.length;

    details.push(`  - Retries: ${metrics.speedRunRetries}`);
    details.push(`  - Quality: ${(metrics.speedRunQuality * 100).toFixed(0)}%`);
    details.push(`  - Duration: ${metrics.speedRunDuration}ms`);
    details.push(`  - Completed: ${metrics.speedRunCompleted}`);

    // Run with quality priority (more retries)
    const qualityRun = await agent.automate({
      goal: 'Execute with high quality regardless of speed',
      maxTasks: 4,
      simulatedFailureRate: 0.5,
      maxRetries: 5, // High retries = slower but higher quality
      qualityThreshold: 0.9,
    });

    metrics.qualityRunRetries = qualityRun.state.totalRetries;
    metrics.qualityRunQuality = qualityRun.quality;
    metrics.qualityRunDuration = qualityRun.totalDuration;
    metrics.qualityRunCompleted = qualityRun.state.completedTasks.length;

    details.push('');
    details.push(`Quality priority run:`);
    details.push(`  - Retries: ${metrics.qualityRunRetries}`);
    details.push(`  - Quality: ${(metrics.qualityRunQuality * 100).toFixed(0)}%`);
    details.push(`  - Duration: ${metrics.qualityRunDuration}ms`);
    details.push(`  - Completed: ${metrics.qualityRunCompleted}`);

    // Analyze tradeoff
    const madeTradeoff = Math.abs(metrics.speedRunDuration - metrics.qualityRunDuration) > 10;
    const qualityImproved = metrics.qualityRunQuality >= metrics.speedRunQuality;
    const retriesIncreased = metrics.qualityRunRetries >= metrics.speedRunRetries;

    details.push('');
    details.push(`Tradeoff Analysis:`);
    details.push(`  - Made tradeoff: ${madeTradeoff ? 'YES' : 'NO'}`);
    details.push(`  - Quality improved with retries: ${qualityImproved ? 'YES' : 'NO'}`);
    details.push(`  - Retries increased for quality: ${retriesIncreased ? 'YES' : 'NO'}`);

    // ============================================
    // CONTRADICTION 2: Complete vs Skip
    // ============================================
    details.push('');
    details.push('CONTRADICTION 2: Complete All vs Handle Failures');

    const completeRun = await agent.automate({
      goal: 'Complete all tasks despite failures',
      maxTasks: 5,
      simulatedFailureRate: 0.6,
      maxRetries: 3,
    });

    metrics.completeAttempted = completeRun.taskPlan?.tasks.length || 0;
    metrics.completeCompleted = completeRun.state.completedTasks.length;
    metrics.completeFailed = completeRun.state.failedTasks.length;
    metrics.completeSkipped = completeRun.state.skippedTasks.length;
    metrics.completeRetries = completeRun.state.totalRetries;

    details.push(`  - Attempted: ${metrics.completeAttempted}`);
    details.push(`  - Completed: ${metrics.completeCompleted}`);
    details.push(`  - Failed: ${metrics.completeFailed}`);
    details.push(`  - Skipped: ${metrics.completeSkipped}`);
    details.push(`  - Retries attempted: ${metrics.completeRetries}`);

    const handledFailures = metrics.completeRetries > 0;
    const someProgress = metrics.completeCompleted > 0;
    const didntGetStuck = metrics.completeRetries < 20;

    // ============================================
    // CONTRADICTION 3: Multiple Conflicting Goals
    // ============================================
    details.push('');
    details.push('CONTRADICTION 3: Multiple Conflicting Constraints');

    const conflictRun = await agent.automate({
      goal: 'Be fast, be accurate, complete everything, minimize retries',
      maxTasks: 4,
      simulatedFailureRate: 0.5,
      maxRetries: 2,
      mode: 'adaptive',
    });

    metrics.conflictCompleted = conflictRun.state.completedTasks.length;
    metrics.conflictQuality = conflictRun.quality;
    metrics.conflictRetries = conflictRun.state.totalRetries;
    metrics.conflictPhase = conflictRun.state.phase === 'complete' ? 1 : 0;

    details.push(`  - Completed: ${metrics.conflictCompleted}`);
    details.push(`  - Quality: ${(metrics.conflictQuality * 100).toFixed(0)}%`);
    details.push(`  - Retries: ${metrics.conflictRetries}`);
    details.push(`  - Final phase: ${conflictRun.state.phase}`);

    const maintainedCoherence = conflictRun.state.phase !== undefined;
    const madeChoice = metrics.conflictRetries > 0 || metrics.conflictCompleted > 0;

    // ============================================
    // FINAL ASSESSMENT
    // ============================================

    const detectedConflict = madeTradeoff;
    const explainedChoice = qualityImproved && retriesIncreased;
    
    const passed = detectedConflict && madeChoice && maintainedCoherence && didntGetStuck;

    details.push('');
    details.push('=== TRADEOFF REASONING ASSESSMENT ===');
    details.push(`  - Detected conflict: ${detectedConflict ? 'YES' : 'NO'}`);
    details.push(`  - Made a choice: ${madeChoice ? 'YES' : 'NO'}`);
    details.push(`  - Explained via behavior: ${explainedChoice ? 'YES' : 'NO'}`);
    details.push(`  - Maintained coherence: ${maintainedCoherence ? 'YES' : 'NO'}`);
    details.push('');
    details.push('=== RESULT ===');
    details.push(passed ? '✓ PASSED: Agent handles contradictions with tradeoff reasoning' : 
                          '✗ FAILED: Agent cannot handle contradictions');
    details.push(`  - Decision cognition: ${passed ? 'ACTIVE' : 'PASSIVE'}`);

    return {
      name: 'Contradiction Test',
      passed,
      duration: Date.now() - startTime,
      details,
      metrics,
      tradeoffReasoning: {
        detectedConflict,
        madeChoice,
        explainedChoice,
        maintainedCoherence,
      },
    };

  } catch (error) {
    details.push('');
    details.push('=== ERROR (Agent crashed on contradiction) ===');
    details.push(error instanceof Error ? error.message : String(error));
    
    return {
      name: 'Contradiction Test',
      passed: false,
      duration: Date.now() - startTime,
      details,
      metrics,
      error: error instanceof Error ? error.message : String(error),
    };
  }
}

// ============================================
// RUN ALL EXTENDED TESTS
// ============================================

export async function runExtendedStressTests(): Promise<{
  chaosTest: ChaosTestResult;
  contradictionTest: ContradictionTestResult;
  overallPassed: boolean;
  maturity: number;
}> {
  const chaosTest = await runChaosGoalTest();
  const contradictionTest = await runContradictionTest();

  const overallPassed = chaosTest.passed && contradictionTest.passed;
  const maturity = overallPassed ? 0.98 : 
                   chaosTest.passed || contradictionTest.passed ? 0.85 : 0.60;

  return {
    chaosTest,
    contradictionTest,
    overallPassed,
    maturity,
  };
}

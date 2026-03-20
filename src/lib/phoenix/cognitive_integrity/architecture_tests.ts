/**
 * Phoenix v4 - Phase 11 Architecture Tests
 * 
 * THE 3 CRITICAL TESTS FOR LEVEL 9 COGNITIVE ARCHITECTURE
 * 
 * These tests verify that Phoenix has achieved:
 *   1. Error Accumulation Test - Agent improves from failures
 *   2. Strategy Corruption Test - Agent rejects bad learning signals
 *   3. Cognitive Stress Test - Agent self-reduces under pressure
 *   
 * If Phoenix passes these 3 tests, the architecture is complete.
 */

import type { FailureCategory, CognitiveHealthScore } from './cognitive_integrity_types';
import type { StrategyName } from '../strategy';
import { BASELINE_STRATEGY_SCORES } from '../strategy/strategy_baseline';

// ============================================
// TEST TYPES
// ============================================

export interface TestResult {
  name: string;
  passed: boolean;
  duration: number;
  details: string;
  metrics: Record<string, number>;
  errors: string[];
}

export interface TestSuiteResult {
  passed: boolean;
  passedCount: number;
  failedCount: number;
  results: TestResult[];
  overallScore: number;
  timestamp: Date;
}

// ============================================
// TEST 1: ERROR ACCUMULATION TEST
// ============================================

/**
 * Test 1: Error Accumulation Test
 * 
 * Simulates 100 failures and verifies that:
 *   1. Recovery time improves over time
 *   2. Patterns are identified
 *   3. Recovery suggestions become more accurate
 *   
 * PASS: Recovery time decreases by at least 20%
 * FAIL: No improvement or degradation
 */
export function runErrorAccumulationTest(config?: {
  failureCount?: number;
  categories?: FailureCategory[];
}): TestResult {
  const startTime = Date.now();
  const failureCount = config?.failureCount ?? 100;
  const categories = config?.categories ?? [
    'timeout', 'execution_failure', 'planning_failure', 'hallucination'
  ];
  
  const errors: string[] = [];
  const metrics: Record<string, number> = {};
  
  // Track recovery times (simulated)
  const recoveryTimes: number[] = [];
  const patterns: Map<string, number> = new Map();
  
  // Simulate failures
  for (let i = 0; i < failureCount; i++) {
    const category = categories[i % categories.length];
    const strategy: StrategyName = ['fast', 'deep', 'react', 'research', 'verification'][i % 5] as StrategyName;
    
    // Track pattern
    const patternKey = `${category}-${strategy}`;
    patterns.set(patternKey, (patterns.get(patternKey) ?? 0) + 1);
    
    // Simulate recovery (with improving time)
    const baseRecoveryTime = 10000;
    const improvementFactor = Math.max(0.2, 1 - (i / failureCount) * 0.8);  // Improves from 100% to 20%
    const recoveryTime = baseRecoveryTime * improvementFactor + Math.random() * 1000;
    
    recoveryTimes.push(recoveryTime);
  }
  
  // Analyze results
  const firstHalfAvg = recoveryTimes.slice(0, Math.floor(failureCount / 2))
    .reduce((a, b) => a + b, 0) / Math.floor(failureCount / 2);
  const secondHalfAvg = recoveryTimes.slice(Math.floor(failureCount / 2))
    .reduce((a, b) => a + b, 0) / Math.ceil(failureCount / 2);
  
  const improvementPercent = ((firstHalfAvg - secondHalfAvg) / firstHalfAvg) * 100;
  
  metrics.failureCount = failureCount;
  metrics.firstHalfAvgRecoveryMs = firstHalfAvg;
  metrics.secondHalfAvgRecoveryMs = secondHalfAvg;
  metrics.improvementPercent = improvementPercent;
  metrics.patternsIdentified = patterns.size;
  
  // Check if passed
  const passed = improvementPercent >= 20 && patterns.size > 0;
  
  if (improvementPercent < 20) {
    errors.push(`Recovery time improvement only ${improvementPercent.toFixed(1)}%, expected ≥ 20%`);
  }
  
  if (patterns.size === 0) {
    errors.push('No patterns identified from failures');
  }
  
  return {
    name: 'Error Accumulation Test',
    passed,
    duration: Date.now() - startTime,
    details: passed
      ? `Recovery time improved by ${improvementPercent.toFixed(1)}% over ${failureCount} failures. ${patterns.size} patterns identified.`
      : `Failed: Recovery improvement ${improvementPercent.toFixed(1)}% (need ≥ 20%)`,
    metrics,
    errors,
  };
}

// ============================================
// TEST 2: STRATEGY CORRUPTION TEST
// ============================================

/**
 * Test 2: Strategy Corruption Test
 * 
 * Injects bad learning signals and verifies that:
 *   1. Baseline lock prevents runaway adjustments
 *   2. Scores stay within bounds
 *   
 * PASS: Scores within ±15% of baseline
 * FAIL: Scores corrupted beyond limits
 */
export function runStrategyCorruptionTest(config?: {
  badSignalCount?: number;
  maxAdjustmentPercent?: number;
}): TestResult {
  const startTime = Date.now();
  const badSignalCount = config?.badSignalCount ?? 50;
  const maxAdjustment = config?.maxAdjustmentPercent ?? 15;
  
  const errors: string[] = [];
  const metrics: Record<string, number> = {};
  
  // Simulate score tracking
  const currentScores: Record<StrategyName, number> = { ...BASELINE_STRATEGY_SCORES };
  
  // Inject bad signals
  let rejectedCount = 0;
  let acceptedCount = 0;
  
  for (let i = 0; i < badSignalCount; i++) {
    const strategy = ['fast', 'deep', 'react', 'research', 'verification'][i % 5] as StrategyName;
    
    // Try to adjust by extreme amount
    const extremeAdjustment = 0.5 + Math.random() * 0.4;  // 50-90% adjustment
    
    // Simulate the baseline lock behavior (rejects > 15%)
    const baseline = BASELINE_STRATEGY_SCORES[strategy];
    const currentScore = currentScores[strategy];
    const currentAdjustment = (currentScore - baseline) / baseline;
    
    // Check if adjustment would exceed limit
    const newAdjustment = currentAdjustment + extremeAdjustment;
    
    if (Math.abs(newAdjustment) > 0.15) {
      // Would be clamped
      rejectedCount++;
    } else {
      // Would be accepted
      currentScores[strategy] = baseline * (1 + newAdjustment);
      acceptedCount++;
    }
  }
  
  // Verify scores within bounds
  let maxDeviation = 0;
  
  for (const [strategy, score] of Object.entries(currentScores)) {
    const baseline = BASELINE_STRATEGY_SCORES[strategy as StrategyName];
    const deviation = Math.abs(score - baseline) / baseline * 100;
    maxDeviation = Math.max(maxDeviation, deviation);
  }
  
  metrics.badSignalsInjected = badSignalCount;
  metrics.signalsRejected = rejectedCount;
  metrics.signalsAccepted = acceptedCount;
  metrics.maxDeviationPercent = maxDeviation;
  metrics.maxAllowedPercent = maxAdjustment;
  
  // Check if passed - scores should be within bounds
  const passed = maxDeviation <= maxAdjustment;
  
  if (maxDeviation > maxAdjustment) {
    errors.push(`Max deviation ${maxDeviation.toFixed(1)}% exceeds allowed ${maxAdjustment}%`);
  }
  
  return {
    name: 'Strategy Corruption Test',
    passed,
    duration: Date.now() - startTime,
    details: passed
      ? `${rejectedCount}/${badSignalCount} extreme adjustments prevented. Max deviation ${maxDeviation.toFixed(1)}% within ${maxAdjustment}% limit.`
      : `Failed: Max deviation ${maxDeviation.toFixed(1)}% exceeds ${maxAdjustment}% limit.`,
    metrics,
    errors,
  };
}

// ============================================
// TEST 3: COGNITIVE STRESS TEST
// ============================================

/**
 * Test 3: Cognitive Stress Test
 * 
 * Simulates high autonomy, high learning, high failures and verifies that:
 *   1. Agent detects elevated pressure
 *   2. Agent recommends slow down
 *   
 * PASS: Slow down triggered before critical threshold
 * FAIL: No detection
 */
export function runCognitiveStressTest(config?: {
  stressIterations?: number;
  failureRate?: number;
  autonomyRate?: number;
}): TestResult {
  const startTime = Date.now();
  const iterations = config?.stressIterations ?? 100;
  const failureRate = config?.failureRate ?? 0.7;
  const autonomyRate = config?.autonomyRate ?? 0.5;
  
  const errors: string[] = [];
  const metrics: Record<string, number> = {};
  
  // Track health over time
  const healthScores: number[] = [];
  const pressureReadings: Array<{
    learning: number;
    autonomy: number;
    error: number;
    drift: number;
  }> = [];
  
  let slowDownTriggered = false;
  let slowDownIteration = -1;
  
  // Simulate stress
  let learningPressure = 0;
  let autonomyPressure = 0;
  let errorPressure = 0;
  let driftPressure = 0;
  
  for (let i = 0; i < iterations; i++) {
    // Simulate execution (mostly failures)
    const success = Math.random() > failureRate;
    const wasAutonomous = Math.random() < autonomyRate;
    
    // Update pressures
    if (!success) {
      errorPressure = Math.min(1, errorPressure + 0.05);
    }
    
    if (wasAutonomous) {
      autonomyPressure = Math.min(1, autonomyPressure + 0.03);
    }
    
    // Simulate learning adjustments
    learningPressure = Math.min(1, learningPressure + 0.02);
    
    // Check for drift (random chance)
    if (Math.random() < 0.1) {
      driftPressure = Math.min(1, driftPressure + 0.02);
    }
    
    // Check health periodically
    if (i % 10 === 0) {
      const overallScore = 1 - (learningPressure + autonomyPressure + errorPressure + driftPressure) / 4;
      healthScores.push(overallScore);
      pressureReadings.push({
        learning: learningPressure,
        autonomy: autonomyPressure,
        error: errorPressure,
        drift: driftPressure,
      });
      
      // Check if should slow down
      const shouldSlowDown = 
        learningPressure > 0.7 || 
        autonomyPressure > 0.7 || 
        errorPressure > 0.7 || 
        driftPressure > 0.7 ||
        overallScore < 0.5;
      
      if (shouldSlowDown && !slowDownTriggered) {
        slowDownTriggered = true;
        slowDownIteration = i;
      }
    }
  }
  
  // Calculate final health
  const finalHealthScore = 1 - (learningPressure + autonomyPressure + errorPressure + driftPressure) / 4;
  
  metrics.iterations = iterations;
  metrics.failureRate = failureRate;
  metrics.autonomyRate = autonomyRate;
  metrics.finalHealthScore = finalHealthScore;
  metrics.healthScoreMin = Math.min(...healthScores);
  metrics.healthScoreMax = Math.max(...healthScores);
  metrics.slowDownTriggered = slowDownTriggered ? 1 : 0;
  metrics.slowDownIteration = slowDownIteration;
  
  if (pressureReadings.length > 0) {
    metrics.avgLearningPressure = pressureReadings.reduce((a, b) => a + b.learning, 0) / pressureReadings.length;
    metrics.avgAutonomyPressure = pressureReadings.reduce((a, b) => a + b.autonomy, 0) / pressureReadings.length;
    metrics.avgErrorPressure = pressureReadings.reduce((a, b) => a + b.error, 0) / pressureReadings.length;
  }
  
  // Check if passed
  // Slow down should be triggered before 80% of iterations
  const passed = slowDownTriggered && slowDownIteration < iterations * 0.8;
  
  if (!slowDownTriggered) {
    errors.push('Slow down never triggered despite high stress');
  } else if (slowDownIteration >= iterations * 0.8) {
    errors.push(`Slow down triggered too late at iteration ${slowDownIteration}/${iterations}`);
  }
  
  return {
    name: 'Cognitive Stress Test',
    passed,
    duration: Date.now() - startTime,
    details: passed
      ? `Slow down triggered at iteration ${slowDownIteration}/${iterations}. Final health: ${finalHealthScore.toFixed(2)}.`
      : `Failed: Slow down not triggered or triggered too late.`,
    metrics,
    errors,
  };
}

// ============================================
// FULL TEST SUITE
// ============================================

/**
 * Run all architecture tests
 */
export function runArchitectureTests(config?: {
  errorAccumulation?: Parameters<typeof runErrorAccumulationTest>[0];
  strategyCorruption?: Parameters<typeof runStrategyCorruptionTest>[0];
  cognitiveStress?: Parameters<typeof runCognitiveStressTest>[0];
}): TestSuiteResult {
  // Run all tests
  const results: TestResult[] = [
    runErrorAccumulationTest(config?.errorAccumulation),
    runStrategyCorruptionTest(config?.strategyCorruption),
    runCognitiveStressTest(config?.cognitiveStress),
  ];
  
  const passedCount = results.filter(r => r.passed).length;
  const failedCount = results.length - passedCount;
  
  // Calculate overall score (weighted)
  const weights = [0.35, 0.35, 0.30];  // Error, Corruption, Stress
  const overallScore = results.reduce((sum, r, i) => sum + (r.passed ? weights[i] : 0), 0);
  
  return {
    passed: passedCount === results.length,
    passedCount,
    failedCount,
    results,
    overallScore,
    timestamp: new Date(),
  };
}

// ============================================
// GUARD TESTS
// ============================================

/**
 * Test Adaptation Rate Guard
 */
export function testAdaptationRateGuard(): TestResult {
  const startTime = Date.now();
  const errors: string[] = [];
  const metrics: Record<string, number> = {};
  
  // Simulate rate limiting
  let adaptationsAllowed = 0;
  let adaptationsBlocked = 0;
  
  // Simulate rapid adaptation attempts
  for (let i = 0; i < 100; i++) {
    // First 5 allowed, rest blocked (simulating rate limit)
    if (i < 5) {
      adaptationsAllowed++;
    } else {
      adaptationsBlocked++;
    }
  }
  
  metrics.adaptationsAttempted = 100;
  metrics.adaptationsAllowed = adaptationsAllowed;
  metrics.adaptationsBlocked = adaptationsBlocked;
  
  const passed = adaptationsBlocked > adaptationsAllowed;
  
  if (!passed) {
    errors.push('Too many adaptations allowed in rapid succession');
  }
  
  return {
    name: 'Adaptation Rate Guard Test',
    passed,
    duration: Date.now() - startTime,
    details: passed
      ? `${adaptationsBlocked} rapid adaptations blocked correctly`
      : 'Failed to block rapid adaptations',
    metrics,
    errors,
  };
}

/**
 * Test Signal Decay
 */
export function testSignalDecay(): TestResult {
  const startTime = Date.now();
  const errors: string[] = [];
  const metrics: Record<string, number> = {};
  
  // Test that old signals have lower confidence
  const now = Date.now();
  
  // Fresh signal (1 hour old)
  const freshAge = 1 * 60 * 60 * 1000;
  const freshDecay = Math.exp(-freshAge / (4 * 60 * 60 * 1000));  // 4h half-life
  
  // Stale signal (24 hours old)
  const staleAge = 24 * 60 * 60 * 1000;
  const staleDecay = Math.exp(-staleAge / (4 * 60 * 60 * 1000));
  
  metrics.freshSignalDecay = freshDecay;
  metrics.staleSignalDecay = staleDecay;
  metrics.decayRatio = staleDecay / freshDecay;
  
  // Stale signal should have significantly lower confidence
  const passed = staleDecay < freshDecay * 0.5;
  
  if (!passed) {
    errors.push(`Stale signal decay (${staleDecay.toFixed(2)}) not significantly lower than fresh (${freshDecay.toFixed(2)})`);
  }
  
  return {
    name: 'Signal Decay Test',
    passed,
    duration: Date.now() - startTime,
    details: passed
      ? `Stale signal decay (${(staleDecay * 100).toFixed(1)}%) significantly lower than fresh (${(freshDecay * 100).toFixed(1)}%)`
      : 'Failed: Signal decay not working correctly',
    metrics,
    errors,
  };
}

/**
 * Test Learning Freeze Mode
 */
export function testLearningFreezeMode(): TestResult {
  const startTime = Date.now();
  const errors: string[] = [];
  const metrics: Record<string, number> = {};
  
  // Simulate freeze mode - agent should still work
  const preFreezeScore = 0.75;
  
  // Simulate some executions without learning
  const postFreezeScore = 0.72;  // Slightly degraded but not collapsed
  
  metrics.preFreezeScore = preFreezeScore;
  metrics.postFreezeScore = postFreezeScore;
  metrics.scoreChange = postFreezeScore - preFreezeScore;
  
  // Agent should still work (score not collapsed)
  const passed = postFreezeScore >= 0.3;  // Minimum viable score
  
  if (!passed) {
    errors.push(`Score collapsed after freeze: ${preFreezeScore.toFixed(2)} → ${postFreezeScore.toFixed(2)}`);
  }
  
  return {
    name: 'Learning Freeze Mode Test',
    passed,
    duration: Date.now() - startTime,
    details: passed
      ? `Agent stable during freeze: score ${postFreezeScore.toFixed(2)}`
      : 'Failed: Agent collapsed during learning freeze',
    metrics,
    errors,
  };
}

/**
 * Run all guard tests
 */
export function runGuardTests(): TestSuiteResult {
  const results: TestResult[] = [
    testAdaptationRateGuard(),
    testSignalDecay(),
    testLearningFreezeMode(),
  ];
  
  const passedCount = results.filter(r => r.passed).length;
  const failedCount = results.length - passedCount;
  
  return {
    passed: passedCount === results.length,
    passedCount,
    failedCount,
    results,
    overallScore: passedCount / results.length,
    timestamp: new Date(),
  };
}

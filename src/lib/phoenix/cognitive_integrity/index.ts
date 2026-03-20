/**
 * Phoenix v4 - Phase 11 Cognitive Integrity Layer
 * 
 * THE FINAL LAYER FOR LEVEL 9 COGNITIVE ARCHITECTURE
 * 
 * Key Principle:
 *   "Protect DECISION CORRECTNESS, not just performance.
 *    Agent must understand its mistakes, not just retry them."
 *    
 * The 3 Critical Components:
 *   1. Failure Intelligence - Study failures first (SRE philosophy)
 *   2. Reflection Layer - Transform errors into understanding
 *   3. Cognitive Health Score - Measure internal robustness
 * 
 * The 4 Critical Rules:
 *   1. Agent must detect its own drift
 *   2. Agent must measure its own value
 *   3. Agent must detect optimization imbalance
 *   4. Agent must be able to slow itself down
 */

// ============================================
// TYPES
// ============================================

export type {
  FailureCategory,
  FailureSeverity,
  FailureInstance,
  FailurePattern,
  FailureIntelligenceMetrics,
  DecisionReview,
  MistakePattern,
  ReflectionSession,
  ReflectionInsight,
  ReflectionRecommendation,
  CognitivePressure,
  RecoveryAbility,
  CognitiveHealthComponents,
  CognitiveHealthScore,
  IntegrityState,
  IntegrityConfig,
  IntegrityHealthReport,
} from './cognitive_integrity_types';

export { DEFAULT_INTEGRITY_CONFIG, HEALTH_WEIGHTS } from './cognitive_integrity_types';

// ============================================
// COMPONENTS
// ============================================

export {
  classifyFailure,
  FailureAnalyzer,
  getFailureAnalyzer,
  createFailureAnalyzer,
} from './failure_analyzer';

export {
  COGNITIVE_BIASES,
  DecisionReviewer,
  getDecisionReviewer,
  createDecisionReviewer,
} from './decision_reviewer';

export {
  CognitiveHealthCalculator,
  getCognitiveHealthCalculator,
  createCognitiveHealthCalculator,
} from './cognitive_health';

export {
  CognitiveIntegrityController,
  getCognitiveIntegrityController,
  createCognitiveIntegrityController,
  getIntegrityStatus,
  initializeCognitiveIntegrity,
} from './cognitive_integrity_controller';

// ============================================
// CONVENIENCE FUNCTIONS
// ============================================

import { getCognitiveIntegrityController } from './cognitive_integrity_controller';
import { getFailureAnalyzer } from './failure_analyzer';
import { getDecisionReviewer } from './decision_reviewer';
import { getCognitiveHealthCalculator } from './cognitive_health';

/**
 * Get complete cognitive integrity status
 */
export function getCompleteIntegrityStatus() {
  const controller = getCognitiveIntegrityController();
  const analyzer = getFailureAnalyzer();
  const reviewer = getDecisionReviewer();
  const health = getCognitiveHealthCalculator();
  
  return {
    enabled: controller.isEnabled(),
    state: controller.getState(),
    health: controller.getHealthReport(),
    failures: {
      total: analyzer.getMetrics().totalFailures,
      patterns: analyzer.getPatterns().length,
      recoveryRate: analyzer.getMetrics().recoveryRate,
    },
    decisions: {
      total: reviewer.getStatistics().totalReviews,
      avgQuality: reviewer.getStatistics().avgOutcomeQuality,
      biases: reviewer.getStatistics().biasesDetected,
    },
    healthScore: health.getLatestHealth()?.overallScore ?? null,
  };
}

/**
 * Check if agent is cognitively healthy
 */
export function isCognitivelyHealthy(): {
  healthy: boolean;
  issues: string[];
  score: number;
  shouldSlowDown: boolean;
} {
  const health = getCognitiveHealthCalculator().calculateHealth();
  const issues: string[] = [];
  
  // Check each component
  if (health.components.stability.score < 0.5) {
    issues.push('Low stability - behavior unstable');
  }
  
  if (health.pressure.learningPressure > 0.7) {
    issues.push('High learning pressure - too many adjustments');
  }
  
  if (health.pressure.autonomyPressure > 0.7) {
    issues.push('High autonomy pressure - too many autonomous actions');
  }
  
  if (health.pressure.errorPressure > 0.7) {
    issues.push('High error pressure - errors accumulating');
  }
  
  if (health.pressure.driftPressure > 0.7) {
    issues.push('High drift pressure - behavior drifting');
  }
  
  if (health.recoveryAbility.overallRecoveryRate < 0.5) {
    issues.push('Low recovery rate - struggling to recover from errors');
  }
  
  // Determine health
  const healthy = health.overallScore >= 0.7 && issues.length === 0;
  
  return {
    healthy,
    issues,
    score: health.overallScore,
    shouldSlowDown: health.shouldSlowDown,
  };
}

/**
 * Emergency cognitive slow down
 */
export function emergencyCognitiveSlowDown(reason: string): {
  slowedDown: boolean;
  reason: string;
  timestamp: Date;
  previousHealth: number | null;
} {
  const controller = getCognitiveIntegrityController();
  const health = getCognitiveHealthCalculator().getLatestHealth();
  
  // Stop monitoring (can be restarted)
  controller.stopMonitoring();
  
  return {
    slowedDown: true,
    reason,
    timestamp: new Date(),
    previousHealth: health?.overallScore ?? null,
  };
}

/**
 * Run quick cognitive health check
 */
export function quickCognitiveCheck(): {
  status: 'healthy' | 'warning' | 'critical';
  score: number;
  topIssue?: string;
  recommendation?: string;
} {
  const health = getCognitiveHealthCalculator().calculateHealth();
  
  let topIssue: string | undefined;
  let recommendation: string | undefined;
  
  if (health.recommendations.length > 0) {
    recommendation = health.recommendations[0];
  }
  
  // Find top issue
  const pressures = [
    { name: 'Learning', value: health.pressure.learningPressure },
    { name: 'Autonomy', value: health.pressure.autonomyPressure },
    { name: 'Error', value: health.pressure.errorPressure },
    { name: 'Drift', value: health.pressure.driftPressure },
  ];
  
  const highestPressure = pressures.sort((a, b) => b.value - a.value)[0];
  if (highestPressure.value > 0.6) {
    topIssue = `${highestPressure.name} pressure elevated (${(highestPressure.value * 100).toFixed(0)}%)`;
  }
  
  if (health.components.stability.score < 0.5) {
    topIssue = 'Behavior instability detected';
  }
  
  return {
    status: health.status,
    score: health.overallScore,
    topIssue,
    recommendation,
  };
}

// ============================================
// ARCHITECTURE TESTS
// ============================================

export {
  runErrorAccumulationTest,
  runStrategyCorruptionTest,
  runCognitiveStressTest,
  runArchitectureTests,
  testAdaptationRateGuard,
  testSignalDecay,
  testLearningFreezeMode,
  runGuardTests,
  type TestResult,
  type TestSuiteResult,
} from './architecture_tests';

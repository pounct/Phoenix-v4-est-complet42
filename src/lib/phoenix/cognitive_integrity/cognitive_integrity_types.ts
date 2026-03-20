/**
 * Phoenix v4 - Phase 11 Cognitive Integrity Types
 * 
 * COGNITIVE INTEGRITY LAYER
 * 
 * The Final Missing Layer for Level 9 Cognitive Architecture.
 * 
 * Key Principle:
 *   Protect DECISION CORRECTNESS, not just performance.
 *   Agent must understand its mistakes, not just retry them.
 *   
 * The 3 Critical Components:
 *   1. Reflection Layer - Transform errors into understanding
 *   2. Failure Intelligence - Study failures first (SRE philosophy)
 *   3. Cognitive Health Score - Measure internal robustness
 */

import type { StrategyName } from '../strategy';
import type { ModelType } from '../gateway';
import type { GoalType } from '../autonomy';
import type { DriftType } from '../governance';

// ============================================
// FAILURE TYPES
// ============================================

/**
 * Failure Category
 * 
 * Taxonomy of cognitive failures.
 */
export type FailureCategory =
  | 'reasoning_breakdown'    // Logical errors in reasoning
  | 'planning_failure'       // Task decomposition went wrong
  | 'execution_failure'      // Tool/action execution failed
  | 'memory_failure'         // Recall or storage issues
  | 'strategy_mismatch'      // Wrong strategy for task type
  | 'model_limitation'       // Model capability insufficient
  | 'context_overflow'       // Context window exceeded
  | 'hallucination'          // Generated false information
  | 'timeout'                // Time limit exceeded
  | 'resource_exhaustion'    // Budget/resources depleted
  | 'dependency_failure'     // External dependency failed
  | 'self_correction_failed' // Agent tried to fix but couldn't
  | 'goal_drift'             // Lost sight of original goal
  | 'learning_maladaptation' // Learning made things worse
  | 'autonomy_overreach';    // Autonomy went beyond scope

/**
 * Failure Severity
 */
export type FailureSeverity = 'minor' | 'moderate' | 'severe' | 'critical';

/**
 * Failure Pattern
 * 
 * Identified pattern of failures.
 */
export interface FailurePattern {
  id: string;
  name: string;
  description: string;
  
  // Pattern signature
  category: FailureCategory;
  triggers: string[];          // Conditions that trigger this pattern
  symptoms: string[];          // Observable symptoms
  
  // Frequency
  occurrenceCount: number;
  lastOccurrence: Date;
  firstOccurrence: Date;
  
  // Impact
  avgRecoveryTimeMs: number;
  avgCostImpact: number;
  avgQualityImpact: number;
  
  // Resolution
  successfulResolutions: number;
  failedResolutions: number;
  bestStrategy: StrategyName | null;
  
  // Trend
  trend: 'increasing' | 'stable' | 'decreasing';
  preventionStrategies: string[];
}

/**
 * Failure Instance
 * 
 * Single failure event.
 */
export interface FailureInstance {
  id: string;
  timestamp: Date;
  
  // Classification
  category: FailureCategory;
  severity: FailureSeverity;
  
  // Context
  goal: string;
  strategy: StrategyName;
  model: ModelType;
  executionId: string;
  
  // Details
  error: string;
  stackTrace?: string;
  context: Record<string, unknown>;
  
  // Impact
  costIncurred: number;
  timeLostMs: number;
  downstreamImpact: string[];
  
  // Recovery
  recovered: boolean;
  recoveryMethod?: string;
  recoveryTimeMs?: number;
  recoveryCost?: number;
  
  // Root cause analysis
  rootCause?: string;
  contributingFactors: string[];
  
  // Learning
  lessonLearned?: string;
  preventionSuggestion?: string;
}

/**
 * Failure Intelligence Metrics
 */
export interface FailureIntelligenceMetrics {
  // Frequency
  totalFailures: number;
  failuresByCategory: Record<FailureCategory, number>;
  failuresBySeverity: Record<FailureSeverity, number>;
  failureRate: number;  // failures per execution
  
  // Trends
  recentFailureRate: number;     // Last 100 executions
  failureTrend: 'increasing' | 'stable' | 'decreasing';
  
  // Impact
  totalCostImpact: number;
  totalTimeLostMs: number;
  avgRecoveryTimeMs: number;
  
  // Recovery
  recoveryRate: number;          // Percentage recovered
  avgRecoveryCost: number;
  
  // Patterns
  identifiedPatterns: number;
  patternPredictions: number;    // Failures predicted and avoided
  
  // Learning
  lessonsLearned: number;
  preventionsApplied: number;
}

// ============================================
// REFLECTION TYPES
// ============================================

/**
 * Decision Review
 * 
 * Review of a single decision point.
 */
export interface DecisionReview {
  id: string;
  timestamp: Date;
  
  // The decision
  decision: string;
  context: Record<string, unknown>;
  options: string[];
  chosenOption: string;
  reasoning: string;
  
  // Outcome
  outcome: 'success' | 'partial' | 'failure';
  outcomeQuality: number;  // 0-1
  
  // Analysis
  wasOptimal: boolean;
  betterOptions: string[];
  reasoningGaps: string[];
  biasesDetected: string[];
  
  // Learning
  lessonLearned?: string;
  patternIdentified?: string;
}

/**
 * Mistake Pattern
 * 
 * Identified pattern in mistakes.
 */
export interface MistakePattern {
  id: string;
  name: string;
  description: string;
  
  // Pattern signature
  conditions: string[];        // When this mistake occurs
  behavior: string;            // What the mistake looks like
  
  // Frequency
  occurrenceCount: number;
  lastOccurrence: Date;
  
  // Impact
  avgImpact: number;           // 0-1, how bad is this mistake
  
  // Resolution
  correctBehavior: string;
  detectionHeuristics: string[];
  preventionStrategies: string[];
  
  // Effectiveness
  preventionSuccessRate: number;
}

/**
 * Reflection Session
 * 
 * Complete reflection on a set of executions.
 */
export interface ReflectionSession {
  id: string;
  timestamp: Date;
  periodStart: Date;
  periodEnd: Date;
  
  // Scope
  executionsReviewed: number;
  failuresAnalyzed: number;
  decisionsReviewed: number;
  
  // Findings
  identifiedPatterns: MistakePattern[];
  decisionGaps: DecisionReview[];
  rootCauses: string[];
  
  // Insights
  insights: ReflectionInsight[];
  
  // Actions
  recommendations: ReflectionRecommendation[];
  
  // Outcome
  applied: boolean;
  appliedAt?: Date;
  effectiveness?: number;
}

/**
 * Reflection Insight
 */
export interface ReflectionInsight {
  id: string;
  type: 'pattern' | 'gap' | 'bias' | 'improvement' | 'warning';
  title: string;
  description: string;
  evidence: string[];
  confidence: number;
  actionable: boolean;
}

/**
 * Reflection Recommendation
 */
export interface ReflectionRecommendation {
  id: string;
  priority: 'low' | 'medium' | 'high' | 'critical';
  category: 'strategy' | 'model' | 'behavior' | 'learning' | 'autonomy';
  recommendation: string;
  rationale: string;
  expectedImpact: string;
  implemented: boolean;
}

// ============================================
// COGNITIVE HEALTH TYPES
// ============================================

/**
 * Cognitive Pressure
 * 
 * Pressure on cognitive systems.
 */
export interface CognitivePressure {
  // Learning pressure
  learningPressure: number;      // 0-1, how much learning activity
  learningAdjustmentRate: number; // Adjustments per hour
  learningSignalQuality: number;  // 0-1, quality of signals
  
  // Autonomy pressure
  autonomyPressure: number;      // 0-1, how much autonomous activity
  autonomyGoalRate: number;       // Goals generated per hour
  autonomySuccessRate: number;    // 0-1, success of autonomous goals
  
  // Error pressure
  errorPressure: number;         // 0-1, how many errors
  errorRate: number;             // Errors per execution
  errorRecoveryRate: number;     // 0-1, recovery success
  
  // Drift pressure
  driftPressure: number;         // 0-1, how much drift detected
  activeDrifts: number;
  driftSeverity: number;         // 0-1, severity of worst drift
  
  // Resource pressure
  resourcePressure: number;      // 0-1, resource utilization
  budgetUtilization: number;     // 0-1, budget used
  memoryUtilization: number;     // 0-1, memory used
}

/**
 * Recovery Ability
 * 
 * Agent's ability to recover from issues.
 */
export interface RecoveryAbility {
  // General recovery
  overallRecoveryRate: number;   // 0-1
  avgRecoveryTimeMs: number;
  recoveryTrend: 'improving' | 'stable' | 'declining';
  
  // By failure type
  recoveryByCategory: Record<FailureCategory, {
    rate: number;
    avgTimeMs: number;
    bestMethod: string;
  }>;
  
  // Self-correction
  selfCorrectionRate: number;    // 0-1, fixed without intervention
  selfCorrectionQuality: number; // 0-1, quality of self-corrections
  
  // Resilience
  resilienceScore: number;       // 0-1, ability to absorb shocks
  degradationRate: number;       // 0-1, how much performance degrades under stress
}

/**
 * Cognitive Health Score Components
 */
export interface CognitiveHealthComponents {
  // Stability (40%)
  stability: {
    score: number;
    factors: {
      strategyStability: number;   // Strategy selection stability
      modelStability: number;      // Model usage stability
      performanceStability: number; // Performance stability
    };
  };
  
  // Learning Pressure (20%)
  learningPressure: {
    score: number;
    pressure: CognitivePressure['learningPressure'];
    trend: 'healthy' | 'elevated' | 'critical';
  };
  
  // Autonomy Pressure (15%)
  autonomyPressure: {
    score: number;
    pressure: CognitivePressure['autonomyPressure'];
    trend: 'healthy' | 'elevated' | 'critical';
  };
  
  // Error Pressure (15%)
  errorPressure: {
    score: number;
    pressure: CognitivePressure['errorPressure'];
    trend: 'healthy' | 'elevated' | 'critical';
  };
  
  // Drift Pressure (10%)
  driftPressure: {
    score: number;
    pressure: CognitivePressure['driftPressure'];
    trend: 'healthy' | 'elevated' | 'critical';
  };
}

/**
 * Cognitive Health Score
 * 
 * Overall measure of cognitive system health.
 */
export interface CognitiveHealthScore {
  // Overall
  overallScore: number;          // 0-1, weighted average
  status: 'healthy' | 'warning' | 'critical' | 'unknown';
  
  // Components
  components: CognitiveHealthComponents;
  
  // Recovery ability
  recoveryAbility: RecoveryAbility;
  
  // Pressure
  pressure: CognitivePressure;
  
  // Recommendations
  recommendations: string[];
  
  // Alert level
  alertLevel: 'none' | 'low' | 'medium' | 'high' | 'critical';
  
  // Should slow down
  shouldSlowDown: boolean;
  slowDownReason?: string;
  
  // Generated
  generatedAt: Date;
}

// ============================================
// INTEGRITY CONTROLLER TYPES
// ============================================

/**
 * Integrity State
 */
export interface IntegrityState {
  enabled: boolean;
  
  // Failure intelligence
  failureMemory: FailureInstance[];
  identifiedPatterns: FailurePattern[];
  failureMetrics: FailureIntelligenceMetrics;
  
  // Reflection
  reflectionHistory: ReflectionSession[];
  mistakePatterns: MistakePattern[];
  decisionReviews: DecisionReview[];
  
  // Health
  currentHealth: CognitiveHealthScore | null;
  healthHistory: CognitiveHealthScore[];
  
  // Statistics
  statistics: {
    failuresAnalyzed: number;
    decisionsReviewed: number;
    patternsIdentified: number;
    recommendationsApplied: number;
    selfCorrections: number;
    healthChecks: number;
  };
}

/**
 * Integrity Config
 */
export interface IntegrityConfig {
  // Failure tracking
  maxFailureMemory: number;
  patternMinOccurrences: number;
  
  // Reflection
  reflectionIntervalMs: number;
  minExecutionsForReflection: number;
  
  // Health monitoring
  healthCheckIntervalMs: number;
  healthHistorySize: number;
  
  // Thresholds
  pressureThresholds: {
    healthy: number;
    elevated: number;
    critical: number;
  };
  
  // Auto-actions
  autoSlowDownEnabled: boolean;
  autoReflectionEnabled: boolean;
}

export const DEFAULT_INTEGRITY_CONFIG: IntegrityConfig = {
  maxFailureMemory: 1000,
  patternMinOccurrences: 3,
  
  reflectionIntervalMs: 60 * 60 * 1000,  // 1 hour
  minExecutionsForReflection: 50,
  
  healthCheckIntervalMs: 5 * 60 * 1000,  // 5 minutes
  healthHistorySize: 100,
  
  pressureThresholds: {
    healthy: 0.3,
    elevated: 0.6,
    critical: 0.8,
  },
  
  autoSlowDownEnabled: true,
  autoReflectionEnabled: true,
};

/**
 * Integrity Health Report
 */
export interface IntegrityHealthReport {
  status: 'healthy' | 'warning' | 'critical' | 'unknown';
  
  // Health score
  healthScore: CognitiveHealthScore | null;
  
  // Components
  components: {
    failureIntelligence: {
      status: 'ok' | 'warning' | 'error';
      totalFailures: number;
      patternsIdentified: number;
      recoveryRate: number;
    };
    reflection: {
      status: 'ok' | 'warning' | 'error';
      sessionsCompleted: number;
      patternsLearned: number;
      recommendationsApplied: number;
    };
    healthMonitoring: {
      status: 'ok' | 'warning' | 'error';
      currentScore: number;
      trend: 'improving' | 'stable' | 'declining';
    };
  };
  
  // Issues
  issues: Array<{
    type: 'failure_spike' | 'low_recovery' | 'high_pressure' | 'pattern_detected';
    severity: 'warning' | 'critical';
    message: string;
    recommendation: string;
  }>;
  
  // Actions needed
  actionsNeeded: string[];
  
  // Generated
  generatedAt: Date;
}

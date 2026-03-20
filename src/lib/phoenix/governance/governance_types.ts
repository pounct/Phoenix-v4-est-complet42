/**
 * Phoenix v4 - Phase 10.5 Governance Types
 * 
 * SELF-STABILITY LAYER
 * 
 * Key Principle:
 *   Monitor Phoenix ITSELF, not the tasks.
 *   
 * Governance Layer ensures:
 *   1. Agent detects its own drift
 *   2. Agent measures its own value
 *   3. Agent detects optimization imbalance
 *   4. Agent can slow itself down
 */

import type { StrategyName } from '../strategy';
import type { ModelType } from '../gateway';
import type { GoalType } from '../autonomy';

// ============================================
// BEHAVIOR SNAPSHOT
// ============================================

/**
 * Behavior Snapshot
 * 
 * Point-in-time capture of agent behavior.
 * Used for drift detection over time.
 */
export interface BehaviorSnapshot {
  id: string;
  timestamp: Date;
  
  // Strategy usage distribution
  strategyDistribution: Record<StrategyName, number>;
  
  // Model usage distribution
  modelDistribution: Record<ModelType, number>;
  
  // Performance metrics
  metrics: {
    avgCost: number;
    avgLatency: number;
    successRate: number;
    qualityScore: number;
    objectiveScore: number;
  };
  
  // Autonomy metrics
  autonomy: {
    goalsActive: number;
    goalsPending: number;
    goalsToday: number;
    autonomyBudgetUsed: number;
  };
  
  // Learning metrics
  learning: {
    observationsToday: number;
    adjustmentsToday: number;
    explorationRate: number;
  };
  
  // Health indicators
  health: {
    warnings: number;
    errors: number;
    overallStatus: 'healthy' | 'warning' | 'critical';
  };
}

/**
 * Behavior Baseline
 * 
 * Expected behavior profile.
 * Used for comparison.
 */
export interface BehaviorBaseline {
  established: Date;
  lastUpdated: Date;
  sampleCount: number;
  
  // Expected distributions (with tolerance)
  strategyDistribution: Record<StrategyName, {
    expected: number;
    tolerance: number;  // ± percentage
  }>;
  
  modelDistribution: Record<ModelType, {
    expected: number;
    tolerance: number;
  }>;
  
  // Expected performance bounds
  performanceBounds: {
    avgCost: { min: number; max: number };
    avgLatency: { min: number; max: number };
    successRate: { min: number; max: number };
    qualityScore: { min: number; max: number };
  };
  
  // Autonomy bounds
  autonomyBounds: {
    maxGoalsActive: number;
    maxGoalsPerDay: number;
    maxBudgetPercent: number;
  };
}

// ============================================
// DRIFT DETECTION
// ============================================

/**
 * Drift Type
 */
export type DriftType =
  | 'strategy_shift'      // Strategy usage changed significantly
  | 'model_shift'         // Model usage changed significantly
  | 'cost_increase'       // Cost trending upward
  | 'latency_increase'    // Latency trending upward
  | 'quality_decline'     // Quality trending downward
  | 'success_decline'     // Success rate trending downward
  | 'autonomy_excess'     // Too many autonomous goals
  | 'learning_excess'     // Too many learning adjustments
  | 'oscillation'         // Values oscillating
  | 'stagnation';         // No adaptation happening

/**
 * Drift Severity
 */
export type DriftSeverity = 'minor' | 'moderate' | 'major' | 'critical';

/**
 * Drift Detection Result
 */
export interface DriftDetectionResult {
  detected: boolean;
  drifts: DriftInfo[];
  overallSeverity: DriftSeverity;
  recommendation: 'none' | 'monitor' | 'investigate' | 'correct' | 'freeze';
}

/**
 * Drift Info
 */
export interface DriftInfo {
  type: DriftType;
  severity: DriftSeverity;
  currentValue: number;
  baselineValue: number;
  deviation: number;  // Percentage deviation
  trend: 'increasing' | 'decreasing' | 'stable';
  duration: number;   // How long this drift has been detected
  firstDetected: Date;
  affectedComponents: string[];
  recommendation: string;
}

// ============================================
// OBJECTIVE GUARD
// ============================================

/**
 * Objective Constraint
 * 
 * Hard minimum for an objective dimension.
 * Even if overall score is good, these must be respected.
 */
export interface ObjectiveConstraint {
  dimension: 'quality' | 'success' | 'costEfficiency' | 'speed';
  minValue: number;
  maxValue?: number;
  hardMinimum: number;  // Never go below this
  enabled: boolean;
}

/**
 * Objective Guard Result
 */
export interface ObjectiveGuardResult {
  passed: boolean;
  violations: ObjectiveViolation[];
  warnings: string[];
  overallScore: number;
}

/**
 * Objective Violation
 */
export interface ObjectiveViolation {
  dimension: string;
  currentValue: number;
  minimumRequired: number;
  severity: 'warning' | 'critical';
  message: string;
}

/**
 * Optimization Imbalance
 * 
 * When agent optimizes one dimension too much.
 */
export interface OptimizationImbalance {
  detected: boolean;
  overOptimized: string[];
  underOptimized: string[];
  imbalanceScore: number;  // 0 = balanced, 1 = completely imbalanced
  recommendation: string;
}

// ============================================
// VALUE TRACKER
// ============================================

/**
 * Autonomy Value
 * 
 * Value generated vs cost of autonomy.
 */
export interface AutonomyValue {
  period: {
    start: Date;
    end: Date;
  };
  
  // Goals
  goalsCreated: number;
  goalsAccepted: number;
  goalsCompleted: number;
  goalsFailed: number;
  
  // Value
  valueGenerated: number;   // Estimated benefit
  costGenerated: number;    // Actual cost
  
  // Net
  netValue: number;         // valueGenerated - costGenerated
  roi: number;              // valueGenerated / costGenerated
  
  // Breakdown
  valueByType: Record<GoalType, number>;
  costByType: Record<GoalType, number>;
  
  // Trend
  trend: 'improving' | 'stable' | 'declining';
}

/**
 * Value History Entry
 */
export interface ValueHistoryEntry {
  timestamp: Date;
  netValue: number;
  roi: number;
  goalsCount: number;
}

// ============================================
// GOVERNANCE STATE
// ============================================

/**
 * Governance State
 */
export interface GovernanceState {
  // Status
  enabled: boolean;
  monitoringActive: boolean;
  
  // Current state
  currentSnapshot: BehaviorSnapshot | null;
  baseline: BehaviorBaseline | null;
  
  // Drift tracking
  activeDrifts: DriftInfo[];
  driftHistory: DriftInfo[];
  
  // Objective tracking
  objectiveViolations: ObjectiveViolation[];
  optimizationImbalance: OptimizationImbalance | null;
  
  // Value tracking
  currentValue: AutonomyValue | null;
  valueHistory: ValueHistoryEntry[];
  
  // Actions taken
  autoCorrections: Array<{
    timestamp: Date;
    action: string;
    reason: string;
    result: 'success' | 'partial' | 'failed';
  }>;
  
  // Statistics
  statistics: {
    snapshotsCollected: number;
    driftsDetected: number;
    correctionsApplied: number;
    autonomyPauses: number;
    learningFreezes: number;
  };
}

// ============================================
// GOVERNANCE CONFIG
// ============================================

/**
 * Governance Configuration
 */
export interface GovernanceConfig {
  // Monitoring
  snapshotIntervalMs: number;
  baselineMinSamples: number;
  baselineRecalibrationMs: number;
  
  // Drift thresholds
  driftThresholds: {
    minor: number;     // 10% deviation
    moderate: number;  // 25% deviation
    major: number;     // 40% deviation
    critical: number;  // 60% deviation
  };
  
  // Objective constraints
  objectiveConstraints: ObjectiveConstraint[];
  
  // Value tracking
  valueTrackingEnabled: boolean;
  negativeValueThreshold: number;  // Net value below this = reduce autonomy
  negativeValuePeriods: number;    // How many periods before action
  
  // Auto-correction
  autoCorrectionEnabled: boolean;
  autoFreezeEnabled: boolean;
  autoReduceAutonomyEnabled: boolean;
  
  // Actions
  actions: {
    reduceAutonomyPercent: number;
    freezeLearningDuration: number;
    disableAutonomyThreshold: DriftSeverity;
  };
}

export const DEFAULT_GOVERNANCE_CONFIG: GovernanceConfig = {
  snapshotIntervalMs: 5 * 60 * 1000,  // 5 minutes
  baselineMinSamples: 100,
  baselineRecalibrationMs: 24 * 60 * 60 * 1000,  // 24 hours
  
  driftThresholds: {
    minor: 0.10,
    moderate: 0.25,
    major: 0.40,
    critical: 0.60,
  },
  
  objectiveConstraints: [
    { dimension: 'quality', minValue: 0.70, hardMinimum: 0.60, enabled: true },
    { dimension: 'success', minValue: 0.75, hardMinimum: 0.65, enabled: true },
    { dimension: 'costEfficiency', minValue: 0.50, hardMinimum: 0.30, enabled: true },
    { dimension: 'speed', minValue: 0.40, hardMinimum: 0.20, enabled: false },
  ],
  
  valueTrackingEnabled: true,
  negativeValueThreshold: -0.05,
  negativeValuePeriods: 3,
  
  autoCorrectionEnabled: true,
  autoFreezeEnabled: true,
  autoReduceAutonomyEnabled: true,
  
  actions: {
    reduceAutonomyPercent: 50,
    freezeLearningDuration: 60 * 60 * 1000,  // 1 hour
    disableAutonomyThreshold: 'critical',
  },
};

// ============================================
// GOVERNANCE HEALTH REPORT
// ============================================

/**
 * Governance Health Report
 */
export interface GovernanceHealthReport {
  status: 'healthy' | 'warning' | 'critical' | 'unknown';
  
  // Components
  components: {
    behaviorMonitor: {
      status: 'ok' | 'warning' | 'error';
      lastSnapshot: Date;
      snapshotsCollected: number;
    };
    driftDetector: {
      status: 'ok' | 'warning' | 'error';
      activeDrifts: number;
      recentDrifts: number;
    };
    objectiveGuard: {
      status: 'ok' | 'warning' | 'error';
      violations: number;
      imbalance: boolean;
    };
    valueTracker: {
      status: 'ok' | 'warning' | 'error';
      netValue: number;
      roi: number;
    };
  };
  
  // Overall metrics
  metrics: {
    stabilityScore: number;    // 0-1, how stable is agent
    healthScore: number;       // 0-1, overall health
    autonomyValueScore: number; // 0-1, is autonomy valuable
  };
  
  // Issues
  issues: Array<{
    type: 'drift' | 'violation' | 'imbalance' | 'negative_value';
    severity: 'warning' | 'critical';
    message: string;
    recommendation: string;
  }>;
  
  // Recommendations
  recommendations: string[];
  
  // Generated
  generatedAt: Date;
}

// ============================================
// GOVERNANCE ACTION
// ============================================

/**
 * Governance Action
 * 
 * Action taken by governance layer to stabilize agent.
 */
export interface GovernanceAction {
  id: string;
  timestamp: Date;
  type: 'reduce_autonomy' | 'freeze_learning' | 'disable_autonomy' | 'recalibrate_baseline' | 'alert';
  reason: string;
  details: Record<string, unknown>;
  result: 'pending' | 'success' | 'partial' | 'failed';
  impact?: string;
}

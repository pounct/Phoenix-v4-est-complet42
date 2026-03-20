/**
 * Phoenix v4 - Phase 10.5 Governance Layer
 * 
 * SELF-STABILITY LAYER
 * 
 * Key Principle:
 *   Monitor Phoenix ITSELF, not the tasks.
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
  DriftType,
  DriftSeverity,
  DriftInfo,
  DriftDetectionResult,
  ObjectiveConstraint,
  ObjectiveViolation,
  ObjectiveGuardResult,
  OptimizationImbalance,
} from './governance_types';

export type {
  BehaviorSnapshot,
  BehaviorBaseline,
  AutonomyValue,
  ValueHistoryEntry,
  GovernanceState,
  GovernanceConfig,
  GovernanceHealthReport,
  GovernanceAction,
} from './governance_types';

export { DEFAULT_GOVERNANCE_CONFIG } from './governance_types';

// ============================================
// COMPONENTS
// ============================================

export {
  BehaviorMonitor,
  getBehaviorMonitor,
  createBehaviorMonitor,
} from './behavior_monitor';

export {
  DriftDetector,
  getDriftDetector,
  createDriftDetector,
  type DriftDetectionConfig,
  DEFAULT_DRIFT_CONFIG,
} from './drift_detector';

export {
  ObjectiveGuard,
  getObjectiveGuard,
  createObjectiveGuard,
  type ObjectiveGuardConfig,
  DEFAULT_OBJECTIVE_GUARD_CONFIG,
} from './objective_guard';

export {
  ValueTracker,
  getValueTracker,
  createValueTracker,
  type ValueTrackingConfig,
  DEFAULT_VALUE_TRACKING_CONFIG,
} from './value_tracker';

export {
  GovernanceController,
  getGovernanceController,
  createGovernanceController,
  getGovernanceStatus,
  initializeGovernance,
} from './governance_controller';

// ============================================
// CONVENIENCE FUNCTIONS
// ============================================

import { getGovernanceController } from './governance_controller';
import { getValueTracker } from './value_tracker';
import { getObjectiveGuard } from './objective_guard';
import { getDriftDetector } from './drift_detector';
import { getBehaviorMonitor } from './behavior_monitor';

/**
 * Get complete governance status
 */
export function getCompleteGovernanceStatus() {
  const controller = getGovernanceController();
  const tracker = getValueTracker();
  const guard = getObjectiveGuard();
  const detector = getDriftDetector();
  const monitor = getBehaviorMonitor();
  
  return {
    enabled: controller.isEnabled(),
    state: controller.getState(),
    health: controller.getHealthReport(),
    value: tracker.isAutonomyValuable(),
    objectives: guard.getDimensionStatus(),
    drifts: detector.getActiveDrifts(),
    behavior: monitor.getStatistics(),
  };
}

/**
 * Check if agent is healthy
 */
export function isAgentHealthy(): {
  healthy: boolean;
  issues: string[];
  score: number;
} {
  const health = getGovernanceController().getHealthReport();
  const issues: string[] = [];
  let score = 1.0;
  
  // Check each component
  if (health.components.behaviorMonitor.status !== 'ok') {
    issues.push('Behavior monitor issues');
    score -= 0.2;
  }
  
  if (health.components.driftDetector.activeDrifts > 0) {
    issues.push(`${health.components.driftDetector.activeDrifts} active drifts`);
    score -= 0.1 * health.components.driftDetector.activeDrifts;
  }
  
  if (health.components.objectiveGuard.violations > 0) {
    issues.push(`${health.components.objectiveGuard.violations} objective violations`);
    score -= 0.15 * health.components.objectiveGuard.violations;
  }
  
  if (health.components.valueTracker.netValue < 0) {
    issues.push('Negative autonomy value');
    score -= 0.2;
  }
  
  return {
    healthy: score >= 0.7,
    issues,
    score: Math.max(0, score),
  };
}

/**
 * Emergency governance stop
 */
export function emergencyGovernanceStop(reason: string): {
  stopped: boolean;
  reason: string;
  timestamp: Date;
} {
  const controller = getGovernanceController();
  controller.stopMonitoring();
  controller.disable();
  
  return {
    stopped: true,
    reason,
    timestamp: new Date(),
  };
}

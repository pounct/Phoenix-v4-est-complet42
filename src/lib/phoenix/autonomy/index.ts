/**
 * Phoenix v4 - Phase 10 Autonomy Layer
 * 
 * CONTROLLED INITIATIVE ARCHITECTURE
 * 
 * Core Principle:
 *   Autonomy = Opportunity Detector
 *   Phoenix = Decision Authority
 * 
 *   Autonomy PROPOSES
 *   Phoenix DISPOSES
 * 
 * The 5 Absolute Rules:
 *   1. Autonomy NEVER executes - only proposes
 *   2. Phoenix ALWAYS approves - no bypass
 *   3. Autonomy NEVER modifies strategy directly
 *   4. Autonomy NEVER touches memory directly
 *   5. Autonomy must be INSTANTLY disableable
 */

// ============================================
// TYPES
// ============================================

export type {
  GoalType,
  GoalPriority,
  GoalRiskLevel,
  GoalStatus,
  PhoenixGoal,
  GoalTrigger,
  GoalOutcome,
  GoalEvaluation,
  GoalHistoryEntry,
  AutonomySignal,
  AutonomyRiskLimits,
  AutonomyPolicy,
  InitiativeLimits,
  AutonomyState,
  AutonomyCycleResult,
  AutonomyHealthReport,
} from './autonomy_types';

export {
  DEFAULT_RISK_LIMITS,
  DEFAULT_AUTONOMY_POLICY,
  DEFAULT_INITIATIVE_LIMITS,
} from './autonomy_types';

// ============================================
// GOAL MEMORY
// ============================================

export {
  GoalMemory,
  getGoalMemory,
  createGoalMemory,
  type GoalMemoryConfig,
  DEFAULT_GOAL_MEMORY_CONFIG,
} from './goal_memory';

// ============================================
// GOAL GENERATOR
// ============================================

export {
  GoalGenerator,
  getGoalGenerator,
  createGoalGenerator,
  type GenerationContext,
  type GenerationResult,
  type GoalTemplate,
} from './goal_generator';

// ============================================
// GOAL EVALUATOR
// ============================================

export {
  GoalEvaluator,
  getGoalEvaluator,
  createGoalEvaluator,
  EVALUATION_WEIGHTS,
  type EvaluationThresholds,
  DEFAULT_EVALUATION_THRESHOLDS,
} from './goal_evaluator';

// ============================================
// RISK GUARD
// ============================================

export {
  RiskGuard,
  getRiskGuard,
  createRiskGuard,
  type RiskCheckResult,
} from './risk_guard';

// ============================================
// INITIATIVE LIMITER
// ============================================

export {
  InitiativeLimiter,
  getInitiativeLimiter,
  createInitiativeLimiter,
  type RateCheckResult,
} from './initiative_limiter';

// ============================================
// AUTONOMY POLICY
// ============================================

export {
  AutonomyPolicyManager,
  getAutonomyPolicy,
  createAutonomyPolicyManager,
  isAutonomyEnabled,
  setAutonomyEnabled,
  emergencyDisableAutonomy,
  type PolicyCheckResult,
} from './autonomy_policy';

// ============================================
// AUTONOMY CONTROLLER
// ============================================

export {
  AutonomyController,
  getAutonomyController,
  createAutonomyController,
  type AutonomyControllerConfig,
  DEFAULT_CONTROLLER_CONFIG,
} from './autonomy_controller';

// ============================================
// CONVENIENCE FUNCTIONS
// ============================================

import { getAutonomyController } from './autonomy_controller';
import { isAutonomyEnabled, emergencyDisableAutonomy } from './autonomy_policy';
import { getGoalMemory } from './goal_memory';

/**
 * Get autonomy status summary
 */
export function getAutonomyStatus() {
  const controller = getAutonomyController();
  return {
    enabled: isAutonomyEnabled(),
    state: controller.getState(),
    health: controller.getHealthReport(),
    pendingGoals: controller.getPendingGoals(),
    activeGoals: controller.getActiveGoals(),
  };
}

/**
 * Initialize autonomy layer
 */
export function initializeAutonomy() {
  const controller = getAutonomyController();
  controller.enable();
  
  return {
    controller,
    status: getAutonomyStatus(),
  };
}

/**
 * Emergency stop autonomy
 */
export function emergencyStopAutonomy(reason: string) {
  const controller = getAutonomyController();
  emergencyDisableAutonomy();
  controller.pause(reason);
  
  return {
    stopped: true,
    reason,
    timestamp: new Date(),
  };
}

/**
 * Approve a goal (called by Phoenix)
 */
export function approveGoal(goalId: string) {
  const controller = getAutonomyController();
  const memory = getGoalMemory();
  const goal = memory.getGoal(goalId);
  
  if (goal) {
    controller.approveGoal(goal);
    return { approved: true, goal };
  }
  
  return { approved: false, reason: 'Goal not found' };
}

/**
 * Reject a goal (called by Phoenix)
 */
export function rejectGoal(goalId: string, reason: string) {
  const controller = getAutonomyController();
  controller.rejectGoal(goalId, reason);
  
  return { rejected: true, goalId, reason };
}

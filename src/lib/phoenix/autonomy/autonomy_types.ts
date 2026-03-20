/**
 * Phoenix v4 - Phase 10 Autonomy Types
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
 * Critical Rules:
 *   1. Autonomy NEVER executes - only proposes
 *   2. Phoenix ALWAYS approves - no bypass
 *   3. Autonomy NEVER modifies strategy directly
 *   4. Autonomy NEVER touches memory directly
 *   5. Autonomy must be INSTANTLY disableable
 */

import type { StrategyName } from '../strategy';

// ============================================
// GOAL TYPES
// ============================================

/**
 * Goal Type
 * 
 * Categories of autonomous goals.
 * Each type has different risk/impact profile.
 */
export type GoalType =
  | 'user'           // User-requested (highest priority)
  | 'optimization'   // Performance/cost optimization
  | 'maintenance'    // System maintenance tasks
  | 'investigation'  // Anomaly investigation
  | 'learning'       // Learning improvement
  | 'recovery';      // Failure recovery

/**
 * Goal Priority Level
 */
export type GoalPriority = 'critical' | 'high' | 'medium' | 'low';

/**
 * Goal Risk Level
 */
export type GoalRiskLevel = 'low' | 'medium' | 'high' | 'critical';

/**
 * Goal Status
 */
export type GoalStatus =
  | 'pending'      // Awaiting evaluation
  | 'approved'     // Approved by Phoenix
  | 'rejected'     // Rejected (with reason)
  | 'executing'    // Currently being executed
  | 'completed'    // Successfully completed
  | 'failed';      // Execution failed

// ============================================
// PHOENIX GOAL
// ============================================

/**
 * Phoenix Goal
 * 
 * THE core structure for autonomous initiatives.
 * 
 * Important: Goal must be:
 *   - Evaluable (can score expected value)
 *   - Rejectable (can be denied)
 *   - Traceable (full history)
 */
export interface PhoenixGoal {
  // Identification
  id: string;
  type: GoalType;
  createdAt: Date;
  
  // Description
  title: string;
  description: string;
  rationale: string;  // WHY this goal was proposed
  
  // Scoring
  priority: GoalPriority;
  riskLevel: GoalRiskLevel;
  expectedValue: number;      // 0-1, estimated benefit
  successProbability: number; // 0-1, estimated success
  costEstimate: number;       // Estimated execution cost
  confidence: number;         // 0-1, confidence in estimates
  
  // Strategic alignment
  strategicAlignment: number; // 0-1, alignment with current objectives
  urgencyScore: number;       // 0-1, how time-sensitive
  
  // Execution plan
  suggestedStrategy?: StrategyName;
  estimatedDuration: number;  // ms
  dependencies: string[];     // Other goal IDs
  
  // Constraints
  constraints: {
    maxCost: number;
    maxDuration: number;
    requiredCapabilities: string[];
    forbiddenActions: string[];
  };
  
  // Source tracking
  source: {
    trigger: GoalTrigger;
    signals: string[];        // IDs of signals that triggered this
    context: Record<string, unknown>;
  };
  
  // Status
  status: GoalStatus;
  rejectionReason?: string;
  approvedAt?: Date;
  approvedBy?: 'phoenix' | 'user' | 'system';
  
  // Outcome (filled after execution)
  outcome?: GoalOutcome;
}

/**
 * Goal Trigger
 * 
 * What triggered the goal proposal.
 */
export type GoalTrigger =
  | 'learning_signal'       // Learning detected opportunity
  | 'cost_anomaly'          // Cost spike detected
  | 'performance_drop'      // Performance degradation
  | 'repeated_failure'      // Pattern of failures
  | 'unused_capability'     // Capability underutilization
  | 'optimization_signal'   // Optimization opportunity
  | 'maintenance_due'       // Scheduled maintenance
  | 'user_request'          // User-initiated
  | 'system_initiated';     // System-initiated

/**
 * Goal Outcome
 * 
 * Result of goal execution.
 */
export interface GoalOutcome {
  success: boolean;
  actualCost: number;
  actualDuration: number;
  valueGenerated: number;    // 0-1, actual benefit
  qualityScore: number;
  lessons: string[];
  sideEffects: string[];
  completedAt: Date;
}

// ============================================
// GOAL EVALUATION
// ============================================

/**
 * Goal Evaluation Result
 */
export interface GoalEvaluation {
  goalId: string;
  
  // Composite score
  totalScore: number;
  
  // Component scores
  valueScore: number;        // 0.35 weight
  successScore: number;      // 0.25 weight
  alignmentScore: number;    // 0.20 weight
  costScore: number;         // 0.20 weight
  
  // Recommendation
  recommendation: 'approve' | 'reject' | 'defer' | 'investigate';
  reason: string;
  
  // Risk assessment
  riskAssessment: {
    level: GoalRiskLevel;
    factors: string[];
    mitigations: string[];
  };
  
  // Conflicts
  conflicts: Array<{
    type: 'duplicate' | 'dependency' | 'resource' | 'policy';
    description: string;
    conflictingGoalId?: string;
  }>;
  
  // Timestamp
  evaluatedAt: Date;
}

// ============================================
// GOAL HISTORY
// ============================================

/**
 * Goal History Entry
 * 
 * Track outcomes for learning.
 */
export interface GoalHistoryEntry {
  goalId: string;
  goalType: GoalType;
  
  // Scores
  predictedValue: number;
  actualValue: number;
  predictionAccuracy: number;
  
  // Execution
  cost: number;
  duration: number;
  success: boolean;
  
  // Timestamps
  proposedAt: Date;
  executedAt: Date;
  completedAt: Date;
  
  // Outcome
  outcome: 'success' | 'partial' | 'failure' | 'aborted';
}

// ============================================
// AUTONOMY SIGNALS
// ============================================

/**
 * Autonomy Signal
 * 
 * Internal signal that may trigger goal generation.
 */
export interface AutonomySignal {
  id: string;
  timestamp: Date;
  
  // Signal type
  type: GoalTrigger;
  severity: 'info' | 'warning' | 'critical';
  
  // Content
  source: string;
  message: string;
  
  // Data
  data: {
    metrics?: Record<string, number>;
    patterns?: string[];
    recommendations?: string[];
  };
  
  // Processing
  processed: boolean;
  goalGenerated: boolean;
  generatedGoalId?: string;
}

// ============================================
// RISK & LIMITS
// ============================================

/**
 * Autonomy Risk Limits
 * 
 * Hard limits for autonomous behavior.
 */
export interface AutonomyRiskLimits {
  // Active goals
  maxActiveGoals: number;
  maxGoalsPerType: Record<GoalType, number>;
  
  // Budget
  maxBudgetRatio: number;          // % of total budget for autonomy
  maxCostPerGoal: number;
  
  // Risk
  maxRiskLevel: GoalRiskLevel;      // Highest allowed risk level
  requireApprovalAboveCost: number; // Cost threshold for approval
  
  // Timing
  minTimeBetweenGoals: number;      // ms
  maxGoalsPerHour: number;
  maxGoalsPerDay: number;
  
  // Forbidden
  forbiddenActionTypes: string[];
  forbiddenDomains: string[];
}

export const DEFAULT_RISK_LIMITS: AutonomyRiskLimits = {
  maxActiveGoals: 3,
  maxGoalsPerType: {
    user: 5,
    optimization: 2,
    maintenance: 1,
    investigation: 2,
    learning: 1,
    recovery: 2,
  },
  
  maxBudgetRatio: 0.10,        // 10% max for autonomy
  maxCostPerGoal: 0.05,        // $0.05 max per goal
  
  maxRiskLevel: 'medium',      // No high/critical risk autonomous
  requireApprovalAboveCost: 0.02,
  
  minTimeBetweenGoals: 30 * 60 * 1000, // 30 minutes
  maxGoalsPerHour: 2,
  maxGoalsPerDay: 10,
  
  forbiddenActionTypes: [
    'data_deletion',
    'external_api_write',
    'security_change',
    'configuration_rewrite',
    'user_domain_interference',
  ],
  forbiddenDomains: [
    'user_decisions',
    'external_actions',
    'security',
    'billing',
  ],
};

// ============================================
// POLICY
// ============================================

/**
 * Autonomy Policy
 * 
 * Whitelist/blacklist for autonomous actions.
 */
export interface AutonomyPolicy {
  // Enabled
  enabled: boolean;
  
  // Allowed domains
  allowedDomains: string[];
  
  // Forbidden domains (overrides allowed)
  forbiddenDomains: string[];
  
  // Allowed goal types
  allowedGoalTypes: GoalType[];
  
  // Allowed actions
  allowedActions: string[];
  
  // Forbidden actions
  forbiddenActions: string[];
  
  // Approval requirements
  requireApproval: {
    forHighRisk: boolean;
    forHighCost: boolean;
    forUserDomain: boolean;
    always: boolean;
  };
  
  // Time restrictions
  timeRestrictions: {
    allowedHours?: { start: number; end: number };
    blackoutPeriods?: Array<{ start: Date; end: Date; reason: string }>;
  };
}

export const DEFAULT_AUTONOMY_POLICY: AutonomyPolicy = {
  enabled: true,
  
  allowedDomains: [
    'performance_optimization',
    'cost_optimization',
    'retry_improvements',
    'strategy_tuning',
    'caching_improvements',
    'internal_maintenance',
  ],
  
  forbiddenDomains: [
    'user_decisions',
    'external_actions',
    'data_deletion',
    'configuration_rewrite',
    'security_changes',
  ],
  
  allowedGoalTypes: [
    'optimization',
    'maintenance',
    'investigation',
    'learning',
    'recovery',
  ],
  
  allowedActions: [
    'analyze_performance',
    'suggest_optimization',
    'investigate_anomaly',
    'tune_parameters',
    'clear_cache',
    'retry_failed',
  ],
  
  forbiddenActions: [
    'delete_data',
    'modify_security',
    'contact_external',
    'change_billing',
    'override_user',
  ],
  
  requireApproval: {
    forHighRisk: true,
    forHighCost: true,
    forUserDomain: true,
    always: false,
  },
  
  timeRestrictions: {
    allowedHours: { start: 0, end: 24 }, // 24/7 by default
    blackoutPeriods: [],
  },
};

// ============================================
// INITIATIVE LIMITS
// ============================================

/**
 * Initiative Limits
 * 
 * Rate limiting for autonomous initiatives.
 */
export interface InitiativeLimits {
  // Per-execution limit
  minExecutionsBetweenInitiatives: number;
  
  // Per-time limit
  minTimeBetweenInitiatives: number;  // ms
  
  // Quotas
  hourlyQuota: number;
  dailyQuota: number;
  weeklyQuota: number;
  
  // Burst protection
  maxBurstSize: number;
  burstCooldown: number;
}

export const DEFAULT_INITIATIVE_LIMITS: InitiativeLimits = {
  minExecutionsBetweenInitiatives: 100,
  minTimeBetweenInitiatives: 60 * 60 * 1000, // 1 hour
  
  hourlyQuota: 2,
  dailyQuota: 10,
  weeklyQuota: 50,
  
  maxBurstSize: 1,  // No bursts
  burstCooldown: 30 * 60 * 1000, // 30 minutes
};

// ============================================
// AUTONOMY STATE
// ============================================

/**
 * Autonomy State
 * 
 * Complete state of the autonomy system.
 */
export interface AutonomyState {
  // Status
  enabled: boolean;
  paused: boolean;
  pauseReason?: string;
  
  // Current goals
  activeGoals: PhoenixGoal[];
  pendingGoals: PhoenixGoal[];
  recentCompleted: PhoenixGoal[];
  
  // Statistics
  statistics: {
    goalsProposed: number;
    goalsApproved: number;
    goalsRejected: number;
    goalsCompleted: number;
    goalsFailed: number;
    valueGenerated: number;
    costSpent: number;
    efficiency: number;
  };
  
  // Health
  health: {
    status: 'healthy' | 'warning' | 'critical' | 'disabled';
    lastCycle: Date;
    consecutiveFailures: number;
    warnings: string[];
  };
  
  // Rate tracking
  rateTracking: {
    goalsThisHour: number;
    goalsThisDay: number;
    goalsThisWeek: number;
    lastGoalTime: Date | null;
    executionsSinceLastGoal: number;
  };
}

// ============================================
// AUTONOMY RESULT
// ============================================

/**
 * Autonomy Cycle Result
 * 
 * Result of running an autonomy cycle.
 */
export interface AutonomyCycleResult {
  timestamp: Date;
  
  // Signals detected
  signalsDetected: number;
  signalsProcessed: number;
  
  // Goals
  goalsGenerated: number;
  goalsEvaluated: number;
  goalsApproved: number;
  goalsRejected: number;
  
  // Actions
  goalsSubmitted: PhoenixGoal[];
  goalsBlocked: Array<{ goal: PhoenixGoal; reason: string }>;
  
  // Health
  healthStatus: 'healthy' | 'warning' | 'critical';
  warnings: string[];
}

// ============================================
// HEALTH REPORT
// ============================================

/**
 * Autonomy Health Report
 */
export interface AutonomyHealthReport {
  status: 'healthy' | 'warning' | 'critical' | 'disabled';
  
  // Metrics
  metrics: {
    valueGenerated: number;
    costSpent: number;
    efficiency: number;          // value / cost
    approvalRate: number;        // approved / proposed
    successRate: number;         // completed / approved
  };
  
  // Status
  activeGoals: number;
  pendingGoals: number;
  
  // Issues
  issues: Array<{
    type: 'low_efficiency' | 'high_rejection' | 'high_failure' | 'budget_exceeded';
    severity: 'warning' | 'critical';
    message: string;
  }>;
  
  // Recommendation
  recommendation: 'continue' | 'pause' | 'disable' | 'investigate';
  reason: string;
  
  // Timestamp
  generatedAt: Date;
}

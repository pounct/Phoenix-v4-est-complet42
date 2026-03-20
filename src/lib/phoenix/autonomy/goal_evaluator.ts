/**
 * Phoenix v4 - Goal Evaluator
 * 
 * GOAL SCORING AND FILTERING
 * 
 * THE MOST IMPORTANT MODULE
 * 
 * This module decides what Phoenix IGNORES.
 * 
 * Key Principle:
 *   90% of goals SHOULD be rejected.
 *   A good agent rejects a lot.
 * 
 * Score Formula:
 *   goalScore = 
 *     0.35 * expectedValue +
 *     0.25 * successProbability +
 *     0.20 * strategicAlignment +
 *     0.20 * (1 - normalizedCost)
 * 
 * Reject if:
 *   - Low value
 *   - High risk
 *   - Low confidence
 *   - Duplicate goal
 *   - Policy violation
 */

import type {
  PhoenixGoal,
  GoalEvaluation,
  GoalRiskLevel,
} from './autonomy_types';
import { getGoalMemory, GoalMemory } from './goal_memory';
import type { AutonomyPolicy } from './autonomy_types';
import { DEFAULT_AUTONOMY_POLICY } from './autonomy_types';

// ============================================
// EVALUATION WEIGHTS
// ============================================

export const EVALUATION_WEIGHTS = {
  expectedValue: 0.35,
  successProbability: 0.25,
  strategicAlignment: 0.20,
  costEfficiency: 0.20,
} as const;

// ============================================
// EVALUATION THRESHOLDS
// ============================================

export interface EvaluationThresholds {
  // Minimum score to approve
  minApprovalScore: number;
  
  // Maximum cost allowed
  maxCostAllowed: number;
  
  // Maximum risk level allowed
  maxRiskLevel: GoalRiskLevel;
  
  // Minimum confidence required
  minConfidence: number;
  
  // Minimum success probability
  minSuccessProbability: number;
  
  // Maximum active goals of same type
  maxActivePerType: number;
  
  // Duplicate similarity threshold
  duplicateThreshold: number;
}

export const DEFAULT_EVALUATION_THRESHOLDS: EvaluationThresholds = {
  minApprovalScore: 0.6,
  maxCostAllowed: 0.10,
  maxRiskLevel: 'medium',
  minConfidence: 0.5,
  minSuccessProbability: 0.4,
  maxActivePerType: 2,
  duplicateThreshold: 0.8,
};

// ============================================
// GOAL EVALUATOR
// ============================================

export class GoalEvaluator {
  private memory: GoalMemory;
  private policy: AutonomyPolicy;
  private thresholds: EvaluationThresholds;
  
  constructor(
    memory?: GoalMemory,
    policy?: AutonomyPolicy,
    thresholds?: Partial<EvaluationThresholds>
  ) {
    this.memory = memory || getGoalMemory();
    this.policy = policy || DEFAULT_AUTONOMY_POLICY;
    this.thresholds = { ...DEFAULT_EVALUATION_THRESHOLDS, ...thresholds };
  }
  
  // ============================================
  // MAIN API
  // ============================================
  
  /**
   * Evaluate a goal
   * 
   * Returns comprehensive evaluation with recommendation.
   */
  evaluate(goal: PhoenixGoal): GoalEvaluation {
    // Calculate component scores
    const valueScore = this.calculateValueScore(goal);
    const successScore = this.calculateSuccessScore(goal);
    const alignmentScore = this.calculateAlignmentScore(goal);
    const costScore = this.calculateCostScore(goal);
    
    // Calculate total score
    const totalScore = 
      valueScore * EVALUATION_WEIGHTS.expectedValue +
      successScore * EVALUATION_WEIGHTS.successProbability +
      alignmentScore * EVALUATION_WEIGHTS.strategicAlignment +
      costScore * EVALUATION_WEIGHTS.costEfficiency;
    
    // Assess risk
    const riskAssessment = this.assessRisk(goal);
    
    // Check for conflicts
    const conflicts = this.findConflicts(goal);
    
    // Determine recommendation
    const recommendation = this.determineRecommendation(
      goal,
      totalScore,
      riskAssessment,
      conflicts
    );
    
    return {
      goalId: goal.id,
      totalScore,
      valueScore,
      successScore,
      alignmentScore,
      costScore,
      recommendation: recommendation.decision,
      reason: recommendation.reason,
      riskAssessment,
      conflicts,
      evaluatedAt: new Date(),
    };
  }
  
  /**
   * Evaluate multiple goals
   */
  evaluateAll(goals: PhoenixGoal[]): GoalEvaluation[] {
    return goals.map(goal => this.evaluate(goal));
  }
  
  /**
   * Filter goals by approval
   */
  filterApproved(goals: PhoenixGoal[]): PhoenixGoal[] {
    return goals.filter(goal => {
      const evaluation = this.evaluate(goal);
      return evaluation.recommendation === 'approve';
    });
  }
  
  /**
   * Get top goals by score
   */
  getTopGoals(goals: PhoenixGoal[], count: number): PhoenixGoal[] {
    const evaluations = this.evaluateAll(goals);
    
    return evaluations
      .filter(e => e.recommendation !== 'reject')
      .sort((a, b) => b.totalScore - a.totalScore)
      .slice(0, count)
      .map(e => goals.find(g => g.id === e.goalId)!)
      .filter(Boolean);
  }
  
  // ============================================
  // SCORE CALCULATIONS
  // ============================================
  
  /**
   * Calculate value score
   * 
   * How valuable is this goal?
   */
  private calculateValueScore(goal: PhoenixGoal): number {
    // Base score from expected value
    let score = goal.expectedValue;
    
    // Adjust by urgency
    score *= (0.7 + 0.3 * goal.urgencyScore);
    
    // Adjust by priority
    const priorityMultiplier: Record<string, number> = {
      critical: 1.2,
      high: 1.1,
      medium: 1.0,
      low: 0.8,
    };
    score *= priorityMultiplier[goal.priority] || 1.0;
    
    return Math.min(1, Math.max(0, score));
  }
  
  /**
   * Calculate success probability score
   * 
   * How likely is this goal to succeed?
   */
  private calculateSuccessScore(goal: PhoenixGoal): number {
    // Base score from success probability
    let score = goal.successProbability;
    
    // Adjust by confidence
    score *= goal.confidence;
    
    // Adjust by historical success rate for this type
    const historyStats = this.memory.getHistoryStatistics();
    if (historyStats.totalAttempts > 0) {
      const typeHistory = this.memory.getHistoryForType(goal.type);
      if (typeHistory.length > 0) {
        const typeSuccessRate = typeHistory.filter(h => h.success).length / typeHistory.length;
        score = score * 0.7 + typeSuccessRate * 0.3;
      }
    }
    
    return Math.min(1, Math.max(0, score));
  }
  
  /**
   * Calculate strategic alignment score
   * 
   * How well does this align with current objectives?
   */
  private calculateAlignmentScore(goal: PhoenixGoal): number {
    // Base score from strategic alignment field
    let score = goal.strategicAlignment;
    
    // Boost if related to performance optimization (key objective)
    if (goal.type === 'optimization') {
      score *= 1.1;
    }
    
    // Boost if related to recovery (stability objective)
    if (goal.type === 'recovery') {
      score *= 1.15;
    }
    
    // Reduce if learning type (lower priority)
    if (goal.type === 'learning') {
      score *= 0.9;
    }
    
    return Math.min(1, Math.max(0, score));
  }
  
  /**
   * Calculate cost score
   * 
   * Lower cost = higher score
   */
  private calculateCostScore(goal: PhoenixGoal): number {
    // Normalize cost (assume max cost is $0.10)
    const normalizedCost = Math.min(1, goal.costEstimate / 0.10);
    
    // Invert (lower cost = higher score)
    return 1 - normalizedCost;
  }
  
  // ============================================
  // RISK ASSESSMENT
  // ============================================
  
  /**
   * Assess risk level and factors
   */
  private assessRisk(goal: PhoenixGoal): GoalEvaluation['riskAssessment'] {
    const factors: string[] = [];
    const mitigations: string[] = [];
    
    // Check cost risk
    if (goal.costEstimate > 0.05) {
      factors.push('High estimated cost');
      mitigations.push('Set strict cost limit');
    }
    
    // Check confidence risk
    if (goal.confidence < 0.6) {
      factors.push('Low confidence in estimates');
      mitigations.push('Gather more data before execution');
    }
    
    // Check success probability risk
    if (goal.successProbability < 0.5) {
      factors.push('Low success probability');
      mitigations.push('Consider alternative approaches');
    }
    
    // Check execution duration risk
    if (goal.estimatedDuration > 5000) {
      factors.push('Long execution time');
      mitigations.push('Implement timeout');
    }
    
    // Check risk level from goal
    let level = goal.riskLevel;
    if (factors.length >= 3) {
      level = 'high';
    } else if (factors.length >= 1) {
      level = level === 'low' ? 'medium' : level;
    }
    
    return { level, factors, mitigations };
  }
  
  // ============================================
  // CONFLICT DETECTION
  // ============================================
  
  /**
   * Find conflicts with existing goals
   */
  private findConflicts(goal: PhoenixGoal): GoalEvaluation['conflicts'] {
    const conflicts: GoalEvaluation['conflicts'] = [];
    
    // Check for duplicates
    const duplicate = this.memory.findDuplicate(goal);
    if (duplicate) {
      conflicts.push({
        type: 'duplicate',
        description: `Similar goal already exists: "${duplicate.title}"`,
        conflictingGoalId: duplicate.id,
      });
    }
    
    // Check for too many active goals of same type
    const sameTypeGoals = this.memory.getGoalsByType(goal.type);
    const activeSameType = sameTypeGoals.filter(
      g => g.status === 'pending' || g.status === 'approved' || g.status === 'executing'
    );
    
    if (activeSameType.length >= this.thresholds.maxActivePerType) {
      conflicts.push({
        type: 'resource',
        description: `Too many active ${goal.type} goals (${activeSameType.length})`,
      });
    }
    
    // Check dependencies
    for (const depId of goal.dependencies) {
      const depGoal = this.memory.getGoal(depId);
      if (depGoal && depGoal.status !== 'completed') {
        conflicts.push({
          type: 'dependency',
          description: `Depends on incomplete goal: ${depGoal.title}`,
          conflictingGoalId: depId,
        });
      }
    }
    
    return conflicts;
  }
  
  // ============================================
  // RECOMMENDATION
  // ============================================
  
  /**
   * Determine final recommendation
   */
  private determineRecommendation(
    goal: PhoenixGoal,
    totalScore: number,
    riskAssessment: GoalEvaluation['riskAssessment'],
    conflicts: GoalEvaluation['conflicts']
  ): { decision: GoalEvaluation['recommendation']; reason: string } {
    // Rule 1: Reject if duplicate
    const duplicateConflict = conflicts.find(c => c.type === 'duplicate');
    if (duplicateConflict) {
      return { decision: 'reject', reason: duplicateConflict.description };
    }
    
    // Rule 2: Reject if too many conflicts
    if (conflicts.length > 2) {
      return { decision: 'reject', reason: `Too many conflicts (${conflicts.length})` };
    }
    
    // Rule 3: Reject if high risk
    const riskOrder: GoalRiskLevel[] = ['low', 'medium', 'high', 'critical'];
    if (riskOrder.indexOf(riskAssessment.level) > riskOrder.indexOf(this.thresholds.maxRiskLevel)) {
      return { decision: 'reject', reason: `Risk level (${riskAssessment.level}) exceeds maximum allowed (${this.thresholds.maxRiskLevel})` };
    }
    
    // Rule 4: Reject if critical risk regardless
    if (goal.riskLevel === 'critical') {
      return { decision: 'reject', reason: 'Critical risk level not allowed for autonomous execution' };
    }
    
    // Rule 5: Reject if low score
    if (totalScore < this.thresholds.minApprovalScore) {
      return { decision: 'reject', reason: `Score (${totalScore.toFixed(2)}) below minimum (${this.thresholds.minApprovalScore})` };
    }
    
    // Rule 6: Reject if low confidence
    if (goal.confidence < this.thresholds.minConfidence) {
      return { decision: 'reject', reason: `Confidence (${goal.confidence.toFixed(2)}) below minimum (${this.thresholds.minConfidence})` };
    }
    
    // Rule 7: Reject if low success probability
    if (goal.successProbability < this.thresholds.minSuccessProbability) {
      return { decision: 'reject', reason: `Success probability (${goal.successProbability.toFixed(2)}) below minimum (${this.thresholds.minSuccessProbability})` };
    }
    
    // Rule 8: Reject if cost too high
    if (goal.costEstimate > this.thresholds.maxCostAllowed) {
      return { decision: 'reject', reason: `Cost estimate ($${goal.costEstimate.toFixed(3)}) exceeds maximum ($${this.thresholds.maxCostAllowed.toFixed(3)})` };
    }
    
    // Rule 9: Check if domain is forbidden
    if (this.policy.forbiddenDomains.some(d => goal.description.toLowerCase().includes(d))) {
      return { decision: 'reject', reason: 'Goal involves forbidden domain' };
    }
    
    // Rule 10: Defer if needs investigation
    if (riskAssessment.factors.length >= 2 && totalScore < 0.75) {
      return { decision: 'defer', reason: 'Needs further investigation due to multiple risk factors' };
    }
    
    // Rule 11: Defer if dependency conflict
    const depConflict = conflicts.find(c => c.type === 'dependency');
    if (depConflict) {
      return { decision: 'defer', reason: depConflict.description };
    }
    
    // Rule 12: Approve if all checks pass
    return { decision: 'approve', reason: 'Goal passed all evaluation criteria' };
  }
  
  // ============================================
  // CONFIGURATION
  // ============================================
  
  /**
   * Update thresholds
   */
  updateThresholds(updates: Partial<EvaluationThresholds>): void {
    this.thresholds = { ...this.thresholds, ...updates };
  }
  
  /**
   * Get current thresholds
   */
  getThresholds(): EvaluationThresholds {
    return { ...this.thresholds };
  }
  
  /**
   * Update policy
   */
  updatePolicy(policy: AutonomyPolicy): void {
    this.policy = policy;
  }
  
  /**
   * Get statistics
   */
  getStatistics(): {
    evaluationsPerformed: number;
    approvalRate: number;
    averageScore: number;
    topRejectionReasons: Array<{ reason: string; count: number }>;
  } {
    // This would be tracked in a real implementation
    return {
      evaluationsPerformed: 0,
      approvalRate: 0,
      averageScore: 0,
      topRejectionReasons: [],
    };
  }
}

// ============================================
// SINGLETON
// ============================================

let instance: GoalEvaluator | null = null;

export function getGoalEvaluator(): GoalEvaluator {
  if (!instance) {
    instance = new GoalEvaluator();
  }
  return instance;
}

export function createGoalEvaluator(
  memory?: GoalMemory,
  policy?: AutonomyPolicy,
  thresholds?: Partial<EvaluationThresholds>
): GoalEvaluator {
  return new GoalEvaluator(memory, policy, thresholds);
}

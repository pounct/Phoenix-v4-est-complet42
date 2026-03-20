/**
 * Phoenix v4 - Risk Guard
 * 
 * SAFETY LIMITS FOR AUTONOMY
 * 
 * Critical Rules:
 *   - MAX autonomous goals active = 3
 *   - MAX cost budget = 10%
 *   - NO high risk goals autonomous
 *   - NO user domain interference
 * 
 * Without this guard:
 *   autonomy = catastrophe garantie
 */

import type {
  PhoenixGoal,
  AutonomyRiskLimits,
  GoalRiskLevel,
  GoalType,
} from './autonomy_types';
import { DEFAULT_RISK_LIMITS } from './autonomy_types';
import { getGoalMemory, GoalMemory } from './goal_memory';

// ============================================
// RISK CHECK RESULT
// ============================================

export interface RiskCheckResult {
  allowed: boolean;
  reason: string;
  
  // Detailed checks
  checks: {
    activeGoals: {
      passed: boolean;
      current: number;
      max: number;
    };
    budget: {
      passed: boolean;
      usedPercent: number;
      maxPercent: number;
    };
    riskLevel: {
      passed: boolean;
      current: GoalRiskLevel;
      max: GoalRiskLevel;
    };
    costLimit: {
      passed: boolean;
      estimated: number;
      max: number;
    };
    typeLimit: {
      passed: boolean;
      type: GoalType;
      current: number;
      max: number;
    };
    forbiddenActions: {
      passed: boolean;
      violations: string[];
    };
  };
  
  // Warnings
  warnings: string[];
  
  // Recommendations
  recommendations: string[];
}

// ============================================
// RISK GUARD
// ============================================

export class RiskGuard {
  private limits: AutonomyRiskLimits;
  private memory: GoalMemory;
  
  // Tracking
  private budgetUsed: number = 0;
  private goalsByType: Map<GoalType, number>;
  
  constructor(memory?: GoalMemory, limits?: Partial<AutonomyRiskLimits>) {
    this.memory = memory || getGoalMemory();
    this.limits = { ...DEFAULT_RISK_LIMITS, ...limits };
    this.goalsByType = new Map();
  }
  
  // ============================================
  // MAIN API
  // ============================================
  
  /**
   * Check if a goal passes all risk limits
   */
  checkGoal(goal: PhoenixGoal): RiskCheckResult {
    const warnings: string[] = [];
    const recommendations: string[] = [];
    
    // 1. Check active goals limit
    const activeGoals = this.memory.getActiveGoals();
    const activeGoalsCheck = {
      passed: activeGoals.length < this.limits.maxActiveGoals,
      current: activeGoals.length,
      max: this.limits.maxActiveGoals,
    };
    
    // 2. Check budget limit
    const budgetUsedPercent = this.calculateBudgetUsedPercent();
    const budgetCheck = {
      passed: budgetUsedPercent < this.limits.maxBudgetRatio * 100,
      usedPercent: budgetUsedPercent,
      maxPercent: this.limits.maxBudgetRatio * 100,
    };
    
    // 3. Check risk level
    const riskOrder: GoalRiskLevel[] = ['low', 'medium', 'high', 'critical'];
    const riskLevelCheck = {
      passed: riskOrder.indexOf(goal.riskLevel) <= riskOrder.indexOf(this.limits.maxRiskLevel),
      current: goal.riskLevel,
      max: this.limits.maxRiskLevel,
    };
    
    // 4. Check cost limit
    const costLimitCheck = {
      passed: goal.costEstimate <= this.limits.maxCostPerGoal,
      estimated: goal.costEstimate,
      max: this.limits.maxCostPerGoal,
    };
    
    // 5. Check type limit
    const currentTypeCount = this.getTypeCount(goal.type);
    const typeLimitCheck = {
      passed: currentTypeCount < (this.limits.maxGoalsPerType[goal.type] || 1),
      type: goal.type,
      current: currentTypeCount,
      max: this.limits.maxGoalsPerType[goal.type] || 1,
    };
    
    // 6. Check forbidden actions
    const violations = this.findForbiddenActions(goal);
    const forbiddenActionsCheck = {
      passed: violations.length === 0,
      violations,
    };
    
    // Build result
    const checks: RiskCheckResult['checks'] = {
      activeGoals: activeGoalsCheck,
      budget: budgetCheck,
      riskLevel: riskLevelCheck,
      costLimit: costLimitCheck,
      typeLimit: typeLimitCheck,
      forbiddenActions: forbiddenActionsCheck,
    };
    
    // Determine overall result
    const allPassed = Object.values(checks).every(c => c.passed);
    
    // Build reason
    let reason: string;
    if (allPassed) {
      reason = 'All risk checks passed';
    } else {
      const failedChecks = Object.entries(checks)
        .filter(([_, c]) => !c.passed)
        .map(([name]) => name);
      reason = `Failed checks: ${failedChecks.join(', ')}`;
    }
    
    // Add warnings
    if (budgetUsedPercent > this.limits.maxBudgetRatio * 50) {
      warnings.push(`Budget usage is high: ${budgetUsedPercent.toFixed(1)}%`);
    }
    if (activeGoals.length > this.limits.maxActiveGoals * 0.7) {
      warnings.push(`Approaching active goals limit: ${activeGoals.length}/${this.limits.maxActiveGoals}`);
    }
    if (goal.riskLevel === 'medium' && goal.costEstimate > 0.02) {
      warnings.push('Medium risk goal with significant cost');
    }
    
    // Add recommendations
    if (!costLimitCheck.passed) {
      recommendations.push('Consider breaking down into smaller goals');
    }
    if (!activeGoalsCheck.passed) {
      recommendations.push('Wait for existing goals to complete');
    }
    if (goal.riskLevel === 'high' || goal.riskLevel === 'critical') {
      recommendations.push('This goal requires manual approval');
    }
    
    return {
      allowed: allPassed,
      reason,
      checks,
      warnings,
      recommendations,
    };
  }
  
  /**
   * Quick check if goal is allowed
   */
  isGoalAllowed(goal: PhoenixGoal): boolean {
    return this.checkGoal(goal).allowed;
  }
  
  /**
   * Get high-risk goals that need approval
   */
  getGoalsNeedingApproval(goals: PhoenixGoal[]): PhoenixGoal[] {
    return goals.filter(goal => 
      goal.costEstimate > this.limits.requireApprovalAboveCost ||
      goal.riskLevel === 'high' ||
      goal.riskLevel === 'critical'
    );
  }
  
  // ============================================
  // BUDGET TRACKING
  // ============================================
  
  /**
   * Record cost spent on a goal
   */
  recordCost(cost: number): void {
    this.budgetUsed += cost;
  }
  
  /**
   * Get current budget usage
   */
  getBudgetUsage(): { used: number; limit: number; percent: number } {
    const limit = this.limits.maxBudgetRatio * 100; // Simplified
    return {
      used: this.budgetUsed,
      limit,
      percent: this.calculateBudgetUsedPercent(),
    };
  }
  
  /**
   * Reset budget (e.g., daily reset)
   */
  resetBudget(): void {
    this.budgetUsed = 0;
  }
  
  // ============================================
  // TYPE TRACKING
  // ============================================
  
  /**
   * Increment type count
   */
  incrementTypeCount(type: GoalType): void {
    const current = this.goalsByType.get(type) || 0;
    this.goalsByType.set(type, current + 1);
  }
  
  /**
   * Decrement type count
   */
  decrementTypeCount(type: GoalType): void {
    const current = this.goalsByType.get(type) || 0;
    this.goalsByType.set(type, Math.max(0, current - 1));
  }
  
  // ============================================
  // LIMITS MANAGEMENT
  // ============================================
  
  /**
   * Update limits
   */
  updateLimits(updates: Partial<AutonomyRiskLimits>): void {
    this.limits = { ...this.limits, ...updates };
  }
  
  /**
   * Get current limits
   */
  getLimits(): AutonomyRiskLimits {
    return { ...this.limits };
  }
  
  /**
   * Get statistics
   */
  getStatistics(): {
    activeGoals: number;
    budgetUsed: number;
    budgetPercent: number;
    goalsByType: Record<GoalType, number>;
    limitsActive: AutonomyRiskLimits;
  } {
    const byType: Record<GoalType, number> = {
      user: 0,
      optimization: 0,
      maintenance: 0,
      investigation: 0,
      learning: 0,
      recovery: 0,
    };
    
    for (const [type, count] of this.goalsByType) {
      byType[type] = count;
    }
    
    return {
      activeGoals: this.memory.getActiveGoals().length,
      budgetUsed: this.budgetUsed,
      budgetPercent: this.calculateBudgetUsedPercent(),
      goalsByType: byType,
      limitsActive: this.getLimits(),
    };
  }
  
  // ============================================
  // PRIVATE HELPERS
  // ============================================
  
  private calculateBudgetUsedPercent(): number {
    // Simplified: would track against actual session budget
    return Math.min(100, this.budgetUsed * 1000); // Scale for percentage
  }
  
  private getTypeCount(type: GoalType): number {
    // Count active goals of this type
    const goals = this.memory.getGoalsByType(type);
    return goals.filter(g => 
      g.status === 'pending' || 
      g.status === 'approved' || 
      g.status === 'executing'
    ).length;
  }
  
  private findForbiddenActions(goal: PhoenixGoal): string[] {
    const violations: string[] = [];
    const desc = goal.description.toLowerCase();
    
    for (const forbidden of this.limits.forbiddenActionTypes) {
      if (desc.includes(forbidden.replace('_', ' '))) {
        violations.push(forbidden);
      }
    }
    
    // Check constraints too
    for (const action of goal.constraints.forbiddenActions) {
      if (this.limits.forbiddenActionTypes.includes(action)) {
        violations.push(action);
      }
    }
    
    return violations;
  }
}

// ============================================
// SINGLETON
// ============================================

let instance: RiskGuard | null = null;

export function getRiskGuard(): RiskGuard {
  if (!instance) {
    instance = new RiskGuard();
  }
  return instance;
}

export function createRiskGuard(
  memory?: GoalMemory,
  limits?: Partial<AutonomyRiskLimits>
): RiskGuard {
  return new RiskGuard(memory, limits);
}

/**
 * Phoenix v4 - Autonomy Policy
 * 
 * WHITELIST / BLACKLIST FOR AUTONOMY
 * 
 * Critical Principle:
 *   Autonomy must have a SANDBOX DOMAIN
 * 
 * Allowed:
 *   - Performance optimization
 *   - Cost optimization
 *   - Retry improvements
 *   - Strategy tuning
 *   - Caching improvements
 * 
 * Forbidden:
 *   - User decisions
 *   - External actions
 *   - Data deletion
 *   - Configuration rewrite
 *   - Security changes
 */

import type {
  AutonomyPolicy,
  GoalType,
  GoalTrigger,
  PhoenixGoal,
} from './autonomy_types';
import { DEFAULT_AUTONOMY_POLICY } from './autonomy_types';

// ============================================
// POLICY CHECK RESULT
// ============================================

export interface PolicyCheckResult {
  allowed: boolean;
  reason: string;
  
  // Details
  checks: {
    domainAllowed: boolean;
    goalTypeAllowed: boolean;
    actionAllowed: boolean;
    timeAllowed: boolean;
    notForbidden: boolean;
  };
  
  // Violations
  violations: string[];
  
  // Requires approval?
  requiresApproval: boolean;
  approvalReason?: string;
}

// ============================================
// AUTONOMY POLICY MANAGER
// ============================================

export class AutonomyPolicyManager {
  private policy: AutonomyPolicy;
  
  constructor(policy?: AutonomyPolicy) {
    this.policy = policy || DEFAULT_AUTONOMY_POLICY;
  }
  
  // ============================================
  // MAIN API
  // ============================================
  
  /**
   * Check if a goal complies with policy
   */
  checkGoal(goal: PhoenixGoal): PolicyCheckResult {
    if (!this.policy.enabled) {
      return {
        allowed: false,
        reason: 'Autonomy is disabled by policy',
        checks: {
          domainAllowed: false,
          goalTypeAllowed: false,
          actionAllowed: false,
          timeAllowed: false,
          notForbidden: false,
        },
        violations: ['Autonomy disabled'],
        requiresApproval: false,
      };
    }
    
    const violations: string[] = [];
    const checks = {
      domainAllowed: this.isDomainAllowed(goal),
      goalTypeAllowed: this.isGoalTypeAllowed(goal.type),
      actionAllowed: this.isActionAllowed(goal),
      timeAllowed: this.isTimeAllowed(),
      notForbidden: !this.hasForbiddenContent(goal),
    };
    
    // Collect violations
    if (!checks.domainAllowed) violations.push('Domain not allowed');
    if (!checks.goalTypeAllowed) violations.push(`Goal type "${goal.type}" not allowed`);
    if (!checks.actionAllowed) violations.push('Action not allowed');
    if (!checks.timeAllowed) violations.push('Outside allowed time window');
    if (!checks.notForbidden) violations.push('Contains forbidden content');
    
    // Check if requires approval
    const requiresApproval = this.checkRequiresApproval(goal);
    
    // Overall allowed
    const allowed = Object.values(checks).every(Boolean);
    
    return {
      allowed,
      reason: allowed 
        ? 'Goal complies with all policy rules'
        : `Policy violations: ${violations.join(', ')}`,
      checks,
      violations,
      requiresApproval,
      approvalReason: requiresApproval ? this.getApprovalReason(goal) : undefined,
    };
  }
  
  /**
   * Quick check if goal is allowed
   */
  isGoalAllowed(goal: PhoenixGoal): boolean {
    return this.checkGoal(goal).allowed;
  }
  
  /**
   * Check if trigger is allowed
   */
  isTriggerAllowed(trigger: GoalTrigger): boolean {
    const triggerPolicy: Record<GoalTrigger, boolean> = {
      learning_signal: true,
      cost_anomaly: true,
      performance_drop: true,
      repeated_failure: true,
      unused_capability: true,
      optimization_signal: true,
      maintenance_due: true,
      user_request: true,
      system_initiated: true,
    };
    
    return triggerPolicy[trigger] ?? false;
  }
  
  // ============================================
  // DOMAIN CHECKS
  // ============================================
  
  /**
   * Check if domain is allowed
   */
  isDomainAllowed(goal: PhoenixGoal): boolean {
    const desc = goal.description.toLowerCase();
    
    // Check forbidden first (overrides)
    for (const forbidden of this.policy.forbiddenDomains) {
      if (desc.includes(forbidden.toLowerCase())) {
        return false;
      }
    }
    
    // Check if in allowed domains (if any specified)
    if (this.policy.allowedDomains.length > 0) {
      for (const allowed of this.policy.allowedDomains) {
        if (desc.includes(allowed.toLowerCase())) {
          return true;
        }
      }
      return false;
    }
    
    return true;
  }
  
  /**
   * Check if goal type is allowed
   */
  isGoalTypeAllowed(type: GoalType): boolean {
    return this.policy.allowedGoalTypes.includes(type);
  }
  
  /**
   * Check if action is allowed
   */
  isActionAllowed(goal: PhoenixGoal): boolean {
    const desc = goal.description.toLowerCase();
    
    // Check forbidden actions first
    for (const forbidden of this.policy.forbiddenActions) {
      if (desc.includes(forbidden.replace('_', ' '))) {
        return false;
      }
    }
    
    // Check if requires specific allowed action
    if (this.policy.allowedActions.length > 0) {
      for (const allowed of this.policy.allowedActions) {
        if (desc.includes(allowed.replace('_', ' '))) {
          return true;
        }
      }
    }
    
    // If no specific actions required, allow
    return true;
  }
  
  /**
   * Check if current time is allowed
   */
  isTimeAllowed(): boolean {
    const { timeRestrictions } = this.policy;
    
    // Check blackout periods
    if (timeRestrictions.blackoutPeriods) {
      const now = new Date();
      for (const period of timeRestrictions.blackoutPeriods) {
        if (now >= period.start && now <= period.end) {
          return false;
        }
      }
    }
    
    // Check allowed hours
    if (timeRestrictions.allowedHours) {
      const hour = new Date().getHours();
      const { start, end } = timeRestrictions.allowedHours;
      
      if (hour < start || hour >= end) {
        return false;
      }
    }
    
    return true;
  }
  
  /**
   * Check for forbidden content
   */
  hasForbiddenContent(goal: PhoenixGoal): boolean {
    const desc = goal.description.toLowerCase();
    const title = goal.title.toLowerCase();
    
    // Check forbidden domains
    for (const forbidden of this.policy.forbiddenDomains) {
      if (desc.includes(forbidden.toLowerCase()) || title.includes(forbidden.toLowerCase())) {
        return true;
      }
    }
    
    // Check forbidden actions
    for (const forbidden of this.policy.forbiddenActions) {
      const search = forbidden.replace('_', ' ');
      if (desc.includes(search) || title.includes(search)) {
        return true;
      }
    }
    
    return false;
  }
  
  // ============================================
  // APPROVAL CHECKS
  // ============================================
  
  /**
   * Check if goal requires approval
   */
  checkRequiresApproval(goal: PhoenixGoal): boolean {
    const { requireApproval } = this.policy;
    
    if (requireApproval.always) return true;
    if (requireApproval.forHighRisk && goal.riskLevel === 'high') return true;
    if (requireApproval.forHighCost && goal.costEstimate > 0.02) return true;
    if (requireApproval.forUserDomain && goal.type === 'user') return true;
    
    return false;
  }
  
  /**
   * Get reason for approval requirement
   */
  getApprovalReason(goal: PhoenixGoal): string {
    const { requireApproval } = this.policy;
    
    if (requireApproval.always) return 'All goals require approval';
    if (requireApproval.forHighRisk && goal.riskLevel === 'high') return 'High risk goal requires approval';
    if (requireApproval.forHighCost && goal.costEstimate > 0.02) return 'High cost goal requires approval';
    if (requireApproval.forUserDomain && goal.type === 'user') return 'User domain goal requires approval';
    
    return 'Manual approval required';
  }
  
  // ============================================
  // POLICY MANAGEMENT
  // ============================================
  
  /**
   * Update policy
   */
  updatePolicy(updates: Partial<AutonomyPolicy>): void {
    this.policy = { ...this.policy, ...updates };
  }
  
  /**
   * Get current policy
   */
  getPolicy(): AutonomyPolicy {
    return { ...this.policy };
  }
  
  /**
   * Enable autonomy
   */
  enable(): void {
    this.policy.enabled = true;
  }
  
  /**
   * Disable autonomy
   */
  disable(): void {
    this.policy.enabled = false;
  }
  
  /**
   * Check if autonomy is enabled
   */
  isEnabled(): boolean {
    return this.policy.enabled;
  }
  
  /**
   * Add allowed domain
   */
  addAllowedDomain(domain: string): void {
    if (!this.policy.allowedDomains.includes(domain)) {
      this.policy.allowedDomains.push(domain);
    }
  }
  
  /**
   * Add forbidden domain
   */
  addForbiddenDomain(domain: string): void {
    if (!this.policy.forbiddenDomains.includes(domain)) {
      this.policy.forbiddenDomains.push(domain);
    }
    // Remove from allowed if present
    this.policy.allowedDomains = this.policy.allowedDomains.filter(d => d !== domain);
  }
  
  /**
   * Add blackout period
   */
  addBlackoutPeriod(start: Date, end: Date, reason: string): void {
    if (!this.policy.timeRestrictions.blackoutPeriods) {
      this.policy.timeRestrictions.blackoutPeriods = [];
    }
    this.policy.timeRestrictions.blackoutPeriods.push({ start, end, reason });
  }
  
  // ============================================
  // STATISTICS
  // ============================================
  
  getStatistics(): {
    enabled: boolean;
    allowedDomains: number;
    forbiddenDomains: number;
    allowedGoalTypes: number;
    allowedActions: number;
    forbiddenActions: number;
    hasTimeRestrictions: boolean;
    hasBlackoutPeriods: boolean;
  } {
    return {
      enabled: this.policy.enabled,
      allowedDomains: this.policy.allowedDomains.length,
      forbiddenDomains: this.policy.forbiddenDomains.length,
      allowedGoalTypes: this.policy.allowedGoalTypes.length,
      allowedActions: this.policy.allowedActions.length,
      forbiddenActions: this.policy.forbiddenActions.length,
      hasTimeRestrictions: !!this.policy.timeRestrictions.allowedHours,
      hasBlackoutPeriods: (this.policy.timeRestrictions.blackoutPeriods?.length || 0) > 0,
    };
  }
}

// ============================================
// SINGLETON
// ============================================

let instance: AutonomyPolicyManager | null = null;

export function getAutonomyPolicy(): AutonomyPolicyManager {
  if (!instance) {
    instance = new AutonomyPolicyManager();
  }
  return instance;
}

export function createAutonomyPolicyManager(policy?: AutonomyPolicy): AutonomyPolicyManager {
  return new AutonomyPolicyManager(policy);
}

// ============================================
// FEATURE FLAG
// ============================================

/**
 * Global feature flag for autonomy
 * 
 * CRITICAL: This must be checkable instantly in production
 */
let AUTONOMY_ENABLED = true;

export function isAutonomyEnabled(): boolean {
  return AUTONOMY_ENABLED && getAutonomyPolicy().isEnabled();
}

export function setAutonomyEnabled(enabled: boolean): void {
  AUTONOMY_ENABLED = enabled;
  getAutonomyPolicy()[enabled ? 'enable' : 'disable']();
}

export function emergencyDisableAutonomy(): void {
  AUTONOMY_ENABLED = false;
  getAutonomyPolicy().disable();
}

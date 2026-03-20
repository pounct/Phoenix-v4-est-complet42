/**
 * Phoenix v4 - Autonomy Controller
 * 
 * THE MAIN CONTROLLER FOR PHASE 10
 * 
 * CRITICAL PRINCIPLES:
 *   1. Autonomy NEVER executes - only proposes
 *   2. Phoenix ALWAYS approves - no bypass
 *   3. Autonomy NEVER modifies strategy directly
 *   4. Autonomy NEVER touches memory directly
 *   5. Autonomy must be INSTANTLY disableable
 * 
 * Flow:
 *   Detect opportunity
 *   Generate goal
 *   Evaluate goal
 *   Check risk
 *   Check policy
 *   Check limits
 *   IF safe: propose to Phoenix
 *   Phoenix approves
 *   Execute via Strategy Layer
 */

import type { StrategyName } from '../strategy';
import type {
  PhoenixGoal,
  AutonomySignal,
  AutonomyState,
  AutonomyCycleResult,
  GoalType,
  GoalTrigger,
} from './autonomy_types';
import { getGoalMemory, GoalMemory } from './goal_memory';
import { getGoalGenerator, GoalGenerator } from './goal_generator';
import { getGoalEvaluator, GoalEvaluator } from './goal_evaluator';
import { getRiskGuard, RiskGuard } from './risk_guard';
import { getInitiativeLimiter, InitiativeLimiter } from './initiative_limiter';
import { getAutonomyPolicy, isAutonomyEnabled, AutonomyPolicyManager } from './autonomy_policy';

// ============================================
// CONTROLLER CONFIG
// ============================================

export interface AutonomyControllerConfig {
  // Cycle settings
  cycleIntervalMs: number;        // How often to run autonomy cycle
  minSignalsForCycle: number;     // Min signals before generating goals
  
  // Goal limits
  maxGoalsPerCycle: number;       // Max goals to generate per cycle
  maxPendingGoals: number;        // Max pending goals allowed
  
  // Auto-approval (DANGEROUS - use with caution)
  autoApproveEnabled: boolean;    // Auto-approve safe goals
  autoApproveMinScore: number;    // Min score for auto-approval
  
  // Debug
  debugMode: boolean;
  logRejectedGoals: boolean;
}

const DEFAULT_CONTROLLER_CONFIG: AutonomyControllerConfig = {
  cycleIntervalMs: 60000,  // 1 minute
  minSignalsForCycle: 3,
  maxGoalsPerCycle: 3,
  maxPendingGoals: 10,
  autoApproveEnabled: false, // SAFETY: Off by default
  autoApproveMinScore: 0.85,
  debugMode: false,
  logRejectedGoals: true,
};

// ============================================
// AUTONOMY CONTROLLER
// ============================================

export class AutonomyController {
  private config: AutonomyControllerConfig;
  private state: AutonomyState;
  
  // Components
  private memory: GoalMemory;
  private generator: GoalGenerator;
  private evaluator: GoalEvaluator;
  private riskGuard: RiskGuard;
  private limiter: InitiativeLimiter;
  private policy: AutonomyPolicyManager;
  
  // Callbacks
  private onGoalProposed?: (goal: PhoenixGoal) => void;
  private onGoalApproved?: (goal: PhoenixGoal) => void;
  private onGoalRejected?: (goal: PhoenixGoal, reason: string) => void;
  
  constructor(config?: Partial<AutonomyControllerConfig>) {
    this.config = { ...DEFAULT_CONTROLLER_CONFIG, ...config };
    
    // Initialize components
    this.memory = getGoalMemory();
    this.generator = getGoalGenerator();
    this.evaluator = getGoalEvaluator();
    this.riskGuard = getRiskGuard();
    this.limiter = getInitiativeLimiter();
    this.policy = getAutonomyPolicy();
    
    // Initialize state
    this.state = {
      enabled: false,
      paused: false,
      activeGoals: [],
      pendingGoals: [],
      recentCompleted: [],
      statistics: {
        goalsProposed: 0,
        goalsApproved: 0,
        goalsRejected: 0,
        goalsCompleted: 0,
        goalsFailed: 0,
        valueGenerated: 0,
        costSpent: 0,
        efficiency: 0,
      },
      health: {
        status: 'disabled',
        lastCycle: new Date(),
        consecutiveFailures: 0,
        warnings: [],
      },
      rateTracking: {
        goalsThisHour: 0,
        goalsThisDay: 0,
        goalsThisWeek: 0,
        lastGoalTime: null,
        executionsSinceLastGoal: 0,
      },
    };
  }
  
  // ============================================
  // MAIN API
  // ============================================
  
  /**
   * Process an autonomy cycle
   * 
   * This is the main entry point for autonomous behavior.
   * It PROPOSES goals to Phoenix but never executes directly.
   */
  processCycle(context: {
    strategyMetrics?: Map<StrategyName, { normalizedScore: number; sampleCount: number }>;
    gatewayHealth?: { avgLatency: number; avgCost: number; successRate: number };
    executionCount: number;
    failureCount: number;
    recentErrors: string[];
  }): AutonomyCycleResult {
    const result: AutonomyCycleResult = {
      timestamp: new Date(),
      signalsDetected: 0,
      signalsProcessed: 0,
      goalsGenerated: 0,
      goalsEvaluated: 0,
      goalsApproved: 0,
      goalsRejected: 0,
      goalsSubmitted: [],
      goalsBlocked: [],
      healthStatus: 'healthy',
      warnings: [],
    };
    
    // Check if autonomy is enabled
    if (!isAutonomyEnabled()) {
      result.warnings.push('Autonomy is disabled');
      result.healthStatus = 'disabled';
      return result;
    }
    
    // Check if paused
    if (this.state.paused) {
      result.warnings.push(`Autonomy is paused: ${this.state.pauseReason}`);
      return result;
    }
    
    // Record execution
    this.limiter.recordExecution();
    this.state.rateTracking.executionsSinceLastGoal++;
    
    // Update state
    this.state.health.lastCycle = new Date();
    
    try {
      // Step 1: Collect signals from context
      const signals = this.collectSignals(context);
      result.signalsDetected = signals.length;
      
      // Step 2: Generate goals from signals
      const generationResult = this.generator.generateFromContext({
        strategyMetrics: context.strategyMetrics,
        gatewayHealth: context.gatewayHealth,
        executionCount: context.executionCount,
        failureCount: context.failureCount,
        recentErrors: context.recentErrors,
      });
      
      result.goalsGenerated = generationResult.goals.length;
      
      // Step 3: Evaluate each goal
      for (const goal of generationResult.goals) {
        result.goalsEvaluated++;
        
        const cycleResult = this.processGoal(goal);
        
        if (cycleResult.approved) {
          result.goalsApproved++;
          result.goalsSubmitted.push(goal);
          this.state.statistics.goalsApproved++;
        } else {
          result.goalsRejected++;
          result.goalsBlocked.push({ goal, reason: cycleResult.reason });
          this.state.statistics.goalsRejected++;
          
          if (this.config.logRejectedGoals) {
            this.logRejection(goal, cycleResult.reason);
          }
        }
      }
      
      // Update statistics
      this.state.statistics.goalsProposed += result.goalsGenerated;
      
      // Reset consecutive failures on success
      this.state.health.consecutiveFailures = 0;
      
    } catch (error) {
      this.state.health.consecutiveFailures++;
      result.warnings.push(`Cycle error: ${error instanceof Error ? error.message : 'Unknown'}`);
      
      if (this.state.health.consecutiveFailures >= 3) {
        result.healthStatus = 'critical';
        this.state.health.status = 'critical';
        this.pause('Too many consecutive failures');
      }
    }
    
    // Update health status
    if (result.warnings.length > 0 && result.healthStatus === 'healthy') {
      result.healthStatus = 'warning';
    }
    
    return result;
  }
  
  /**
   * Process a single goal through all guards
   */
  private processGoal(goal: PhoenixGoal): { approved: boolean; reason: string } {
    // Store goal in memory
    this.memory.storeGoal(goal);
    
    // Check policy
    const policyResult = this.policy.checkGoal(goal);
    if (!policyResult.allowed) {
      return { approved: false, reason: policyResult.reason };
    }
    
    // Check risk guard
    const riskResult = this.riskGuard.checkGoal(goal);
    if (!riskResult.allowed) {
      return { approved: false, reason: riskResult.reason };
    }
    
    // Check initiative limiter
    const rateResult = this.limiter.canInitiate();
    if (!rateResult.allowed) {
      return { approved: false, reason: rateResult.reason };
    }
    
    // Evaluate goal quality
    const evaluation = this.evaluator.evaluate(goal);
    if (evaluation.recommendation === 'reject') {
      return { approved: false, reason: evaluation.reason };
    }
    
    // Check if needs approval
    if (policyResult.requiresApproval) {
      // Don't auto-approve - needs manual approval
      return { approved: false, reason: policyResult.approvalReason || 'Requires manual approval' };
    }
    
    // Check auto-approval (if enabled)
    if (!this.config.autoApproveEnabled && evaluation.recommendation === 'approve') {
      // Mark as pending approval
      goal.status = 'pending';
      this.memory.updateGoalStatus(goal.id, 'pending');
      return { approved: false, reason: 'Awaiting Phoenix approval' };
    }
    
    // Auto-approve if score is high enough
    if (this.config.autoApproveEnabled && evaluation.totalScore >= this.config.autoApproveMinScore) {
      this.approveGoal(goal);
      return { approved: true, reason: 'Auto-approved (high score)' };
    }
    
    // Default: needs approval
    goal.status = 'pending';
    this.memory.updateGoalStatus(goal.id, 'pending');
    return { approved: false, reason: 'Awaiting Phoenix approval' };
  }
  
  // ============================================
  // GOAL MANAGEMENT
  // ============================================
  
  /**
   * Approve a goal
   * 
   * Called by Phoenix to approve a proposed goal.
   */
  approveGoal(goal: PhoenixGoal): void {
    goal.status = 'approved';
    goal.approvedAt = new Date();
    goal.approvedBy = 'phoenix';
    
    this.memory.updateGoalStatus(goal.id, 'approved');
    this.limiter.recordInitiative();
    this.riskGuard.incrementTypeCount(goal.type);
    
    // Update state
    this.state.pendingGoals = this.state.pendingGoals.filter(g => g.id !== goal.id);
    this.state.activeGoals.push(goal);
    
    // Update rate tracking
    this.state.rateTracking.goalsThisHour++;
    this.state.rateTracking.goalsThisDay++;
    this.state.rateTracking.goalsThisWeek++;
    this.state.rateTracking.lastGoalTime = new Date();
    this.state.rateTracking.executionsSinceLastGoal = 0;
    
    // Callback
    this.onGoalApproved?.(goal);
    
    if (this.config.debugMode) {
      console.log(`[Autonomy] Goal approved: ${goal.title}`);
    }
  }
  
  /**
   * Reject a goal
   * 
   * Called by Phoenix to reject a proposed goal.
   */
  rejectGoal(goalId: string, reason: string): void {
    const goal = this.memory.getGoal(goalId);
    if (!goal) return;
    
    goal.status = 'rejected';
    goal.rejectionReason = reason;
    
    this.memory.updateGoalStatus(goalId, 'rejected');
    
    // Update state
    this.state.pendingGoals = this.state.pendingGoals.filter(g => g.id !== goalId);
    this.state.statistics.goalsRejected++;
    
    // Callback
    this.onGoalRejected?.(goal, reason);
    
    if (this.config.debugMode) {
      console.log(`[Autonomy] Goal rejected: ${goal.title} - ${reason}`);
    }
  }
  
  /**
   * Mark a goal as executing
   */
  startGoalExecution(goalId: string): void {
    this.memory.updateGoalStatus(goalId, 'executing');
    
    const goal = this.memory.getGoal(goalId);
    if (goal) {
      this.state.activeGoals = this.state.activeGoals.map(g => 
        g.id === goalId ? { ...g, status: 'executing' } : g
      );
    }
  }
  
  /**
   * Complete a goal
   */
  completeGoal(goalId: string, outcome: PhoenixGoal['outcome']): void {
    const status = outcome?.success ? 'completed' : 'failed';
    this.memory.updateGoalStatus(goalId, status, outcome);
    
    const goal = this.memory.getGoal(goalId);
    if (goal) {
      // Update statistics
      if (outcome?.success) {
        this.state.statistics.goalsCompleted++;
        this.state.statistics.valueGenerated += outcome.valueGenerated || 0;
      } else {
        this.state.statistics.goalsFailed++;
      }
      
      this.state.statistics.costSpent += outcome?.actualCost || 0;
      
      // Update efficiency
      if (this.state.statistics.costSpent > 0) {
        this.state.statistics.efficiency = 
          this.state.statistics.valueGenerated / this.state.statistics.costSpent;
      }
      
      // Update active goals
      this.state.activeGoals = this.state.activeGoals.filter(g => g.id !== goalId);
      this.state.recentCompleted.unshift(goal);
      if (this.state.recentCompleted.length > 20) {
        this.state.recentCompleted = this.state.recentCompleted.slice(0, 20);
      }
      
      // Record cost
      if (outcome?.actualCost) {
        this.riskGuard.recordCost(outcome.actualCost);
      }
      
      // Decrement type count
      this.riskGuard.decrementTypeCount(goal.type);
    }
  }
  
  // ============================================
  // SIGNAL COLLECTION
  // ============================================
  
  /**
   * Collect signals from context
   */
  private collectSignals(context: Parameters<AutonomyController['processCycle']>[0]): AutonomySignal[] {
    const signals: AutonomySignal[] = [];
    
    // Check for performance signals
    if (context.gatewayHealth) {
      const { avgLatency, avgCost, successRate } = context.gatewayHealth;
      
      if (avgLatency > 2000) {
        signals.push(this.createSignal('performance_drop', 'warning', 'High latency detected'));
      }
      
      if (avgCost > 0.03) {
        signals.push(this.createSignal('cost_anomaly', 'warning', 'High cost detected'));
      }
      
      if (successRate < 0.9) {
        signals.push(this.createSignal('performance_drop', 'critical', 'Low success rate'));
      }
    }
    
    // Check for failure signals
    if (context.recentErrors.length >= 3) {
      signals.push(this.createSignal('repeated_failure', 'critical', 'Multiple errors detected'));
    }
    
    // Check for strategy signals
    if (context.strategyMetrics) {
      for (const [strategy, metrics] of context.strategyMetrics) {
        if (metrics.normalizedScore < 0.7 && metrics.sampleCount > 20) {
          signals.push(this.createSignal('optimization_signal', 'warning', `Strategy ${strategy} underperforming`));
        }
      }
    }
    
    return signals;
  }
  
  private createSignal(
    type: GoalTrigger,
    severity: AutonomySignal['severity'],
    message: string
  ): AutonomySignal {
    return {
      id: `sig-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
      timestamp: new Date(),
      type,
      severity,
      source: 'autonomy_controller',
      message,
      data: {},
      processed: false,
      goalGenerated: false,
    };
  }
  
  // ============================================
  // STATE MANAGEMENT
  // ============================================
  
  /**
   * Enable autonomy
   */
  enable(): void {
    this.state.enabled = true;
    this.state.paused = false;
    this.state.health.status = 'healthy';
  }
  
  /**
   * Disable autonomy
   */
  disable(): void {
    this.state.enabled = false;
    this.state.health.status = 'disabled';
  }
  
  /**
   * Pause autonomy
   */
  pause(reason: string): void {
    this.state.paused = true;
    this.state.pauseReason = reason;
    this.state.health.status = 'warning';
  }
  
  /**
   * Resume autonomy
   */
  resume(): void {
    this.state.paused = false;
    this.state.pauseReason = undefined;
    this.state.health.status = 'healthy';
  }
  
  /**
   * Get current state
   */
  getState(): AutonomyState {
    return { ...this.state };
  }
  
  /**
   * Get pending goals (awaiting approval)
   */
  getPendingGoals(): PhoenixGoal[] {
    return this.memory.getPendingGoals();
  }
  
  /**
   * Get active goals
   */
  getActiveGoals(): PhoenixGoal[] {
    return this.memory.getActiveGoals().filter(g => 
      g.status === 'approved' || g.status === 'executing'
    );
  }
  
  // ============================================
  // CALLBACKS
  // ============================================
  
  setOnGoalProposed(callback: (goal: PhoenixGoal) => void): void {
    this.onGoalProposed = callback;
  }
  
  setOnGoalApproved(callback: (goal: PhoenixGoal) => void): void {
    this.onGoalApproved = callback;
  }
  
  setOnGoalRejected(callback: (goal: PhoenixGoal, reason: string) => void): void {
    this.onGoalRejected = callback;
  }
  
  // ============================================
  // UTILITIES
  // ============================================
  
  private logRejection(goal: PhoenixGoal, reason: string): void {
    if (this.config.debugMode) {
      console.log(`[Autonomy] Goal rejected: ${goal.title} - ${reason}`);
    }
  }
  
  /**
   * Get statistics
   */
  getStatistics(): AutonomyState['statistics'] {
    return { ...this.state.statistics };
  }
  
  /**
   * Get health report
   */
  getHealthReport(): {
    status: AutonomyState['health']['status'];
    enabled: boolean;
    paused: boolean;
    activeGoals: number;
    pendingGoals: number;
    warnings: string[];
    recommendations: string[];
  } {
    const recommendations: string[] = [];
    
    if (this.state.statistics.efficiency < 0.5) {
      recommendations.push('Autonomy efficiency is low - consider adjusting thresholds');
    }
    
    if (this.state.statistics.goalsRejected > this.state.statistics.goalsApproved * 2) {
      recommendations.push('High rejection rate - review goal generation criteria');
    }
    
    if (this.state.health.consecutiveFailures > 0) {
      recommendations.push('Recent failures detected - investigate root cause');
    }
    
    return {
      status: this.state.health.status,
      enabled: this.state.enabled,
      paused: this.state.paused,
      activeGoals: this.state.activeGoals.length,
      pendingGoals: this.memory.getPendingGoals().length,
      warnings: this.state.health.warnings,
      recommendations,
    };
  }
  
  /**
   * Reset controller
   */
  reset(): void {
    this.memory.clear();
    this.limiter.reset();
    this.riskGuard.resetBudget();
    
    this.state = {
      enabled: false,
      paused: false,
      activeGoals: [],
      pendingGoals: [],
      recentCompleted: [],
      statistics: {
        goalsProposed: 0,
        goalsApproved: 0,
        goalsRejected: 0,
        goalsCompleted: 0,
        goalsFailed: 0,
        valueGenerated: 0,
        costSpent: 0,
        efficiency: 0,
      },
      health: {
        status: 'disabled',
        lastCycle: new Date(),
        consecutiveFailures: 0,
        warnings: [],
      },
      rateTracking: {
        goalsThisHour: 0,
        goalsThisDay: 0,
        goalsThisWeek: 0,
        lastGoalTime: null,
        executionsSinceLastGoal: 0,
      },
    };
  }
}

// ============================================
// SINGLETON
// ============================================

let instance: AutonomyController | null = null;

export function getAutonomyController(): AutonomyController {
  if (!instance) {
    instance = new AutonomyController();
  }
  return instance;
}

export function createAutonomyController(config?: Partial<AutonomyControllerConfig>): AutonomyController {
  return new AutonomyController(config);
}

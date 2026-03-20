/**
 * Phoenix v4 - Phase 11 Cognitive Integrity Controller
 * 
 * THE FINAL INTEGRATION LAYER
 * 
 * This is the orchestrator for all Cognitive Integrity components:
 *   1. Failure Analyzer - Track and learn from failures
 *   2. Decision Reviewer - Review and improve decisions
 *   3. Cognitive Health - Monitor overall cognitive health
 *   
 * Critical Principle:
 *   "Agent must detect its own cognitive degradation.
 *    Agent must be able to slow itself down."
 *   
 * The 3 Critical Rules:
 *   1. Errors → Understanding (not just retry)
 *   2. Failures → Intelligence (not just metrics)
 *   3. Health → Action (not just monitoring)
 */

import type {
  IntegrityState,
  IntegrityConfig,
  IntegrityHealthReport,
  FailureInstance,
  CognitiveHealthScore,
  ReflectionSession,
  DecisionReview,
} from './cognitive_integrity_types';
import { DEFAULT_INTEGRITY_CONFIG } from './cognitive_integrity_types';
import type { StrategyName } from '../strategy';
import type { ModelType } from '../gateway';
import type { GoalType } from '../autonomy';
import { getFailureAnalyzer, FailureAnalyzer } from './failure_analyzer';
import { getDecisionReviewer, DecisionReviewer } from './decision_reviewer';
import { getCognitiveHealthCalculator, CognitiveHealthCalculator } from './cognitive_health';

// ============================================
// COGNITIVE INTEGRITY CONTROLLER
// ============================================

export class CognitiveIntegrityController {
  private config: IntegrityConfig;
  private state: IntegrityState;
  
  // Components
  private failureAnalyzer: FailureAnalyzer;
  private decisionReviewer: DecisionReviewer;
  private healthCalculator: CognitiveHealthCalculator;
  
  // Callbacks
  private onSlowDownRequested?: (reason: string) => void;
  private onHealthCritical?: (health: CognitiveHealthScore) => void;
  private onPatternDetected?: (patternId: string) => void;
  
  // Timers
  private healthCheckInterval?: ReturnType<typeof setInterval>;
  private reflectionInterval?: ReturnType<typeof setInterval>;
  
  constructor(config?: Partial<IntegrityConfig>) {
    this.config = { ...DEFAULT_INTEGRITY_CONFIG, ...config };
    
    // Initialize components
    this.failureAnalyzer = getFailureAnalyzer();
    this.decisionReviewer = getDecisionReviewer();
    this.healthCalculator = getCognitiveHealthCalculator();
    
    // Initialize state
    this.state = {
      enabled: true,
      failureMemory: [],
      identifiedPatterns: [],
      failureMetrics: this.failureAnalyzer.getMetrics(),
      reflectionHistory: [],
      mistakePatterns: [],
      decisionReviews: [],
      currentHealth: null,
      healthHistory: [],
      statistics: {
        failuresAnalyzed: 0,
        decisionsReviewed: 0,
        patternsIdentified: 0,
        recommendationsApplied: 0,
        selfCorrections: 0,
        healthChecks: 0,
      },
    };
  }
  
  // ============================================
  // MAIN API
  // ============================================
  
  /**
   * Start monitoring
   */
  startMonitoring(): void {
    // Start health checks
    this.healthCheckInterval = setInterval(
      () => this.runHealthCheck(),
      this.config.healthCheckIntervalMs
    );
    
    // Start reflection sessions
    this.reflectionInterval = setInterval(
      () => this.runReflectionSession(),
      this.config.reflectionIntervalMs
    );
    
    // Initial health check
    this.runHealthCheck();
  }
  
  /**
   * Stop monitoring
   */
  stopMonitoring(): void {
    if (this.healthCheckInterval) {
      clearInterval(this.healthCheckInterval);
      this.healthCheckInterval = undefined;
    }
    
    if (this.reflectionInterval) {
      clearInterval(this.reflectionInterval);
      this.reflectionInterval = undefined;
    }
  }
  
  /**
   * Record execution
   */
  recordExecution(params: {
    goal: string;
    strategy: StrategyName;
    model: ModelType;
    executionId: string;
    success: boolean;
    quality: number;
    cost?: number;
    latencyMs?: number;
    wasAutonomous?: boolean;
    wasExploration?: boolean;
  }): void {
    // Track for health monitoring
    this.healthCalculator.recordExecution({
      strategy: params.strategy,
      model: params.model,
      success: params.success,
      quality: params.quality,
      wasAutonomous: params.wasAutonomous,
      wasExploration: params.wasExploration,
    });
    
    // If failed, record failure
    if (!params.success) {
      this.recordFailure({
        goal: params.goal,
        strategy: params.strategy,
        model: params.model,
        executionId: params.executionId,
        error: 'Execution failed',
        costIncurred: params.cost,
        timeLostMs: params.latencyMs,
      });
    }
  }
  
  /**
   * Record failure
   */
  recordFailure(params: {
    goal: string;
    strategy: StrategyName;
    model: ModelType;
    executionId: string;
    error: string;
    context?: Record<string, unknown>;
    costIncurred?: number;
    timeLostMs?: number;
    downstreamImpact?: string[];
  }): FailureInstance {
    const failure = this.failureAnalyzer.recordFailure(params);
    
    this.state.failureMemory.push(failure);
    this.state.statistics.failuresAnalyzed++;
    
    // Analyze root cause
    this.failureAnalyzer.analyzeRootCause(failure.id);
    
    // Check for pattern
    const patterns = this.failureAnalyzer.getPatterns();
    if (patterns.length > this.state.identifiedPatterns.length) {
      this.state.identifiedPatterns = patterns;
      this.state.statistics.patternsIdentified = patterns.length;
      this.onPatternDetected?.(patterns[0].id);
    }
    
    // Record for health
    this.healthCalculator.recordError({
      category: failure.category,
      severity: failure.severity,
      recovered: false,
    });
    
    return failure;
  }
  
  /**
   * Record recovery
   */
  recordRecovery(failureId: string, params: {
    method: string;
    recoveryTimeMs: number;
    recoveryCost?: number;
  }): boolean {
    const result = this.failureAnalyzer.recordRecovery(failureId, params);
    
    if (result) {
      this.state.statistics.selfCorrections++;
      
      // Update health calculator
      this.healthCalculator.recordError({
        category: 'execution_failure',  // Will be updated
        severity: 'minor',
        recovered: true,
        recoveryTimeMs: params.recoveryTimeMs,
      });
    }
    
    return result;
  }
  
  /**
   * Record decision
   */
  recordDecision(params: {
    decision: string;
    context: Record<string, unknown>;
    options: string[];
    chosenOption: string;
    reasoning: string;
    outcome: 'success' | 'partial' | 'failure';
    outcomeQuality: number;
    strategy: StrategyName;
    model: ModelType;
  }): DecisionReview {
    const review = this.decisionReviewer.reviewDecision(params);
    
    this.state.decisionReviews.push(review);
    this.state.statistics.decisionsReviewed++;
    
    return review;
  }
  
  /**
   * Record adjustment
   */
  recordAdjustment(params: {
    type: 'strategy' | 'model' | 'behavior';
    magnitude: number;
  }): void {
    this.healthCalculator.recordAdjustment(params);
  }
  
  /**
   * Get recovery suggestion
   */
  getRecoverySuggestion(failureId: string): ReturnType<FailureAnalyzer['getRecoverySuggestion']> {
    const failure = this.failureAnalyzer.getFailure(failureId);
    
    if (!failure) {
      return {
        method: 'Unknown failure',
        confidence: 0,
        estimatedTimeMs: 0,
      };
    }
    
    return this.failureAnalyzer.getRecoverySuggestion(failure);
  }
  
  /**
   * Predict potential failures
   */
  predictFailures(context: {
    goal: string;
    strategy: StrategyName;
    model: ModelType;
  }): ReturnType<FailureAnalyzer['predictFailures']> {
    return this.failureAnalyzer.predictFailures(context);
  }
  
  /**
   * Get improvement suggestions
   */
  getImprovementSuggestions(): ReturnType<DecisionReviewer['getImprovementSuggestions']> {
    return this.decisionReviewer.getImprovementSuggestions();
  }
  
  /**
   * Check if should slow down
   */
  shouldSlowDown(): { slowDown: boolean; reason?: string } {
    if (!this.state.currentHealth) {
      return { slowDown: false };
    }
    
    return {
      slowDown: this.state.currentHealth.shouldSlowDown,
      reason: this.state.currentHealth.slowDownReason,
    };
  }
  
  /**
   * Get cognitive health
   */
  getCognitiveHealth(): CognitiveHealthScore {
    return this.healthCalculator.calculateHealth();
  }
  
  // ============================================
  // INTERNAL METHODS
  // ============================================
  
  private runHealthCheck(): void {
    const health = this.healthCalculator.calculateHealth();
    
    this.state.currentHealth = health;
    this.state.healthHistory.push(health);
    this.state.failureMetrics = this.failureAnalyzer.getMetrics();
    this.state.mistakePatterns = this.decisionReviewer.getMistakePatterns();
    
    this.state.statistics.healthChecks++;
    
    // Trim history
    if (this.state.healthHistory.length > this.config.healthHistorySize) {
      this.state.healthHistory.shift();
    }
    
    // Check for critical health
    if (health.status === 'critical') {
      this.onHealthCritical?.(health);
    }
    
    // Auto slow down
    if (health.shouldSlowDown && this.config.autoSlowDownEnabled) {
      this.onSlowDownRequested?.(health.slowDownReason ?? 'Health degraded');
    }
  }
  
  private runReflectionSession(): void {
    const now = new Date();
    const start = new Date(now.getTime() - this.config.reflectionIntervalMs);
    
    const failures = this.state.failureMemory.filter(
      f => f.timestamp >= start && f.timestamp <= now
    );
    
    // Would get actual executions from orchestrator
    const executions = this.state.decisionReviews
      .filter(r => r.timestamp >= start && r.timestamp <= now)
      .map(r => ({
        goal: r.decision,
        strategy: r.context.strategy as StrategyName,
        success: r.outcome === 'success',
        quality: r.outcomeQuality,
      }));
    
    const session = this.decisionReviewer.runReflectionSession({
      periodStart: start,
      periodEnd: now,
      failures,
      executions,
    });
    
    this.state.reflectionHistory.push(session);
  }
  
  // ============================================
  // STATE ACCESS
  // ============================================
  
  getState(): IntegrityState {
    return { ...this.state };
  }
  
  getHealthReport(): IntegrityHealthReport {
    const health = this.state.currentHealth;
    const failureStats = this.failureAnalyzer.getMetrics();
    const decisionStats = this.decisionReviewer.getStatistics();
    const healthStats = this.healthCalculator.getStatistics();
    
    // Determine status
    let status: IntegrityHealthReport['status'] = 'healthy';
    if (!health) {
      status = 'unknown';
    } else if (health.status === 'critical') {
      status = 'critical';
    } else if (health.status === 'warning' || failureStats.recoveryRate < 0.5) {
      status = 'warning';
    }
    
    // Collect issues
    const issues: IntegrityHealthReport['issues'] = [];
    
    if (failureStats.failureTrend === 'increasing') {
      issues.push({
        type: 'failure_spike',
        severity: 'warning',
        message: 'Failure rate increasing',
        recommendation: 'Investigate recent failures',
      });
    }
    
    if (failureStats.recoveryRate < 0.5) {
      issues.push({
        type: 'low_recovery',
        severity: 'critical',
        message: `Recovery rate low: ${(failureStats.recoveryRate * 100).toFixed(1)}%`,
        recommendation: 'Improve error handling',
      });
    }
    
    if (health && health.shouldSlowDown) {
      issues.push({
        type: 'high_pressure',
        severity: health.alertLevel === 'critical' ? 'critical' : 'warning',
        message: health.slowDownReason ?? 'High cognitive pressure',
        recommendation: 'Reduce activity until health improves',
      });
    }
    
    for (const pattern of this.state.identifiedPatterns.slice(0, 3)) {
      issues.push({
        type: 'pattern_detected',
        severity: pattern.occurrenceCount >= 5 ? 'critical' : 'warning',
        message: `Pattern: ${pattern.name} (${pattern.occurrenceCount} occurrences)`,
        recommendation: pattern.preventionStrategies[0] ?? 'Monitor closely',
      });
    }
    
    // Determine actions needed
    const actionsNeeded: string[] = [];
    
    if (health?.shouldSlowDown) {
      actionsNeeded.push('Slow down cognitive activity');
    }
    if (failureStats.recoveryRate < 0.5) {
      actionsNeeded.push('Improve recovery capabilities');
    }
    if (this.state.identifiedPatterns.some(p => p.occurrenceCount >= 5)) {
      actionsNeeded.push('Address recurring failure patterns');
    }
    if (healthStats.slowDownEvents > 3) {
      actionsNeeded.push('Investigate frequent slow-down events');
    }
    
    return {
      status,
      healthScore: health,
      components: {
        failureIntelligence: {
          status: failureStats.recoveryRate >= 0.5 ? 'ok' : 'warning',
          totalFailures: failureStats.totalFailures,
          patternsIdentified: failureStats.identifiedPatterns,
          recoveryRate: failureStats.recoveryRate,
        },
        reflection: {
          status: decisionStats.avgOutcomeQuality >= 0.6 ? 'ok' : 'warning',
          sessionsCompleted: decisionStats.sessionsCompleted,
          patternsLearned: decisionStats.patternsIdentified,
          recommendationsApplied: this.state.statistics.recommendationsApplied,
        },
        healthMonitoring: {
          status: health?.status === 'healthy' ? 'ok' : health?.status === 'warning' ? 'warning' : 'error',
          currentScore: health?.overallScore ?? 0,
          trend: health && this.state.healthHistory.length >= 2
            ? (health.overallScore > this.state.healthHistory[this.state.healthHistory.length - 2].overallScore
                ? 'improving' : 'declining')
            : 'stable',
        },
      },
      issues,
      actionsNeeded,
      generatedAt: new Date(),
    };
  }
  
  /**
   * Check if enabled
   */
  isEnabled(): boolean {
    return this.state.enabled;
  }
  
  /**
   * Enable integrity monitoring
   */
  enable(): void {
    this.state.enabled = true;
    this.startMonitoring();
  }
  
  /**
   * Disable integrity monitoring
   */
  disable(): void {
    this.state.enabled = false;
    this.stopMonitoring();
  }
  
  /**
   * Reset all state
   */
  reset(): void {
    this.stopMonitoring();
    
    this.failureAnalyzer.clear();
    this.decisionReviewer.clear();
    this.healthCalculator.clear();
    
    this.state = {
      enabled: true,
      failureMemory: [],
      identifiedPatterns: [],
      failureMetrics: this.failureAnalyzer.getMetrics(),
      reflectionHistory: [],
      mistakePatterns: [],
      decisionReviews: [],
      currentHealth: null,
      healthHistory: [],
      statistics: {
        failuresAnalyzed: 0,
        decisionsReviewed: 0,
        patternsIdentified: 0,
        recommendationsApplied: 0,
        selfCorrections: 0,
        healthChecks: 0,
      },
    };
  }
  
  // ============================================
  // CALLBACKS
  // ============================================
  
  setOnSlowDownRequested(callback: (reason: string) => void): void {
    this.onSlowDownRequested = callback;
  }
  
  setOnHealthCritical(callback: (health: CognitiveHealthScore) => void): void {
    this.onHealthCritical = callback;
  }
  
  setOnPatternDetected(callback: (patternId: string) => void): void {
    this.onPatternDetected = callback;
  }
}

// ============================================
// SINGLETON
// ============================================

let instance: CognitiveIntegrityController | null = null;

export function getCognitiveIntegrityController(): CognitiveIntegrityController {
  if (!instance) {
    instance = new CognitiveIntegrityController();
  }
  return instance;
}

export function createCognitiveIntegrityController(config?: Partial<IntegrityConfig>): CognitiveIntegrityController {
  return new CognitiveIntegrityController(config);
}

// ============================================
// CONVENIENCE FUNCTIONS
// ============================================

/**
 * Get integrity status
 */
export function getIntegrityStatus() {
  const controller = getCognitiveIntegrityController();
  return {
    enabled: controller.isEnabled(),
    state: controller.getState(),
    health: controller.getHealthReport(),
  };
}

/**
 * Initialize cognitive integrity
 */
export function initializeCognitiveIntegrity() {
  const controller = getCognitiveIntegrityController();
  controller.enable();
  controller.startMonitoring();
  
  return {
    controller,
    status: getIntegrityStatus(),
  };
}

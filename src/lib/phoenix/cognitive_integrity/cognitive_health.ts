/**
 * Phoenix v4 - Phase 11 Cognitive Health Score
 * 
 * COGNITIVE HEALTH MONITORING
 * 
 * Key Principle:
 *   "Performance ≠ Health. An agent can be performant but fragile."
 *   
 * This component measures:
 *   1. Stability - How stable is agent behavior?
 *   2. Learning Pressure - Is learning too aggressive?
 *   3. Autonomy Pressure - Is autonomy overactive?
 *   4. Error Pressure - Are errors accumulating?
 *   5. Drift Pressure - Is cognitive drift occurring?
 *   6. Recovery Ability - Can agent self-recover?
 */

import type {
  CognitivePressure,
  RecoveryAbility,
  CognitiveHealthComponents,
  CognitiveHealthScore,
  FailureCategory,
} from './cognitive_integrity_types';
import type { StrategyName } from '../strategy';
import type { ModelType } from '../gateway';
import { getFailureAnalyzer } from './failure_analyzer';
import { getDecisionReviewer } from './decision_reviewer';
import { getGovernanceController } from '../governance';

// ============================================
// HEALTH WEIGHTS
// ============================================

/**
 * Weights for cognitive health score components
 * 
 * Stability is most important (40%) because:
 *   - Unstable agents are unpredictable
 *   - Stability enables other properties
 *   
 * Learning Pressure (20%) because:
 *   - Too much learning = chaos
 *   - Too little learning = stagnation
 *   
 * Autonomy Pressure (15%) because:
 *   - Overactive autonomy = risk
 *   - Underactive autonomy = missed opportunities
 *   
 * Error Pressure (15%) because:
 *   - High errors = fragility
 *   - Zero errors may indicate lack of exploration
 *   
 * Drift Pressure (10%) because:
 *   - Drift is slow but dangerous
 *   - Should be caught early
 */
export const HEALTH_WEIGHTS = {
  stability: 0.40,
  learningPressure: 0.20,
  autonomyPressure: 0.15,
  errorPressure: 0.15,
  driftPressure: 0.10,
} as const;

// ============================================
// COGNITIVE HEALTH CALCULATOR
// ============================================

export class CognitiveHealthCalculator {
  private healthHistory: CognitiveHealthScore[] = [];
  private maxHistory: number;
  
  // Tracking for calculations
  private recentExecutions: Array<{
    timestamp: Date;
    strategy: StrategyName;
    model: ModelType;
    success: boolean;
    quality: number;
    wasAutonomous: boolean;
    wasExploration: boolean;
  }> = [];
  
  private recentAdjustments: Array<{
    timestamp: Date;
    type: 'strategy' | 'model' | 'behavior';
    magnitude: number;
  }> = [];
  
  private recentErrors: Array<{
    timestamp: Date;
    category: FailureCategory;
    severity: string;
    recovered: boolean;
    recoveryTimeMs?: number;
  }> = [];
  
  constructor(config?: { maxHistory?: number }) {
    this.maxHistory = config?.maxHistory ?? 100;
  }
  
  // ============================================
  // MAIN API
  // ============================================
  
  /**
   * Record execution for health tracking
   */
  recordExecution(params: {
    strategy: StrategyName;
    model: ModelType;
    success: boolean;
    quality: number;
    wasAutonomous?: boolean;
    wasExploration?: boolean;
  }): void {
    this.recentExecutions.push({
      timestamp: new Date(),
      ...params,
      wasAutonomous: params.wasAutonomous ?? false,
      wasExploration: params.wasExploration ?? false,
    });
    
    // Trim old entries (keep last 1000)
    if (this.recentExecutions.length > 1000) {
      this.recentExecutions.shift();
    }
  }
  
  /**
   * Record adjustment for pressure tracking
   */
  recordAdjustment(params: {
    type: 'strategy' | 'model' | 'behavior';
    magnitude: number;
  }): void {
    this.recentAdjustments.push({
      timestamp: new Date(),
      ...params,
    });
    
    // Trim old entries (keep last 100)
    if (this.recentAdjustments.length > 100) {
      this.recentAdjustments.shift();
    }
  }
  
  /**
   * Record error for pressure tracking
   */
  recordError(params: {
    category: FailureCategory;
    severity: string;
    recovered: boolean;
    recoveryTimeMs?: number;
  }): void {
    this.recentErrors.push({
      timestamp: new Date(),
      ...params,
    });
    
    // Trim old entries (keep last 100)
    if (this.recentErrors.length > 100) {
      this.recentErrors.shift();
    }
  }
  
  /**
   * Calculate current cognitive health
   */
  calculateHealth(): CognitiveHealthScore {
    // Get data from other components
    const failureAnalyzer = getFailureAnalyzer();
    const decisionReviewer = getDecisionReviewer();
    const governanceController = getGovernanceController();
    
    const failureMetrics = failureAnalyzer.getMetrics();
    const decisionStats = decisionReviewer.getStatistics();
    const governanceHealth = governanceController.getHealthReport();
    
    // Calculate pressure
    const pressure = this.calculatePressure(failureMetrics);
    
    // Calculate stability
    const stability = this.calculateStability();
    
    // Calculate recovery ability
    const recoveryAbility = this.calculateRecoveryAbility(failureMetrics);
    
    // Calculate component scores
    const components: CognitiveHealthComponents = {
      stability: {
        score: stability,
        factors: {
          strategyStability: this.calculateStrategyStability(),
          modelStability: this.calculateModelStability(),
          performanceStability: this.calculatePerformanceStability(),
        },
      },
      learningPressure: {
        score: 1 - Math.min(1, pressure.learningPressure * 2),
        pressure: pressure.learningPressure,
        trend: this.getPressureTrend('learning'),
      },
      autonomyPressure: {
        score: 1 - Math.min(1, pressure.autonomyPressure * 2),
        pressure: pressure.autonomyPressure,
        trend: this.getPressureTrend('autonomy'),
      },
      errorPressure: {
        score: 1 - Math.min(1, pressure.errorPressure * 2),
        pressure: pressure.errorPressure,
        trend: this.getPressureTrend('error'),
      },
      driftPressure: {
        score: 1 - Math.min(1, pressure.driftPressure * 2),
        pressure: pressure.driftPressure,
        trend: this.getPressureTrend('drift'),
      },
    };
    
    // Calculate overall score
    const overallScore =
      HEALTH_WEIGHTS.stability * stability +
      HEALTH_WEIGHTS.learningPressure * components.learningPressure.score +
      HEALTH_WEIGHTS.autonomyPressure * components.autonomyPressure.score +
      HEALTH_WEIGHTS.errorPressure * components.errorPressure.score +
      HEALTH_WEIGHTS.driftPressure * components.driftPressure.score;
    
    // Determine status
    let status: CognitiveHealthScore['status'] = 'healthy';
    if (overallScore < 0.5) {
      status = 'critical';
    } else if (overallScore < 0.7) {
      status = 'warning';
    }
    
    // Determine alert level
    let alertLevel: CognitiveHealthScore['alertLevel'] = 'none';
    if (overallScore < 0.4) {
      alertLevel = 'critical';
    } else if (overallScore < 0.5) {
      alertLevel = 'high';
    } else if (overallScore < 0.6) {
      alertLevel = 'medium';
    } else if (overallScore < 0.7) {
      alertLevel = 'low';
    }
    
    // Check if should slow down
    const shouldSlowDown = this.shouldSlowDown(overallScore, pressure, components);
    
    // Generate recommendations
    const recommendations = this.generateRecommendations(components, pressure, recoveryAbility);
    
    const healthScore: CognitiveHealthScore = {
      overallScore,
      status,
      components,
      recoveryAbility,
      pressure,
      recommendations,
      alertLevel,
      shouldSlowDown,
      slowDownReason: shouldSlowDown ? this.getSlowDownReason(pressure, components) : undefined,
      generatedAt: new Date(),
    };
    
    // Store in history
    this.healthHistory.push(healthScore);
    if (this.healthHistory.length > this.maxHistory) {
      this.healthHistory.shift();
    }
    
    return healthScore;
  }
  
  // ============================================
  // PRESSURE CALCULATIONS
  // ============================================
  
  private calculatePressure(failureMetrics: ReturnType<typeof getFailureAnalyzer.getMetrics>): CognitivePressure {
    const now = Date.now();
    const hourAgo = new Date(now - 60 * 60 * 1000);
    
    // Learning pressure
    const recentAdjustments = this.recentAdjustments.filter(a => a.timestamp > hourAgo);
    const learningPressure = Math.min(1, recentAdjustments.length / 10);
    
    // Autonomy pressure
    const recentAutonomous = this.recentExecutions.filter(
      e => e.timestamp > hourAgo && e.wasAutonomous
    );
    const autonomyPressure = Math.min(1, recentAutonomous.length / 20);
    
    // Error pressure
    const recentErrors = this.recentErrors.filter(e => e.timestamp > hourAgo);
    const errorPressure = Math.min(1, recentErrors.length / 15);
    
    // Drift pressure
    const governanceHealth = getGovernanceController().getHealthReport();
    const driftPressure = Math.min(1, governanceHealth.components.driftDetector.activeDrifts / 5);
    
    // Resource pressure
    const recentExplorations = this.recentExecutions.filter(
      e => e.timestamp > hourAgo && e.wasExploration
    );
    const resourcePressure = Math.min(1, recentExplorations.length / 10);
    
    return {
      learningPressure,
      learningAdjustmentRate: recentAdjustments.length,
      learningSignalQuality: 0.8,  // Would be calculated from signal effectiveness
      
      autonomyPressure,
      autonomyGoalRate: recentAutonomous.length,
      autonomySuccessRate: recentAutonomous.length > 0
        ? recentAutonomous.filter(e => e.success).length / recentAutonomous.length
        : 1,
      
      errorPressure,
      errorRate: failureMetrics.recentFailureRate,
      errorRecoveryRate: failureMetrics.recoveryRate,
      
      driftPressure,
      activeDrifts: governanceHealth.components.driftDetector.activeDrifts,
      driftSeverity: driftPressure,
      
      resourcePressure,
      budgetUtilization: 0.5,  // Would be calculated from actual usage
      memoryUtilization: 0.3,
    };
  }
  
  // ============================================
  // STABILITY CALCULATIONS
  // ============================================
  
  private calculateStability(): number {
    if (this.recentExecutions.length < 10) {
      return 1;  // Not enough data, assume stable
    }
    
    // Calculate variance in strategy usage
    const strategyStability = this.calculateStrategyStability();
    
    // Calculate variance in model usage
    const modelStability = this.calculateModelStability();
    
    // Calculate variance in performance
    const performanceStability = this.calculatePerformanceStability();
    
    // Weighted average
    return (
      0.4 * strategyStability +
      0.3 * modelStability +
      0.3 * performanceStability
    );
  }
  
  private calculateStrategyStability(): number {
    const recent = this.recentExecutions.slice(-100);
    if (recent.length < 10) return 1;
    
    // Count strategy occurrences
    const counts: Record<string, number> = {};
    for (const exec of recent) {
      counts[exec.strategy] = (counts[exec.strategy] ?? 0) + 1;
    }
    
    // Calculate entropy (lower = more stable)
    const total = recent.length;
    let entropy = 0;
    
    for (const count of Object.values(counts)) {
      const p = count / total;
      entropy -= p * Math.log2(p);
    }
    
    // Normalize: max entropy for 5 strategies is log2(5) ≈ 2.32
    const maxEntropy = Math.log2(5);
    const normalizedEntropy = entropy / maxEntropy;
    
    // Invert: high entropy = low stability
    return 1 - normalizedEntropy * 0.5;  // 0.5 to not penalize diversity too much
  }
  
  private calculateModelStability(): number {
    const recent = this.recentExecutions.slice(-100);
    if (recent.length < 10) return 1;
    
    // Count model occurrences
    const counts: Record<string, number> = {};
    for (const exec of recent) {
      counts[exec.model] = (counts[exec.model] ?? 0) + 1;
    }
    
    // Calculate entropy
    const total = recent.length;
    let entropy = 0;
    
    for (const count of Object.values(counts)) {
      const p = count / total;
      entropy -= p * Math.log2(p);
    }
    
    // Normalize
    const maxEntropy = Math.log2(Object.keys(counts).length || 1);
    const normalizedEntropy = maxEntropy > 0 ? entropy / maxEntropy : 0;
    
    return 1 - normalizedEntropy * 0.5;
  }
  
  private calculatePerformanceStability(): number {
    const recent = this.recentExecutions.slice(-100);
    if (recent.length < 10) return 1;
    
    // Calculate variance in quality
    const qualities = recent.map(e => e.quality);
    const mean = qualities.reduce((a, b) => a + b, 0) / qualities.length;
    
    const variance = qualities.reduce((sum, q) => sum + Math.pow(q - mean, 2), 0) / qualities.length;
    const stdDev = Math.sqrt(variance);
    
    // Coefficient of variation
    const cv = mean > 0 ? stdDev / mean : 0;
    
    // Convert to stability score (lower cv = higher stability)
    return Math.max(0, 1 - cv);
  }
  
  // ============================================
  // RECOVERY CALCULATIONS
  // ============================================
  
  private calculateRecoveryAbility(failureMetrics: ReturnType<typeof getFailureAnalyzer.getMetrics>): RecoveryAbility {
    const recentErrors = this.recentErrors.filter(e => e.recovered);
    
    // Overall recovery rate
    const overallRecoveryRate = failureMetrics.recoveryRate;
    
    // Average recovery time
    const recoveryTimes = recentErrors
      .filter(e => e.recoveryTimeMs !== undefined)
      .map(e => e.recoveryTimeMs!);
    
    const avgRecoveryTimeMs = recoveryTimes.length > 0
      ? recoveryTimes.reduce((a, b) => a + b, 0) / recoveryTimes.length
      : 0;
    
    // Recovery trend
    const oldRecoveryRate = this.healthHistory.length > 10
      ? failureMetrics.recoveryRate  // Would compare to historical
      : overallRecoveryRate;
    
    const recoveryTrend = overallRecoveryRate > oldRecoveryRate * 1.1 ? 'improving' :
                          overallRecoveryRate < oldRecoveryRate * 0.9 ? 'declining' : 'stable';
    
    // Recovery by category (simplified)
    const recoveryByCategory: RecoveryAbility['recoveryByCategory'] = {
      reasoning_breakdown: { rate: 0.7, avgTimeMs: 5000, bestMethod: 're-plan' },
      planning_failure: { rate: 0.75, avgTimeMs: 4000, bestMethod: 're-decompose' },
      execution_failure: { rate: 0.8, avgTimeMs: 3000, bestMethod: 'retry' },
      memory_failure: { rate: 0.6, avgTimeMs: 2000, bestMethod: 'clear cache' },
      strategy_mismatch: { rate: 0.85, avgTimeMs: 2000, bestMethod: 're-select' },
      model_limitation: { rate: 0.9, avgTimeMs: 1000, bestMethod: 'fallback model' },
      context_overflow: { rate: 0.95, avgTimeMs: 500, bestMethod: 'summarize' },
      hallucination: { rate: 0.5, avgTimeMs: 10000, bestMethod: 'verify' },
      timeout: { rate: 0.9, avgTimeMs: 1000, bestMethod: 'reduce scope' },
      resource_exhaustion: { rate: 0.7, avgTimeMs: 5000, bestMethod: 'throttle' },
      dependency_failure: { rate: 0.6, avgTimeMs: 8000, bestMethod: 'fallback' },
      self_correction_failed: { rate: 0.4, avgTimeMs: 15000, bestMethod: 'external help' },
      goal_drift: { rate: 0.5, avgTimeMs: 5000, bestMethod: 're-align' },
      learning_maladaptation: { rate: 0.8, avgTimeMs: 1000, bestMethod: 'freeze learning' },
      autonomy_overreach: { rate: 0.9, avgTimeMs: 500, bestMethod: 'disable autonomy' },
    };
    
    // Self-correction rate
    const selfCorrections = recentErrors.filter(e => e.recovered).length;
    const totalErrors = this.recentErrors.length;
    const selfCorrectionRate = totalErrors > 0 ? selfCorrections / totalErrors : 1;
    
    // Resilience score
    const resilienceScore = (
      overallRecoveryRate * 0.5 +
      selfCorrectionRate * 0.3 +
      (1 - Math.min(1, avgRecoveryTimeMs / 30000)) * 0.2
    );
    
    // Degradation rate
    const criticalErrors = this.recentErrors.filter(e => e.severity === 'critical');
    const degradationRate = this.recentErrors.length > 0
      ? criticalErrors.length / this.recentErrors.length
      : 0;
    
    return {
      overallRecoveryRate,
      avgRecoveryTimeMs,
      recoveryTrend,
      recoveryByCategory,
      selfCorrectionRate,
      selfCorrectionQuality: overallRecoveryRate,
      resilienceScore,
      degradationRate,
    };
  }
  
  // ============================================
  // TREND AND THRESHOLD CALCULATIONS
  // ============================================
  
  private getPressureTrend(type: 'learning' | 'autonomy' | 'error' | 'drift'): 'healthy' | 'elevated' | 'critical' {
    if (this.healthHistory.length < 2) return 'healthy';
    
    const current = this.healthHistory[this.healthHistory.length - 1];
    const previous = this.healthHistory[this.healthHistory.length - 2];
    
    if (!current || !previous) return 'healthy';
    
    const currentPressure = current.pressure[`${type}Pressure` as keyof CognitivePressure] as number;
    const previousPressure = previous.pressure[`${type}Pressure` as keyof CognitivePressure] as number;
    
    if (currentPressure > 0.8) return 'critical';
    if (currentPressure > 0.6 || currentPressure > previousPressure * 1.2) return 'elevated';
    return 'healthy';
  }
  
  private shouldSlowDown(
    overallScore: number,
    pressure: CognitivePressure,
    components: CognitiveHealthComponents
  ): boolean {
    // Critical overall health
    if (overallScore < 0.5) return true;
    
    // Any pressure critical
    if (pressure.learningPressure > 0.8) return true;
    if (pressure.autonomyPressure > 0.8) return true;
    if (pressure.errorPressure > 0.8) return true;
    if (pressure.driftPressure > 0.8) return true;
    
    // Multiple elevated pressures
    const elevatedCount = [
      pressure.learningPressure > 0.6,
      pressure.autonomyPressure > 0.6,
      pressure.errorPressure > 0.6,
      pressure.driftPressure > 0.6,
    ].filter(Boolean).length;
    
    if (elevatedCount >= 3) return true;
    
    // Declining stability
    if (components.stability.score < 0.5) return true;
    
    return false;
  }
  
  private getSlowDownReason(
    pressure: CognitivePressure,
    components: CognitiveHealthComponents
  ): string {
    const reasons: string[] = [];
    
    if (pressure.learningPressure > 0.8) {
      reasons.push('Learning pressure critical - too many adjustments');
    }
    if (pressure.autonomyPressure > 0.8) {
      reasons.push('Autonomy pressure critical - too many autonomous actions');
    }
    if (pressure.errorPressure > 0.8) {
      reasons.push('Error pressure critical - errors accumulating');
    }
    if (pressure.driftPressure > 0.8) {
      reasons.push('Drift pressure critical - behavior drifting');
    }
    if (components.stability.score < 0.5) {
      reasons.push('Stability low - behavior unstable');
    }
    
    return reasons[0] ?? 'Multiple pressures elevated';
  }
  
  // ============================================
  // RECOMMENDATIONS
  // ============================================
  
  private generateRecommendations(
    components: CognitiveHealthComponents,
    pressure: CognitivePressure,
    recovery: RecoveryAbility
  ): string[] {
    const recommendations: string[] = [];
    
    // Stability recommendations
    if (components.stability.score < 0.6) {
      if (components.stability.factors.strategyStability < 0.5) {
        recommendations.push('Strategy selection unstable - review recent strategy changes');
      }
      if (components.stability.factors.modelStability < 0.5) {
        recommendations.push('Model usage unstable - check model availability');
      }
      if (components.stability.factors.performanceStability < 0.5) {
        recommendations.push('Performance unstable - investigate quality variance');
      }
    }
    
    // Pressure recommendations
    if (pressure.learningPressure > 0.6) {
      recommendations.push('Learning pressure elevated - reduce adjustment frequency');
    }
    if (pressure.autonomyPressure > 0.6) {
      recommendations.push('Autonomy pressure elevated - slow autonomous goal generation');
    }
    if (pressure.errorPressure > 0.6) {
      recommendations.push('Error pressure elevated - investigate error patterns');
    }
    if (pressure.driftPressure > 0.6) {
      recommendations.push('Drift pressure elevated - run drift correction');
    }
    
    // Recovery recommendations
    if (recovery.overallRecoveryRate < 0.5) {
      recommendations.push('Recovery rate low - improve error handling');
    }
    if (recovery.selfCorrectionRate < 0.5) {
      recommendations.push('Self-correction rate low - enhance self-repair capabilities');
    }
    
    return recommendations.slice(0, 5);
  }
  
  // ============================================
  // ACCESSORS
  // ============================================
  
  getHealthHistory(): CognitiveHealthScore[] {
    return [...this.healthHistory];
  }
  
  getLatestHealth(): CognitiveHealthScore | null {
    return this.healthHistory[this.healthHistory.length - 1] ?? null;
  }
  
  getStatistics(): {
    healthChecks: number;
    avgScore: number;
    minScore: number;
    maxScore: number;
    slowDownEvents: number;
  } {
    if (this.healthHistory.length === 0) {
      return {
        healthChecks: 0,
        avgScore: 0,
        minScore: 0,
        maxScore: 0,
        slowDownEvents: 0,
      };
    }
    
    const scores = this.healthHistory.map(h => h.overallScore);
    
    return {
      healthChecks: this.healthHistory.length,
      avgScore: scores.reduce((a, b) => a + b, 0) / scores.length,
      minScore: Math.min(...scores),
      maxScore: Math.max(...scores),
      slowDownEvents: this.healthHistory.filter(h => h.shouldSlowDown).length,
    };
  }
  
  clear(): void {
    this.healthHistory = [];
    this.recentExecutions = [];
    this.recentAdjustments = [];
    this.recentErrors = [];
  }
}

// ============================================
// SINGLETON
// ============================================

let instance: CognitiveHealthCalculator | null = null;

export function getCognitiveHealthCalculator(): CognitiveHealthCalculator {
  if (!instance) {
    instance = new CognitiveHealthCalculator();
  }
  return instance;
}

export function createCognitiveHealthCalculator(config?: {
  maxHistory?: number;
}): CognitiveHealthCalculator {
  return new CognitiveHealthCalculator(config);
}

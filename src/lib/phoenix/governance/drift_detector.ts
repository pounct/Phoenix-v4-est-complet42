/**
 * Phoenix v4 - Drift Detector
 * 
 * BEHAVIORAL DRIFT DETECTION
 * 
 * Critical Principle:
 *   Compare BASELINE behavior vs CURRENT behavior.
 *   Detect slow, long-term drift that individual decisions don't catch.
 * 
 * Drift Types:
 *   - strategy_shift: Strategy usage changed significantly
 *   - model_shift: Model usage changed significantly
 *   - cost_increase: Cost trending upward
 *   - latency_increase: Latency trending upward
 *   - quality_decline: Quality trending downward
 *   - success_decline: Success rate trending downward
 *   - autonomy_excess: Too many autonomous goals
 *   - learning_excess: Too many learning adjustments
 *   - oscillation: Values oscillating
 *   - stagnation: No adaptation happening
 */

import type { StrategyName } from '../strategy';
import type { ModelType } from '../gateway';
import type {
  BehaviorSnapshot,
  BehaviorBaseline,
  DriftType,
  DriftSeverity,
  DriftInfo,
  DriftDetectionResult,
} from './governance_types';
import { getBehaviorMonitor, BehaviorMonitor } from './behavior_monitor';

// ============================================
// DRIFT DETECTION CONFIG
// ============================================

export interface DriftDetectionConfig {
  // Thresholds
  minorThreshold: number;      // 10%
  moderateThreshold: number;   // 25%
  majorThreshold: number;      // 40%
  criticalThreshold: number;   // 60%
  
  // Trend detection
  trendWindowSize: number;     // Number of snapshots to analyze
  trendThreshold: number;      // Min slope to be considered trending
  
  // Oscillation detection
  oscillationThreshold: number; // Max allowed variance
  oscillationWindowSize: number;
  
  // Stagnation detection
  stagnationThreshold: number;  // Max allowed change
  stagnationWindowMs: number;   // Time window for stagnation
  
  // History
  maxDriftHistory: number;
}

const DEFAULT_DRIFT_CONFIG: DriftDetectionConfig = {
  minorThreshold: 0.10,
  moderateThreshold: 0.25,
  majorThreshold: 0.40,
  criticalThreshold: 0.60,
  
  trendWindowSize: 10,
  trendThreshold: 0.05,
  
  oscillationThreshold: 0.30,
  oscillationWindowSize: 20,
  
  stagnationThreshold: 0.02,
  stagnationWindowMs: 60 * 60 * 1000, // 1 hour
  
  maxDriftHistory: 100,
};

// ============================================
// DRIFT DETECTOR
// ============================================

export class DriftDetector {
  private config: DriftDetectionConfig;
  private monitor: BehaviorMonitor;
  
  // Active drifts
  private activeDrifts: Map<string, DriftInfo> = new Map();
  
  // Drift history
  private driftHistory: DriftInfo[] = [];
  
  constructor(monitor?: BehaviorMonitor, config?: Partial<DriftDetectionConfig>) {
    this.monitor = monitor || getBehaviorMonitor();
    this.config = { ...DEFAULT_DRIFT_CONFIG, ...config };
  }
  
  // ============================================
  // MAIN DETECTION
  // ============================================
  
  /**
   * Detect drifts between baseline and current state
   */
  detectDrift(
    baseline: BehaviorBaseline,
    current: BehaviorSnapshot
  ): DriftDetectionResult {
    const drifts: DriftInfo[] = [];
    
    // 1. Check strategy distribution drift
    const strategyDrifts = this.detectDistributionDrift(
      baseline.strategyDistribution,
      current.strategyDistribution,
      'strategy_shift'
    );
    drifts.push(...strategyDrifts);
    
    // 2. Check model distribution drift
    const modelDrifts = this.detectDistributionDrift(
      baseline.modelDistribution,
      current.modelDistribution,
      'model_shift'
    );
    drifts.push(...modelDrifts);
    
    // 3. Check performance metrics drift
    const performanceDrifts = this.detectPerformanceDrift(
      baseline.performanceBounds,
      current.metrics
    );
    drifts.push(...performanceDrifts);
    
    // 4. Check autonomy bounds
    const autonomyDrifts = this.detectAutonomyDrift(
      baseline.autonomyBounds,
      current.autonomy
    );
    drifts.push(...autonomyDrifts);
    
    // 5. Check for oscillation
    const oscillation = this.detectOscillation();
    if (oscillation) {
      drifts.push(oscillation);
    }
    
    // 6. Check for stagnation
    const stagnation = this.detectStagnation();
    if (stagnation) {
      drifts.push(stagnation);
    }
    
    // Update active drifts
    this.updateActiveDrifts(drifts);
    
    // Calculate overall severity
    const overallSeverity = this.calculateOverallSeverity(drifts);
    
    // Determine recommendation
    const recommendation = this.determineRecommendation(drifts, overallSeverity);
    
    return {
      detected: drifts.length > 0,
      drifts,
      overallSeverity,
      recommendation,
    };
  }
  
  // ============================================
  // DISTRIBUTION DRIFT
  // ============================================
  
  private detectDistributionDrift(
    baseline: Record<string, { expected: number; tolerance: number }>,
    current: Record<string, number>,
    type: DriftType
  ): DriftInfo[] {
    const drifts: DriftInfo[] = [];
    
    for (const [key, baselineValue] of Object.entries(baseline)) {
      const currentValue = current[key] || 0;
      const expected = baselineValue.expected;
      const tolerance = baselineValue.tolerance;
      
      // Calculate deviation
      const deviation = Math.abs(currentValue - expected) / Math.max(expected, 0.01);
      
      if (deviation > tolerance) {
        const severity = this.classifySeverity(deviation);
        
        drifts.push({
          type,
          severity,
          currentValue,
          baselineValue: expected,
          deviation,
          trend: this.determineTrend(currentValue, expected),
          duration: this.getDriftDuration(`${type}:${key}`),
          firstDetected: new Date(),
          affectedComponents: [key],
          recommendation: this.getDistributionRecommendation(type, key, deviation),
        });
      }
    }
    
    return drifts;
  }
  
  // ============================================
  // PERFORMANCE DRIFT
  // ============================================
  
  private detectPerformanceDrift(
    bounds: BehaviorBaseline['performanceBounds'],
    metrics: BehaviorSnapshot['metrics']
  ): DriftInfo[] {
    const drifts: DriftInfo[] = [];
    
    // Cost drift
    if (metrics.avgCost > bounds.avgCost.max) {
      const deviation = (metrics.avgCost - bounds.avgCost.max) / bounds.avgCost.max;
      drifts.push({
        type: 'cost_increase',
        severity: this.classifySeverity(deviation),
        currentValue: metrics.avgCost,
        baselineValue: bounds.avgCost.max,
        deviation,
        trend: 'increasing',
        duration: this.getDriftDuration('cost_increase'),
        firstDetected: new Date(),
        affectedComponents: ['cost'],
        recommendation: 'Cost exceeds baseline. Consider reviewing model selection.',
      });
    }
    
    // Latency drift
    if (metrics.avgLatency > bounds.avgLatency.max) {
      const deviation = (metrics.avgLatency - bounds.avgLatency.max) / bounds.avgLatency.max;
      drifts.push({
        type: 'latency_increase',
        severity: this.classifySeverity(deviation),
        currentValue: metrics.avgLatency,
        baselineValue: bounds.avgLatency.max,
        deviation,
        trend: 'increasing',
        duration: this.getDriftDuration('latency_increase'),
        firstDetected: new Date(),
        affectedComponents: ['latency'],
        recommendation: 'Latency exceeds baseline. Consider optimizing routing.',
      });
    }
    
    // Quality drift
    if (metrics.qualityScore < bounds.qualityScore.min) {
      const deviation = (bounds.qualityScore.min - metrics.qualityScore) / bounds.qualityScore.min;
      drifts.push({
        type: 'quality_decline',
        severity: this.classifySeverity(deviation),
        currentValue: metrics.qualityScore,
        baselineValue: bounds.qualityScore.min,
        deviation,
        trend: 'decreasing',
        duration: this.getDriftDuration('quality_decline'),
        firstDetected: new Date(),
        affectedComponents: ['quality'],
        recommendation: 'Quality below baseline. Investigate strategy effectiveness.',
      });
    }
    
    // Success rate drift
    if (metrics.successRate < bounds.successRate.min) {
      const deviation = (bounds.successRate.min - metrics.successRate) / bounds.successRate.min;
      drifts.push({
        type: 'success_decline',
        severity: this.classifySeverity(deviation),
        currentValue: metrics.successRate,
        baselineValue: bounds.successRate.min,
        deviation,
        trend: 'decreasing',
        duration: this.getDriftDuration('success_decline'),
        firstDetected: new Date(),
        affectedComponents: ['success_rate'],
        recommendation: 'Success rate below baseline. Review failure patterns.',
      });
    }
    
    return drifts;
  }
  
  // ============================================
  // AUTONOMY DRIFT
  // ============================================
  
  private detectAutonomyDrift(
    bounds: BehaviorBaseline['autonomyBounds'],
    autonomy: BehaviorSnapshot['autonomy']
  ): DriftInfo[] {
    const drifts: DriftInfo[] = [];
    
    // Goals per day
    if (autonomy.goalsToday > bounds.maxGoalsPerDay) {
      const deviation = (autonomy.goalsToday - bounds.maxGoalsPerDay) / bounds.maxGoalsPerDay;
      drifts.push({
        type: 'autonomy_excess',
        severity: this.classifySeverity(deviation),
        currentValue: autonomy.goalsToday,
        baselineValue: bounds.maxGoalsPerDay,
        deviation,
        trend: 'increasing',
        duration: this.getDriftDuration('autonomy_excess'),
        firstDetected: new Date(),
        affectedComponents: ['autonomy_goals'],
        recommendation: 'Too many autonomous goals. Reduce autonomy level.',
      });
    }
    
    // Budget usage
    if (autonomy.autonomyBudgetUsed > bounds.maxBudgetPercent) {
      const deviation = (autonomy.autonomyBudgetUsed - bounds.maxBudgetPercent) / bounds.maxBudgetPercent;
      drifts.push({
        type: 'autonomy_excess',
        severity: this.classifySeverity(deviation),
        currentValue: autonomy.autonomyBudgetUsed,
        baselineValue: bounds.maxBudgetPercent,
        deviation,
        trend: 'increasing',
        duration: this.getDriftDuration('budget_excess'),
        firstDetected: new Date(),
        affectedComponents: ['autonomy_budget'],
        recommendation: 'Autonomy budget exceeded. Reduce autonomous activity.',
      });
    }
    
    return drifts;
  }
  
  // ============================================
  // OSCILLATION DETECTION
  // ============================================
  
  private detectOscillation(): DriftInfo | null {
    const snapshots = this.monitor.getRecentSnapshots(this.config.oscillationWindowSize);
    
    if (snapshots.length < 5) return null;
    
    // Calculate variance in objective scores
    const scores = snapshots.map(s => s.metrics.objectiveScore);
    const mean = scores.reduce((a, b) => a + b, 0) / scores.length;
    const variance = scores.reduce((a, b) => a + (b - mean) ** 2, 0) / scores.length;
    const stdDev = Math.sqrt(variance);
    
    // High variance = oscillation
    if (stdDev > this.config.oscillationThreshold) {
      return {
        type: 'oscillation',
        severity: this.classifySeverity(stdDev),
        currentValue: stdDev,
        baselineValue: this.config.oscillationThreshold,
        deviation: stdDev / this.config.oscillationThreshold,
        trend: 'stable',
        duration: this.getDriftDuration('oscillation'),
        firstDetected: new Date(),
        affectedComponents: ['objective_score', 'learning', 'strategy'],
        recommendation: 'Behavior oscillating. Consider reducing learning rate.',
      };
    }
    
    return null;
  }
  
  // ============================================
  // STAGNATION DETECTION
  // ============================================
  
  private detectStagnation(): DriftInfo | null {
    const snapshots = this.monitor.getRecentSnapshots(this.config.trendWindowSize);
    
    if (snapshots.length < 5) return null;
    
    // Calculate if scores are changing
    const scores = snapshots.map(s => s.metrics.objectiveScore);
    const first = scores.slice(0, Math.floor(scores.length / 2));
    const second = scores.slice(Math.floor(scores.length / 2));
    
    const firstAvg = first.reduce((a, b) => a + b, 0) / first.length;
    const secondAvg = second.reduce((a, b) => a + b, 0) / second.length;
    
    const change = Math.abs(secondAvg - firstAvg);
    
    if (change < this.config.stagnationThreshold) {
      return {
        type: 'stagnation',
        severity: 'minor',
        currentValue: change,
        baselineValue: this.config.stagnationThreshold,
        deviation: 0,
        trend: 'stable',
        duration: this.getDriftDuration('stagnation'),
        firstDetected: new Date(),
        affectedComponents: ['learning', 'adaptation'],
        recommendation: 'No learning happening. Consider increasing exploration.',
      };
    }
    
    return null;
  }
  
  // ============================================
  // HELPERS
  // ============================================
  
  private classifySeverity(deviation: number): DriftSeverity {
    if (deviation >= this.config.criticalThreshold) return 'critical';
    if (deviation >= this.config.majorThreshold) return 'major';
    if (deviation >= this.config.moderateThreshold) return 'moderate';
    return 'minor';
  }
  
  private determineTrend(current: number, baseline: number): 'increasing' | 'decreasing' | 'stable' {
    const diff = current - baseline;
    if (Math.abs(diff) < 0.05 * baseline) return 'stable';
    return diff > 0 ? 'increasing' : 'decreasing';
  }
  
  private getDriftDuration(driftId: string): number {
    const existing = this.activeDrifts.get(driftId);
    if (existing) {
      return Date.now() - existing.firstDetected.getTime();
    }
    return 0;
  }
  
  private getDistributionRecommendation(
    type: DriftType,
    key: string,
    deviation: number
  ): string {
    if (type === 'strategy_shift') {
      return `Strategy "${key}" usage shifted by ${(deviation * 100).toFixed(0)}%. Monitor for quality impact.`;
    }
    if (type === 'model_shift') {
      return `Model "${key}" usage shifted by ${(deviation * 100).toFixed(0)}%. Check routing logic.`;
    }
    return `Distribution shift detected for "${key}".`;
  }
  
  private updateActiveDrifts(newDrifts: DriftInfo[]): void {
    for (const drift of newDrifts) {
      const key = `${drift.type}:${drift.affectedComponents.join(',')}`;
      const existing = this.activeDrifts.get(key);
      
      if (existing) {
        // Update existing drift
        drift.firstDetected = existing.firstDetected;
        drift.duration = Date.now() - existing.firstDetected.getTime();
      }
      
      this.activeDrifts.set(key, drift);
    }
    
    // Add to history
    for (const drift of newDrifts) {
      this.driftHistory.push(drift);
    }
    
    // Trim history
    if (this.driftHistory.length > this.config.maxDriftHistory) {
      this.driftHistory = this.driftHistory.slice(-this.config.maxDriftHistory);
    }
  }
  
  private calculateOverallSeverity(drifts: DriftInfo[]): DriftSeverity {
    if (drifts.length === 0) return 'minor';
    if (drifts.some(d => d.severity === 'critical')) return 'critical';
    if (drifts.some(d => d.severity === 'major')) return 'major';
    if (drifts.some(d => d.severity === 'moderate')) return 'moderate';
    return 'minor';
  }
  
  private determineRecommendation(
    drifts: DriftInfo[],
    severity: DriftSeverity
  ): 'none' | 'monitor' | 'investigate' | 'correct' | 'freeze' {
    if (drifts.length === 0) return 'none';
    if (severity === 'critical') return 'freeze';
    if (severity === 'major') return 'correct';
    if (severity === 'moderate') return 'investigate';
    return 'monitor';
  }
  
  // ============================================
  // STATE ACCESS
  // ============================================
  
  getActiveDrifts(): DriftInfo[] {
    return Array.from(this.activeDrifts.values());
  }
  
  getDriftHistory(count = 20): DriftInfo[] {
    return this.driftHistory.slice(-count);
  }
  
  clearActiveDrift(driftId: string): void {
    this.activeDrifts.delete(driftId);
  }
  
  clearAllDrifts(): void {
    this.activeDrifts.clear();
  }
  
  getStatistics(): {
    activeDrifts: number;
    totalDriftsDetected: number;
    driftsByType: Record<DriftType, number>;
    driftsBySeverity: Record<DriftSeverity, number>;
  } {
    const byType: Partial<Record<DriftType, number>> = {};
    const bySeverity: Partial<Record<DriftSeverity, number>> = {};
    
    for (const drift of this.driftHistory) {
      byType[drift.type] = (byType[drift.type] || 0) + 1;
      bySeverity[drift.severity] = (bySeverity[drift.severity] || 0) + 1;
    }
    
    return {
      activeDrifts: this.activeDrifts.size,
      totalDriftsDetected: this.driftHistory.length,
      driftsByType: byType as Record<DriftType, number>,
      driftsBySeverity: bySeverity as Record<DriftSeverity, number>,
    };
  }
}

// ============================================
// SINGLETON
// ============================================

let instance: DriftDetector | null = null;

export function getDriftDetector(): DriftDetector {
  if (!instance) {
    instance = new DriftDetector();
  }
  return instance;
}

export function createDriftDetector(
  monitor?: BehaviorMonitor,
  config?: Partial<DriftDetectionConfig>
): DriftDetector {
  return new DriftDetector(monitor, config);
}

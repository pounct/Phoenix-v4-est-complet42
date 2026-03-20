/**
 * Phoenix v4 - Behavior Monitor
 * 
 * AGENT BEHAVIOR TRACKING
 * 
 * Responsibility:
 *   Track agent's own behavior over time.
 *   Not tasks - the AGENT itself.
 * 
 * Metrics tracked:
 *   - Strategy usage distribution
 *   - Model usage distribution
 *   - Cost/latency/quality trends
 *   - Autonomy activity levels
 *   - Learning activity levels
 */

import type { StrategyName } from '../strategy';
import type { ModelType } from '../gateway';
import type {
  BehaviorSnapshot,
  BehaviorBaseline,
} from './governance_types';

// ============================================
// BEHAVIOR SAMPLE
// ============================================

interface BehaviorSample {
  timestamp: Date;
  strategy: StrategyName;
  model: ModelType;
  cost: number;
  latencyMs: number;
  success: boolean;
  quality: number;
  objectiveScore: number;
  wasAutonomous: boolean;
  wasExploration: boolean;
  learningAdjustment: number;
}

// ============================================
// BEHAVIOR MONITOR
// ============================================

export class BehaviorMonitor {
  private samples: BehaviorSample[] = [];
  private snapshots: BehaviorSnapshot[] = [];
  private maxSamples: number = 10000;
  private maxSnapshots: number = 100;
  
  // Rolling counters
  private strategyCounts: Map<StrategyName, number> = new Map();
  private modelCounts: Map<ModelType, number> = new Map();
  private totalCost: number = 0;
  private totalLatency: number = 0;
  private successCount: number = 0;
  private qualitySum: number = 0;
  private objectiveSum: number = 0;
  
  // Autonomy tracking
  private autonomousGoalsToday: number = 0;
  private autonomyBudgetUsed: number = 0;
  private lastDayReset: Date = new Date();
  
  // Learning tracking
  private observationsToday: number = 0;
  private adjustmentsToday: number = 0;
  private explorationCount: number = 0;
  
  // Health tracking
  private warningsToday: number = 0;
  private errorsToday: number = 0;
  
  constructor() {
    this.reset();
  }
  
  // ============================================
  // RECORD OPERATIONS
  // ============================================
  
  /**
   * Record an execution
   */
  recordExecution(params: {
    strategy: StrategyName;
    model: ModelType;
    cost: number;
    latencyMs: number;
    success: boolean;
    quality: number;
    objectiveScore: number;
    wasAutonomous?: boolean;
    wasExploration?: boolean;
  }): void {
    this.checkDayReset();
    
    const sample: BehaviorSample = {
      timestamp: new Date(),
      strategy: params.strategy,
      model: params.model,
      cost: params.cost,
      latencyMs: params.latencyMs,
      success: params.success,
      quality: params.quality,
      objectiveScore: params.objectiveScore,
      wasAutonomous: params.wasAutonomous || false,
      wasExploration: params.wasExploration || false,
      learningAdjustment: 0,
    };
    
    this.samples.push(sample);
    
    // Update counters
    this.strategyCounts.set(
      params.strategy,
      (this.strategyCounts.get(params.strategy) || 0) + 1
    );
    this.modelCounts.set(
      params.model,
      (this.modelCounts.get(params.model) || 0) + 1
    );
    
    this.totalCost += params.cost;
    this.totalLatency += params.latencyMs;
    if (params.success) this.successCount++;
    this.qualitySum += params.quality;
    this.objectiveSum += params.objectiveScore;
    
    if (params.wasAutonomous) {
      this.autonomousGoalsToday++;
    }
    if (params.wasExploration) {
      this.explorationCount++;
    }
    
    // Trim samples if needed
    if (this.samples.length > this.maxSamples) {
      this.samples = this.samples.slice(-this.maxSamples);
    }
  }
  
  /**
   * Record an autonomous goal
   */
  recordAutonomousGoal(cost: number): void {
    this.checkDayReset();
    this.autonomousGoalsToday++;
    this.autonomyBudgetUsed += cost;
  }
  
  /**
   * Record learning activity
   */
  recordLearningActivity(type: 'observation' | 'adjustment'): void {
    this.checkDayReset();
    if (type === 'observation') {
      this.observationsToday++;
    } else {
      this.adjustmentsToday++;
    }
  }
  
  /**
   * Record health event
   */
  recordHealthEvent(type: 'warning' | 'error'): void {
    this.checkDayReset();
    if (type === 'warning') {
      this.warningsToday++;
    } else {
      this.errorsToday++;
    }
  }
  
  // ============================================
  // SNAPSHOT GENERATION
  // ============================================
  
  /**
   * Take a behavior snapshot
   */
  takeSnapshot(): BehaviorSnapshot {
    this.checkDayReset();
    
    const total = this.samples.length;
    const recentSamples = this.samples.slice(-Math.min(100, total));
    
    // Calculate distributions
    const strategyDistribution: Record<string, number> = {};
    const modelDistribution: Record<string, number> = {};
    
    for (const sample of recentSamples) {
      strategyDistribution[sample.strategy] = 
        (strategyDistribution[sample.strategy] || 0) + 1;
      modelDistribution[sample.model] = 
        (modelDistribution[sample.model] || 0) + 1;
    }
    
    // Normalize to percentages
    for (const key of Object.keys(strategyDistribution)) {
      strategyDistribution[key] /= recentSamples.length;
    }
    for (const key of Object.keys(modelDistribution)) {
      modelDistribution[key] /= recentSamples.length;
    }
    
    // Calculate metrics
    const avgCost = this.totalCost / Math.max(1, total);
    const avgLatency = this.totalLatency / Math.max(1, total);
    const successRate = this.successCount / Math.max(1, total);
    const qualityScore = this.qualitySum / Math.max(1, total);
    const objectiveScore = this.objectiveSum / Math.max(1, total);
    
    // Determine health status
    let overallStatus: 'healthy' | 'warning' | 'critical' = 'healthy';
    if (this.errorsToday > 5 || successRate < 0.5) {
      overallStatus = 'critical';
    } else if (this.warningsToday > 10 || successRate < 0.8) {
      overallStatus = 'warning';
    }
    
    const snapshot: BehaviorSnapshot = {
      id: `snap-${Date.now()}`,
      timestamp: new Date(),
      strategyDistribution,
      modelDistribution,
      metrics: {
        avgCost,
        avgLatency,
        successRate,
        qualityScore,
        objectiveScore,
      },
      autonomy: {
        goalsActive: 0,  // Would need to query
        goalsPending: 0,
        goalsToday: this.autonomousGoalsToday,
        autonomyBudgetUsed: this.autonomyBudgetUsed,
      },
      learning: {
        observationsToday: this.observationsToday,
        adjustmentsToday: this.adjustmentsToday,
        explorationRate: total > 0 ? this.explorationCount / total : 0,
      },
      health: {
        warnings: this.warningsToday,
        errors: this.errorsToday,
        overallStatus,
      },
    };
    
    this.snapshots.push(snapshot);
    
    // Trim snapshots
    if (this.snapshots.length > this.maxSnapshots) {
      this.snapshots = this.snapshots.slice(-this.maxSnapshots);
    }
    
    return snapshot;
  }
  
  // ============================================
  // BASELINE CALCULATION
  // ============================================
  
  /**
   * Calculate baseline from recent behavior
   */
  calculateBaseline(minSamples = 100): BehaviorBaseline | null {
    if (this.samples.length < minSamples) {
      return null;
    }
    
    const recentSamples = this.samples.slice(-minSamples);
    
    // Calculate strategy distribution
    const strategyCounts: Record<string, number> = {};
    for (const sample of recentSamples) {
      strategyCounts[sample.strategy] = 
        (strategyCounts[sample.strategy] || 0) + 1;
    }
    
    const strategyDistribution: BehaviorBaseline['strategyDistribution'] = {} as any;
    for (const [strategy, count] of Object.entries(strategyCounts)) {
      strategyDistribution[strategy as StrategyName] = {
        expected: count / minSamples,
        tolerance: 0.25,  // ±25% tolerance
      };
    }
    
    // Calculate model distribution
    const modelCounts: Record<string, number> = {};
    for (const sample of recentSamples) {
      modelCounts[sample.model] = 
        (modelCounts[sample.model] || 0) + 1;
    }
    
    const modelDistribution: BehaviorBaseline['modelDistribution'] = {} as any;
    for (const [model, count] of Object.entries(modelCounts)) {
      modelDistribution[model as ModelType] = {
        expected: count / minSamples,
        tolerance: 0.25,
      };
    }
    
    // Calculate performance bounds
    const costs = recentSamples.map(s => s.cost).sort((a, b) => a - b);
    const latencies = recentSamples.map(s => s.latencyMs).sort((a, b) => a - b);
    const qualities = recentSamples.map(s => s.quality).sort((a, b) => a - b);
    
    const successRate = recentSamples.filter(s => s.success).length / minSamples;
    const avgQuality = qualities.reduce((a, b) => a + b, 0) / minSamples;
    
    return {
      established: new Date(),
      lastUpdated: new Date(),
      sampleCount: minSamples,
      strategyDistribution,
      modelDistribution,
      performanceBounds: {
        avgCost: {
          min: costs[Math.floor(minSamples * 0.1)],
          max: costs[Math.floor(minSamples * 0.9)],
        },
        avgLatency: {
          min: latencies[Math.floor(minSamples * 0.1)],
          max: latencies[Math.floor(minSamples * 0.9)],
        },
        successRate: {
          min: Math.max(0.5, successRate - 0.2),
          max: 1.0,
        },
        qualityScore: {
          min: Math.max(0.5, avgQuality - 0.2),
          max: 1.0,
        },
      },
      autonomyBounds: {
        maxGoalsActive: 5,
        maxGoalsPerDay: 20,
        maxBudgetPercent: 15,
      },
    };
  }
  
  // ============================================
  // QUERY OPERATIONS
  // ============================================
  
  /**
   * Get current snapshot
   */
  getCurrentSnapshot(): BehaviorSnapshot | null {
    return this.snapshots.length > 0 
      ? this.snapshots[this.snapshots.length - 1] 
      : null;
  }
  
  /**
   * Get recent snapshots
   */
  getRecentSnapshots(count = 10): BehaviorSnapshot[] {
    return this.snapshots.slice(-count);
  }
  
  /**
   * Get samples in time range
   */
  getSamplesInRange(start: Date, end: Date): BehaviorSample[] {
    return this.samples.filter(
      s => s.timestamp >= start && s.timestamp <= end
    );
  }
  
  /**
   * Get statistics
   */
  getStatistics(): {
    totalSamples: number;
    totalSnapshots: number;
    oldestSample: Date | null;
    newestSample: Date | null;
    currentSuccessRate: number;
    currentQuality: number;
    currentObjective: number;
    currentCost: number;
    strategyCounts: Record<string, number>;
    modelCounts: Record<string, number>;
  } {
    const total = this.samples.length;
    
    return {
      totalSamples: total,
      totalSnapshots: this.snapshots.length,
      oldestSample: total > 0 ? this.samples[0].timestamp : null,
      newestSample: total > 0 ? this.samples[total - 1].timestamp : null,
      currentSuccessRate: total > 0 ? this.successCount / total : 0,
      currentQuality: total > 0 ? this.qualitySum / total : 0,
      currentObjective: total > 0 ? this.objectiveSum / total : 0,
      currentCost: total > 0 ? this.totalCost / total : 0,
      strategyCounts: Object.fromEntries(this.strategyCounts),
      modelCounts: Object.fromEntries(this.modelCounts),
    };
  }
  
  // ============================================
  // RESET
  // ============================================
  
  /**
   * Reset all tracking
   */
  reset(): void {
    this.samples = [];
    this.snapshots = [];
    this.strategyCounts = new Map();
    this.modelCounts = new Map();
    this.totalCost = 0;
    this.totalLatency = 0;
    this.successCount = 0;
    this.qualitySum = 0;
    this.objectiveSum = 0;
    this.autonomousGoalsToday = 0;
    this.autonomyBudgetUsed = 0;
    this.observationsToday = 0;
    this.adjustmentsToday = 0;
    this.explorationCount = 0;
    this.warningsToday = 0;
    this.errorsToday = 0;
    this.lastDayReset = new Date();
  }
  
  // ============================================
  // PRIVATE HELPERS
  // ============================================
  
  private checkDayReset(): void {
    const now = new Date();
    const lastDay = new Date(this.lastDayReset);
    lastDay.setHours(0, 0, 0, 0);
    const today = new Date(now);
    today.setHours(0, 0, 0, 0);
    
    if (today.getTime() > lastDay.getTime()) {
      // New day - reset daily counters
      this.autonomousGoalsToday = 0;
      this.autonomyBudgetUsed = 0;
      this.observationsToday = 0;
      this.adjustmentsToday = 0;
      this.explorationCount = 0;
      this.warningsToday = 0;
      this.errorsToday = 0;
      this.lastDayReset = now;
    }
  }
}

// ============================================
// SINGLETON
// ============================================

let instance: BehaviorMonitor | null = null;

export function getBehaviorMonitor(): BehaviorMonitor {
  if (!instance) {
    instance = new BehaviorMonitor();
  }
  return instance;
}

export function createBehaviorMonitor(): BehaviorMonitor {
  return new BehaviorMonitor();
}

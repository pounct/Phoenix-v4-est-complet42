/**
 * Phoenix v4 - Value Tracker
 * 
 * AUTONOMY VALUE/COST TRACKING
 * 
 * Critical Principle:
 *   Autonomy must produce: value > cost
 *   
 * If autonomy is a net negative, it becomes noise.
 * This module tracks whether autonomous actions
 * are actually valuable.
 */

import type { GoalType } from '../autonomy';
import type {
  AutonomyValue,
  ValueHistoryEntry,
} from './governance_types';

// ============================================
// VALUE TRACKING CONFIG
// ============================================

export interface ValueTrackingConfig {
  // Value estimation
  qualityValueMultiplier: number;  // Quality score -> value
  timeSavedMultiplier: number;      // Time saved -> value
  
  // Cost estimation
  costPerExecution: number;         // Base cost
  autonomyOverhead: number;         // Extra cost for autonomous goals
  
  // Thresholds
  negativeValueThreshold: number;   // Net value below this = warning
  negativeValuePeriods: number;     // How many periods before action
  
  // History
  maxHistoryEntries: number;
}

const DEFAULT_VALUE_TRACKING_CONFIG: ValueTrackingConfig = {
  qualityValueMultiplier: 0.1,
  timeSavedMultiplier: 0.01,
  costPerExecution: 0.01,
  autonomyOverhead: 0.005,
  negativeValueThreshold: -0.05,
  negativeValuePeriods: 3,
  maxHistoryEntries: 100,
};

// ============================================
// GOAL VALUE ENTRY
// ============================================

interface GoalValueEntry {
  goalId: string;
  goalType: GoalType;
  timestamp: Date;
  
  value: number;
  cost: number;
  netValue: number;
  
  success: boolean;
  qualityGenerated: number;
  timeSavedMs: number;
}

// ============================================
// VALUE TRACKER
// ============================================

export class ValueTracker {
  private config: ValueTrackingConfig;
  
  // Goal tracking
  private goalEntries: GoalValueEntry[] = [];
  
  // Period tracking
  private currentPeriod: AutonomyValue | null = null;
  private periodStart: Date = new Date();
  private periodDuration: number = 60 * 60 * 1000; // 1 hour
  
  // History
  private valueHistory: ValueHistoryEntry[] = [];
  private consecutiveNegative: number = 0;
  
  // Aggregates
  private totalValueGenerated: number = 0;
  private totalCostSpent: number = 0;
  private goalsByType: Map<GoalType, { value: number; cost: number; count: number }> = new Map();
  
  constructor(config?: Partial<ValueTrackingConfig>) {
    this.config = { ...DEFAULT_VALUE_TRACKING_CONFIG, ...config };
    this.startNewPeriod();
  }
  
  // ============================================
  // GOAL RECORDING
  // ============================================
  
  /**
   * Record a goal's value/cost
   */
  recordGoal(params: {
    goalId: string;
    goalType: GoalType;
    success: boolean;
    qualityGenerated: number;
    timeSavedMs: number;
    executionCost: number;
    wasAutonomous: boolean;
  }): GoalValueEntry {
    // Calculate value
    const qualityValue = params.qualityGenerated * this.config.qualityValueMultiplier;
    const timeValue = params.timeSavedMs * this.config.timeSavedMultiplier;
    const value = qualityValue + timeValue + (params.success ? 0.05 : 0);
    
    // Calculate cost
    const baseCost = params.executionCost + this.config.costPerExecution;
    const autonomyCost = params.wasAutonomous ? this.config.autonomyOverhead : 0;
    const cost = baseCost + autonomyCost;
    
    // Calculate net
    const netValue = value - cost;
    
    const entry: GoalValueEntry = {
      goalId: params.goalId,
      goalType: params.goalType,
      timestamp: new Date(),
      value,
      cost,
      netValue,
      success: params.success,
      qualityGenerated: params.qualityGenerated,
      timeSavedMs: params.timeSavedMs,
    };
    
    this.goalEntries.push(entry);
    
    // Update aggregates
    this.totalValueGenerated += value;
    this.totalCostSpent += cost;
    
    // Update by-type tracking
    const typeStats = this.goalsByType.get(params.goalType) || {
      value: 0,
      cost: 0,
      count: 0,
    };
    typeStats.value += value;
    typeStats.cost += cost;
    typeStats.count++;
    this.goalsByType.set(params.goalType, typeStats);
    
    // Trim entries
    if (this.goalEntries.length > 1000) {
      this.goalEntries = this.goalEntries.slice(-1000);
    }
    
    return entry;
  }
  
  // ============================================
  // PERIOD TRACKING
  // ============================================
  
  /**
   * Get current period value
   */
  getCurrentPeriod(): AutonomyValue {
    this.checkPeriodEnd();
    return this.currentPeriod!;
  }
  
  /**
   * Check if period should end
   */
  private checkPeriodEnd(): void {
    const now = Date.now();
    if (now - this.periodStart.getTime() >= this.periodDuration) {
      this.endPeriod();
    }
  }
  
  /**
   * End current period and start new one
   */
  endPeriod(): AutonomyValue {
    // Calculate period metrics
    const periodEntries = this.goalEntries.filter(
      e => e.timestamp >= this.periodStart
    );
    
    const goalsCreated = periodEntries.length;
    const goalsCompleted = periodEntries.filter(e => e.success).length;
    const goalsFailed = goalsCreated - goalsCompleted;
    
    const valueGenerated = periodEntries.reduce((sum, e) => sum + e.value, 0);
    const costGenerated = periodEntries.reduce((sum, e) => sum + e.cost, 0);
    const netValue = valueGenerated - costGenerated;
    const roi = costGenerated > 0 ? valueGenerated / costGenerated : 0;
    
    // Calculate value by type
    const valueByType: Record<GoalType, number> = {
      user: 0,
      optimization: 0,
      maintenance: 0,
      investigation: 0,
      learning: 0,
      recovery: 0,
    };
    const costByType: Record<GoalType, number> = { ...valueByType };
    
    for (const entry of periodEntries) {
      valueByType[entry.goalType] += entry.value;
      costByType[entry.goalType] += entry.cost;
    }
    
    // Determine trend
    const recentHistory = this.valueHistory.slice(-5);
    let trend: 'improving' | 'stable' | 'declining' = 'stable';
    
    if (recentHistory.length >= 3) {
      const recentAvg = recentHistory.slice(-3).reduce((s, e) => s + e.netValue, 0) / 3;
      const olderAvg = recentHistory.slice(0, 3).reduce((s, e) => s + e.netValue, 0) / 3;
      
      if (recentAvg > olderAvg * 1.1) {
        trend = 'improving';
      } else if (recentAvg < olderAvg * 0.9) {
        trend = 'declining';
      }
    }
    
    const periodValue: AutonomyValue = {
      period: {
        start: this.periodStart,
        end: new Date(),
      },
      goalsCreated,
      goalsAccepted: goalsCreated, // Same for now
      goalsCompleted,
      goalsFailed,
      valueGenerated,
      costGenerated,
      netValue,
      roi,
      valueByType,
      costByType,
      trend,
    };
    
    // Add to history
    this.valueHistory.push({
      timestamp: new Date(),
      netValue,
      roi,
      goalsCount: goalsCreated,
    });
    
    // Trim history
    if (this.valueHistory.length > this.config.maxHistoryEntries) {
      this.valueHistory = this.valueHistory.slice(-this.config.maxHistoryEntries);
    }
    
    // Check for negative trend
    if (netValue < this.config.negativeValueThreshold) {
      this.consecutiveNegative++;
    } else {
      this.consecutiveNegative = 0;
    }
    
    this.currentPeriod = periodValue;
    this.startNewPeriod();
    
    return periodValue;
  }
  
  private startNewPeriod(): void {
    this.periodStart = new Date();
    this.currentPeriod = {
      period: {
        start: this.periodStart,
        end: new Date(this.periodStart.getTime() + this.periodDuration),
      },
      goalsCreated: 0,
      goalsAccepted: 0,
      goalsCompleted: 0,
      goalsFailed: 0,
      valueGenerated: 0,
      costGenerated: 0,
      netValue: 0,
      roi: 0,
      valueByType: {
        user: 0,
        optimization: 0,
        maintenance: 0,
        investigation: 0,
        learning: 0,
        recovery: 0,
      },
      costByType: {
        user: 0,
        optimization: 0,
        maintenance: 0,
        investigation: 0,
        learning: 0,
        recovery: 0,
      },
      trend: 'stable',
    };
  }
  
  // ============================================
  // VALUE ANALYSIS
  // ============================================
  
  /**
   * Check if autonomy is producing value
   */
  isAutonomyValuable(): {
    isValuable: boolean;
    netValue: number;
    roi: number;
    consecutiveNegative: number;
    warning: string | null;
    recommendation: string | null;
  } {
    const period = this.getCurrentPeriod();
    const history = this.valueHistory.slice(-10);
    const avgNetValue = history.length > 0
      ? history.reduce((s, e) => s + e.netValue, 0) / history.length
      : 0;
    
    let warning: string | null = null;
    let recommendation: string | null = null;
    
    if (this.consecutiveNegative >= this.config.negativeValuePeriods) {
      warning = `Autonomy has been net negative for ${this.consecutiveNegative} periods`;
      recommendation = 'Consider reducing autonomous activity or adjusting goal generation criteria';
    } else if (avgNetValue < 0) {
      warning = 'Average autonomy value is negative';
      recommendation = 'Review goal types and value estimation';
    } else if (period.roi < 1) {
      warning = `ROI is ${period.roi.toFixed(2)} - value less than cost`;
      recommendation = 'Optimize goal selection for higher value';
    }
    
    return {
      isValuable: avgNetValue >= 0 && this.consecutiveNegative < this.config.negativeValuePeriods,
      netValue: period.netValue,
      roi: period.roi,
      consecutiveNegative: this.consecutiveNegative,
      warning,
      recommendation,
    };
  }
  
  /**
   * Get most valuable goal types
   */
  getMostValuableTypes(): Array<{
    type: GoalType;
    netValue: number;
    roi: number;
    count: number;
  }> {
    const results: Array<{
      type: GoalType;
      netValue: number;
      roi: number;
      count: number;
    }> = [];
    
    for (const [type, stats] of this.goalsByType) {
      results.push({
        type,
        netValue: stats.value - stats.cost,
        roi: stats.cost > 0 ? stats.value / stats.cost : 0,
        count: stats.count,
      });
    }
    
    return results.sort((a, b) => b.netValue - a.netValue);
  }
  
  /**
   * Get value history
   */
  getValueHistory(count = 20): ValueHistoryEntry[] {
    return this.valueHistory.slice(-count);
  }
  
  // ============================================
  // STATISTICS
  // ============================================
  
  getStatistics(): {
    totalGoals: number;
    totalValue: number;
    totalCost: number;
    netValue: number;
    overallRoi: number;
    consecutiveNegativePeriods: number;
    goalsByType: Record<GoalType, { count: number; value: number; cost: number }>;
  } {
    const byType: Record<GoalType, { count: number; value: number; cost: number }> = {
      user: { count: 0, value: 0, cost: 0 },
      optimization: { count: 0, value: 0, cost: 0 },
      maintenance: { count: 0, value: 0, cost: 0 },
      investigation: { count: 0, value: 0, cost: 0 },
      learning: { count: 0, value: 0, cost: 0 },
      recovery: { count: 0, value: 0, cost: 0 },
    };
    
    for (const [type, stats] of this.goalsByType) {
      byType[type] = {
        count: stats.count,
        value: stats.value,
        cost: stats.cost,
      };
    }
    
    return {
      totalGoals: this.goalEntries.length,
      totalValue: this.totalValueGenerated,
      totalCost: this.totalCostSpent,
      netValue: this.totalValueGenerated - this.totalCostSpent,
      overallRoi: this.totalCostSpent > 0 
        ? this.totalValueGenerated / this.totalCostSpent 
        : 0,
      consecutiveNegativePeriods: this.consecutiveNegative,
      goalsByType: byType,
    };
  }
  
  /**
   * Reset tracking
   */
  reset(): void {
    this.goalEntries = [];
    this.valueHistory = [];
    this.consecutiveNegative = 0;
    this.totalValueGenerated = 0;
    this.totalCostSpent = 0;
    this.goalsByType.clear();
    this.startNewPeriod();
  }
}

// ============================================
// SINGLETON
// ============================================

let instance: ValueTracker | null = null;

export function getValueTracker(): ValueTracker {
  if (!instance) {
    instance = new ValueTracker();
  }
  return instance;
}

export function createValueTracker(config?: Partial<ValueTrackingConfig>): ValueTracker {
  return new ValueTracker(config);
}

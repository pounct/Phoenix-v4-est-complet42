/**
 * Phoenix v4 - Objective Guard
 * 
 * HARD CONSTRAINTS FOR OBJECTIVES
 * 
 * Critical Principle:
 *   Even if overall score is good, certain dimensions
 *   have HARD MINIMUMS that must never be violated.
 * 
 * This prevents:
 *   - Agent sacrificing quality for cost
 *   - Agent sacrificing success for speed
 *   - Over-optimization of one dimension
 */

import type {
  ObjectiveConstraint,
  ObjectiveViolation,
  ObjectiveGuardResult,
  OptimizationImbalance,
} from './governance_types';

// ============================================
// OBJECTIVE GUARD CONFIG
// ============================================

export interface ObjectiveGuardConfig {
  // Hard constraints
  constraints: ObjectiveConstraint[];
  
  // Imbalance detection
  imbalanceThreshold: number;   // Max ratio between dimensions
  minDimensionalScore: number;  // Each dimension must be above this
  
  // Weights for overall calculation
  weights: {
    quality: number;
    success: number;
    costEfficiency: number;
    speed: number;
  };
  
  // Auto-correction
  autoCorrect: boolean;
  autoCorrectThreshold: number;
}

const DEFAULT_OBJECTIVE_GUARD_CONFIG: ObjectiveGuardConfig = {
  constraints: [
    { dimension: 'quality', minValue: 0.70, hardMinimum: 0.60, enabled: true },
    { dimension: 'success', minValue: 0.75, hardMinimum: 0.65, enabled: true },
    { dimension: 'costEfficiency', minValue: 0.50, hardMinimum: 0.30, enabled: true },
    { dimension: 'speed', minValue: 0.40, hardMinimum: 0.20, enabled: true },
  ],
  
  imbalanceThreshold: 0.30,  // Max 30% difference between dimensions
  minDimensionalScore: 0.60,
  
  weights: {
    quality: 0.40,
    success: 0.25,
    costEfficiency: 0.20,
    speed: 0.15,
  },
  
  autoCorrect: true,
  autoCorrectThreshold: 0.75,
};

// ============================================
// DIMENSION TRACKER
// ============================================

interface DimensionTracker {
  current: number;
  min: number;
  max: number;
  avg: number;
  count: number;
  trend: 'improving' | 'stable' | 'declining';
}

// ============================================
// OBJECTIVE GUARD
// ============================================

export class ObjectiveGuard {
  private config: ObjectiveGuardConfig;
  
  // Dimension tracking
  private dimensions: Map<string, DimensionTracker> = new Map();
  
  // Violation tracking
  private recentViolations: ObjectiveViolation[] = [];
  private violationCounts: Map<string, number> = new Map();
  
  constructor(config?: Partial<ObjectiveGuardConfig>) {
    this.config = { ...DEFAULT_OBJECTIVE_GUARD_CONFIG, ...config };
    this.initializeDimensions();
  }
  
  // ============================================
  // MAIN CHECK
  // ============================================
  
  /**
   * Check objectives against constraints
   */
  check(
    metrics: {
      quality: number;
      success: number;
      costEfficiency: number;
      speed: number;
    }
  ): ObjectiveGuardResult {
    const violations: ObjectiveViolation[] = [];
    const warnings: string[] = [];
    
    // Update dimension tracking
    this.updateDimensions(metrics);
    
    // Check each constraint
    for (const constraint of this.config.constraints) {
      if (!constraint.enabled) continue;
      
      const dimension = constraint.dimension;
      const value = metrics[dimension as keyof typeof metrics];
      
      // Check hard minimum
      if (value < constraint.hardMinimum) {
        violations.push({
          dimension,
          currentValue: value,
          minimumRequired: constraint.hardMinimum,
          severity: 'critical',
          message: `${dimension} (${value.toFixed(2)}) below hard minimum (${constraint.hardMinimum})`,
        });
      }
      // Check soft minimum
      else if (value < constraint.minValue) {
        violations.push({
          dimension,
          currentValue: value,
          minimumRequired: constraint.minValue,
          severity: 'warning',
          message: `${dimension} (${value.toFixed(2)}) below target (${constraint.minValue})`,
        });
      }
      // Warning if approaching minimum
      else if (value < constraint.minValue * 1.1) {
        warnings.push(`${dimension} approaching minimum threshold`);
      }
    }
    
    // Record violations
    for (const violation of violations) {
      this.recordViolation(violation);
    }
    
    // Calculate overall score
    const overallScore = this.calculateOverallScore(metrics);
    
    // Store recent violations
    this.recentViolations = violations.slice(-20);
    
    return {
      passed: !violations.some(v => v.severity === 'critical'),
      violations,
      warnings,
      overallScore,
    };
  }
  
  // ============================================
  // IMBALANCE DETECTION
  // ============================================
  
  /**
   * Detect optimization imbalance
   */
  detectImbalance(): OptimizationImbalance {
    const dimensionValues: Record<string, number> = {};
    
    for (const [name, tracker] of this.dimensions) {
      dimensionValues[name] = tracker.current;
    }
    
    const values = Object.values(dimensionValues);
    if (values.length < 2) {
      return {
        detected: false,
        overOptimized: [],
        underOptimized: [],
        imbalanceScore: 0,
        recommendation: 'Insufficient data',
      };
    }
    
    const avg = values.reduce((a, b) => a + b, 0) / values.length;
    const max = Math.max(...values);
    const min = Math.min(...values);
    
    // Calculate imbalance score
    const range = max - min;
    const imbalanceScore = range;
    
    // Detect over-optimized dimensions
    const overOptimized: string[] = [];
    const underOptimized: string[] = [];
    
    for (const [name, tracker] of this.dimensions) {
      const value = tracker.current;
      
      if (value > avg + this.config.imbalanceThreshold) {
        overOptimized.push(name);
      } else if (value < avg - this.config.imbalanceThreshold) {
        underOptimized.push(name);
      }
    }
    
    const detected = imbalanceScore > this.config.imbalanceThreshold;
    
    let recommendation = 'Dimensions are balanced';
    if (detected) {
      if (overOptimized.length > 0 && underOptimized.length > 0) {
        recommendation = `Over-optimized: ${overOptimized.join(', ')}. Under-optimized: ${underOptimized.join(', ')}. Rebalance priorities.`;
      } else if (overOptimized.length > 0) {
        recommendation = `Over-optimized: ${overOptimized.join(', ')}. May be sacrificing other dimensions.`;
      } else if (underOptimized.length > 0) {
        recommendation = `Under-optimized: ${underOptimized.join(', ')}. Needs attention.`;
      }
    }
    
    return {
      detected,
      overOptimized,
      underOptimized,
      imbalanceScore,
      recommendation,
    };
  }
  
  // ============================================
  // TREND ANALYSIS
  // ============================================
  
  /**
   * Analyze trends in objectives
   */
  analyzeTrends(): {
    improving: string[];
    stable: string[];
    declining: string[];
    summary: string;
  } {
    const improving: string[] = [];
    const stable: string[] = [];
    const declining: string[] = [];
    
    for (const [name, tracker] of this.dimensions) {
      if (tracker.trend === 'improving') {
        improving.push(name);
      } else if (tracker.trend === 'declining') {
        declining.push(name);
      } else {
        stable.push(name);
      }
    }
    
    let summary: string;
    if (declining.length > improving.length) {
      summary = 'Overall trend: Declining. Multiple dimensions need attention.';
    } else if (improving.length > declining.length) {
      summary = 'Overall trend: Improving. Continue current approach.';
    } else {
      summary = 'Overall trend: Stable. Monitor for changes.';
    }
    
    return { improving, stable, declining, summary };
  }
  
  // ============================================
  // CONSTRAINT MANAGEMENT
  // ============================================
  
  /**
   * Update a constraint
   */
  updateConstraint(constraint: ObjectiveConstraint): void {
    const index = this.config.constraints.findIndex(
      c => c.dimension === constraint.dimension
    );
    
    if (index >= 0) {
      this.config.constraints[index] = constraint;
    } else {
      this.config.constraints.push(constraint);
    }
  }
  
  /**
   * Get current constraints
   */
  getConstraints(): ObjectiveConstraint[] {
    return [...this.config.constraints];
  }
  
  /**
   * Temporarily relax constraints
   */
  relaxConstraints(factor: number): void {
    for (const constraint of this.config.constraints) {
      const relaxedMin = constraint.minValue * (1 - factor);
      constraint.minValue = Math.max(constraint.hardMinimum, relaxedMin);
    }
  }
  
  /**
   * Restore default constraints
   */
  restoreConstraints(): void {
    this.config.constraints = [...DEFAULT_OBJECTIVE_GUARD_CONFIG.constraints];
  }
  
  // ============================================
  // STATE ACCESS
  // ============================================
  
  getRecentViolations(): ObjectiveViolation[] {
    return [...this.recentViolations];
  }
  
  getDimensionStatus(): Record<string, {
    current: number;
    min: number;
    max: number;
    trend: string;
    violations: number;
  }> {
    const result: Record<string, any> = {};
    
    for (const [name, tracker] of this.dimensions) {
      result[name] = {
        current: tracker.current,
        min: tracker.min,
        max: tracker.max,
        trend: tracker.trend,
        violations: this.violationCounts.get(name) || 0,
      };
    }
    
    return result;
  }
  
  getStatistics(): {
    totalChecks: number;
    totalViolations: number;
    criticalViolations: number;
    warnings: number;
    violationsByDimension: Record<string, number>;
  } {
    let totalViolations = 0;
    let criticalViolations = 0;
    
    for (const violation of this.recentViolations) {
      totalViolations++;
      if (violation.severity === 'critical') {
        criticalViolations++;
      }
    }
    
    return {
      totalChecks: this.dimensions.get('quality')?.count || 0,
      totalViolations,
      criticalViolations,
      warnings: this.recentViolations.filter(v => v.severity === 'warning').length,
      violationsByDimension: Object.fromEntries(this.violationCounts),
    };
  }
  
  // ============================================
  // PRIVATE HELPERS
  // ============================================
  
  private initializeDimensions(): void {
    const dims = ['quality', 'success', 'costEfficiency', 'speed'];
    
    for (const dim of dims) {
      this.dimensions.set(dim, {
        current: 0.75,
        min: 1,
        max: 0,
        avg: 0.75,
        count: 0,
        trend: 'stable',
      });
    }
  }
  
  private updateDimensions(metrics: Record<string, number>): void {
    for (const [name, value] of Object.entries(metrics)) {
      const tracker = this.dimensions.get(name);
      if (!tracker) continue;
      
      tracker.current = value;
      tracker.min = Math.min(tracker.min, value);
      tracker.max = Math.max(tracker.max, value);
      tracker.count++;
      tracker.avg = (tracker.avg * (tracker.count - 1) + value) / tracker.count;
      
      // Determine trend (simple: compare to avg)
      if (value > tracker.avg + 0.05) {
        tracker.trend = 'improving';
      } else if (value < tracker.avg - 0.05) {
        tracker.trend = 'declining';
      } else {
        tracker.trend = 'stable';
      }
    }
  }
  
  private recordViolation(violation: ObjectiveViolation): void {
    const count = this.violationCounts.get(violation.dimension) || 0;
    this.violationCounts.set(violation.dimension, count + 1);
  }
  
  private calculateOverallScore(metrics: Record<string, number>): number {
    const w = this.config.weights;
    return (
      metrics.quality * w.quality +
      metrics.success * w.success +
      metrics.costEfficiency * w.costEfficiency +
      metrics.speed * w.speed
    );
  }
  
  /**
   * Reset tracking
   */
  reset(): void {
    this.initializeDimensions();
    this.recentViolations = [];
    this.violationCounts.clear();
  }
}

// ============================================
// SINGLETON
// ============================================

let instance: ObjectiveGuard | null = null;

export function getObjectiveGuard(): ObjectiveGuard {
  if (!instance) {
    instance = new ObjectiveGuard();
  }
  return instance;
}

export function createObjectiveGuard(config?: Partial<ObjectiveGuardConfig>): ObjectiveGuard {
  return new ObjectiveGuard(config);
}

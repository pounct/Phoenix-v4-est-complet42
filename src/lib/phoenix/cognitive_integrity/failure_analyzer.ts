/**
 * Phoenix v4 - Phase 11 Failure Analyzer
 * 
 * FAILURE INTELLIGENCE SYSTEM
 * 
 * Key Principle (Google SRE Philosophy):
 *   "Study failures first, not successes."
 *   
 * This component:
 *   1. Classifies and tracks failures
 *   2. Identifies failure patterns
 *   3. Calculates recovery strategies
 *   4. Predicts potential failures
 */

import type {
  FailureCategory,
  FailureSeverity,
  FailureInstance,
  FailurePattern,
  FailureIntelligenceMetrics,
} from './cognitive_integrity_types';
import type { StrategyName } from '../strategy';
import type { ModelType } from '../gateway';

// ============================================
// FAILURE CLASSIFIER
// ============================================

/**
 * Classify failure based on context and error
 */
export function classifyFailure(
  error: string,
  context: Record<string, unknown>
): { category: FailureCategory; severity: FailureSeverity } {
  const errorLower = error.toLowerCase();
  
  // Category classification
  let category: FailureCategory = 'execution_failure';
  
  if (errorLower.includes('timeout') || errorLower.includes('timed out')) {
    category = 'timeout';
  } else if (errorLower.includes('memory') || errorLower.includes('oom')) {
    category = 'memory_failure';
  } else if (errorLower.includes('context') || errorLower.includes('token limit')) {
    category = 'context_overflow';
  } else if (
    errorLower.includes('hallucinated') ||
    errorLower.includes('incorrect') ||
    errorLower.includes('wrong answer')
  ) {
    category = 'hallucination';
  } else if (
    errorLower.includes('planning') ||
    errorLower.includes('decomposition') ||
    errorLower.includes('subtask')
  ) {
    category = 'planning_failure';
  } else if (
    errorLower.includes('reasoning') ||
    errorLower.includes('logic') ||
    errorLower.includes('conclusion')
  ) {
    category = 'reasoning_breakdown';
  } else if (
    errorLower.includes('strategy') ||
    errorLower.includes('approach')
  ) {
    category = 'strategy_mismatch';
  } else if (
    errorLower.includes('budget') ||
    errorLower.includes('resource') ||
    errorLower.includes('limit exceeded')
  ) {
    category = 'resource_exhaustion';
  } else if (
    errorLower.includes('dependency') ||
    errorLower.includes('external') ||
    errorLower.includes('service unavailable')
  ) {
    category = 'dependency_failure';
  } else if (
    errorLower.includes('goal') ||
    errorLower.includes('objective') ||
    errorLower.includes('lost track')
  ) {
    category = 'goal_drift';
  } else if (
    errorLower.includes('learning') ||
    errorLower.includes('adaptation') ||
    errorLower.includes('adjustment')
  ) {
    category = 'learning_maladaptation';
  } else if (
    errorLower.includes('autonomy') ||
    errorLower.includes('self-initiated') ||
    errorLower.includes('unauthorized')
  ) {
    category = 'autonomy_overreach';
  } else if (
    errorLower.includes('retry') ||
    errorLower.includes('recovery') ||
    errorLower.includes('fix')
  ) {
    category = 'self_correction_failed';
  } else if (
    errorLower.includes('model') ||
    errorLower.includes('capability') ||
    errorLower.includes('not supported')
  ) {
    category = 'model_limitation';
  }
  
  // Severity classification
  let severity: FailureSeverity = 'minor';
  
  const criticalIndicators = [
    'critical', 'catastrophic', 'complete failure', 'total loss',
    'data corruption', 'security', 'unrecoverable'
  ];
  
  const severeIndicators = [
    'severe', 'major', 'significant', 'substantial',
    'multiple', 'cascade', 'chain reaction'
  ];
  
  const moderateIndicators = [
    'moderate', 'partial', 'some impact', 'degraded',
    'temporary', 'recoverable'
  ];
  
  if (criticalIndicators.some(i => errorLower.includes(i))) {
    severity = 'critical';
  } else if (severeIndicators.some(i => errorLower.includes(i))) {
    severity = 'severe';
  } else if (moderateIndicators.some(i => errorLower.includes(i))) {
    severity = 'moderate';
  }
  
  // Adjust severity based on context
  if (context.costIncurred && (context.costIncurred as number) > 1.0) {
    severity = upgradeSeverity(severity);
  }
  
  if (context.downstreamImpact && (context.downstreamImpact as string[]).length > 3) {
    severity = upgradeSeverity(severity);
  }
  
  return { category, severity };
}

function upgradeSeverity(severity: FailureSeverity): FailureSeverity {
  switch (severity) {
    case 'minor': return 'moderate';
    case 'moderate': return 'severe';
    case 'severe': return 'critical';
    default: return severity;
  }
}

// ============================================
// FAILURE ANALYZER
// ============================================

export class FailureAnalyzer {
  private failures: FailureInstance[] = [];
  private patterns: Map<string, FailurePattern> = new Map();
  private maxMemory: number;
  private patternMinOccurrences: number;
  
  constructor(config?: { maxMemory?: number; patternMinOccurrences?: number }) {
    this.maxMemory = config?.maxMemory ?? 1000;
    this.patternMinOccurrences = config?.patternMinOccurrences ?? 3;
  }
  
  // ============================================
  // MAIN API
  // ============================================
  
  /**
   * Record a failure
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
    // Classify
    const { category, severity } = classifyFailure(
      params.error,
      params.context ?? {}
    );
    
    // Create instance
    const instance: FailureInstance = {
      id: `fail-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
      timestamp: new Date(),
      category,
      severity,
      goal: params.goal,
      strategy: params.strategy,
      model: params.model,
      executionId: params.executionId,
      error: params.error,
      context: params.context ?? {},
      costIncurred: params.costIncurred ?? 0,
      timeLostMs: params.timeLostMs ?? 0,
      downstreamImpact: params.downstreamImpact ?? [],
      recovered: false,
      contributingFactors: [],
    };
    
    // Store
    this.failures.push(instance);
    
    // Trim if needed
    if (this.failures.length > this.maxMemory) {
      this.failures.shift();
    }
    
    // Update patterns
    this.updatePatterns(instance);
    
    return instance;
  }
  
  /**
   * Record recovery
   */
  recordRecovery(
    failureId: string,
    params: {
      method: string;
      recoveryTimeMs: number;
      recoveryCost?: number;
    }
  ): boolean {
    const failure = this.failures.find(f => f.id === failureId);
    
    if (!failure) return false;
    
    failure.recovered = true;
    failure.recoveryMethod = params.method;
    failure.recoveryTimeMs = params.recoveryTimeMs;
    failure.recoveryCost = params.recoveryCost;
    
    // Update pattern recovery stats
    const pattern = this.findPatternForFailure(failure);
    if (pattern) {
      pattern.successfulResolutions++;
      if (!pattern.bestStrategy || params.recoveryTimeMs < pattern.avgRecoveryTimeMs) {
        pattern.bestStrategy = failure.strategy;
      }
      pattern.avgRecoveryTimeMs = 
        (pattern.avgRecoveryTimeMs * (pattern.successfulResolutions - 1) + params.recoveryTimeMs) /
        pattern.successfulResolutions;
    }
    
    return true;
  }
  
  /**
   * Analyze root cause
   */
  analyzeRootCause(failureId: string): string | null {
    const failure = this.failures.find(f => f.id === failureId);
    if (!failure) return null;
    
    // Build root cause analysis
    const factors: string[] = [];
    
    // Check for similar failures
    const similar = this.findSimilarFailures(failure);
    if (similar.length >= 2) {
      factors.push(`Pattern detected: ${similar.length} similar failures`);
    }
    
    // Check strategy effectiveness
    const strategyFailures = this.failures.filter(f => f.strategy === failure.strategy);
    if (strategyFailures.length > 10) {
      const failureRate = strategyFailures.filter(f => !f.recovered).length / strategyFailures.length;
      if (failureRate > 0.3) {
        factors.push(`Strategy ${failure.strategy} has high failure rate (${(failureRate * 100).toFixed(1)}%)`);
      }
    }
    
    // Check model effectiveness
    const modelFailures = this.failures.filter(f => f.model === failure.model);
    if (modelFailures.length > 10) {
      const failureRate = modelFailures.filter(f => !f.recovered).length / modelFailures.length;
      if (failureRate > 0.3) {
        factors.push(`Model ${failure.model} has high failure rate (${(failureRate * 100).toFixed(1)}%)`);
      }
    }
    
    // Check for cascading failures
    if (failure.downstreamImpact.length > 0) {
      factors.push(`Cascading failure with ${failure.downstreamImpact.length} downstream impacts`);
    }
    
    // Determine root cause
    let rootCause = failure.category;
    
    if (factors.length > 0) {
      rootCause += ` - Contributing factors: ${factors.join('; ')}`;
    }
    
    failure.rootCause = rootCause;
    failure.contributingFactors = factors;
    
    return rootCause;
  }
  
  /**
   * Get recovery suggestion
   */
  getRecoverySuggestion(failure: FailureInstance): {
    method: string;
    confidence: number;
    estimatedTimeMs: number;
  } {
    // Check pattern for best strategy
    const pattern = this.findPatternForFailure(failure);
    
    if (pattern && pattern.bestStrategy) {
      return {
        method: `Use ${pattern.bestStrategy} strategy`,
        confidence: pattern.successfulResolutions / (pattern.successfulResolutions + pattern.failedResolutions),
        estimatedTimeMs: pattern.avgRecoveryTimeMs,
      };
    }
    
    // Default recovery by category
    switch (failure.category) {
      case 'timeout':
        return {
          method: 'Reduce task complexity or increase timeout',
          confidence: 0.7,
          estimatedTimeMs: 5000,
        };
      case 'context_overflow':
        return {
          method: 'Summarize context or use long-context model',
          confidence: 0.8,
          estimatedTimeMs: 3000,
        };
      case 'hallucination':
        return {
          method: 'Verify output with fact-checking strategy',
          confidence: 0.6,
          estimatedTimeMs: 10000,
        };
      case 'planning_failure':
        return {
          method: 'Re-decompose with simpler subtasks',
          confidence: 0.7,
          estimatedTimeMs: 8000,
        };
      case 'strategy_mismatch':
        return {
          method: 'Re-analyze goal and select different strategy',
          confidence: 0.75,
          estimatedTimeMs: 4000,
        };
      default:
        return {
          method: 'Retry with fallback strategy',
          confidence: 0.5,
          estimatedTimeMs: 10000,
        };
    }
  }
  
  /**
   * Predict potential failures
   */
  predictFailures(context: {
    goal: string;
    strategy: StrategyName;
    model: ModelType;
  }): Array<{
    category: FailureCategory;
    probability: number;
    prevention: string;
  }> {
    const predictions: Array<{
      category: FailureCategory;
      probability: number;
      prevention: string;
    }> = [];
    
    // Check pattern triggers
    for (const pattern of this.patterns.values()) {
      const matchingTriggers = pattern.triggers.filter(trigger =>
        context.goal.toLowerCase().includes(trigger.toLowerCase()) ||
        context.strategy.includes(trigger)
      );
      
      if (matchingTriggers.length > 0) {
        predictions.push({
          category: pattern.category,
          probability: Math.min(0.9, matchingTriggers.length * 0.2 + pattern.occurrenceCount * 0.05),
          prevention: pattern.preventionStrategies[0] ?? 'Monitor closely',
        });
      }
    }
    
    // Check strategy failure history
    const strategyFailures = this.failures.filter(f => f.strategy === context.strategy);
    if (strategyFailures.length > 5) {
      const recentFailures = strategyFailures.filter(
        f => f.timestamp > new Date(Date.now() - 24 * 60 * 60 * 1000)
      );
      
      if (recentFailures.length > 2) {
        predictions.push({
          category: 'strategy_mismatch',
          probability: recentFailures.length * 0.1,
          prevention: 'Consider alternative strategy',
        });
      }
    }
    
    // Sort by probability
    predictions.sort((a, b) => b.probability - a.probability);
    
    return predictions.slice(0, 5);
  }
  
  // ============================================
  // PATTERN DETECTION
  // ============================================
  
  private updatePatterns(failure: FailureInstance): void {
    // Create pattern signature
    const signature = `${failure.category}-${failure.strategy}`;
    
    let pattern = this.patterns.get(signature);
    
    if (!pattern) {
      // Create new pattern
      pattern = {
        id: `pattern-${signature}`,
        name: `${failure.category} with ${failure.strategy}`,
        description: `Pattern of ${failure.category} failures when using ${failure.strategy}`,
        category: failure.category,
        triggers: this.extractTriggers(failure),
        symptoms: [failure.error.slice(0, 100)],
        occurrenceCount: 1,
        lastOccurrence: failure.timestamp,
        firstOccurrence: failure.timestamp,
        avgRecoveryTimeMs: failure.recoveryTimeMs ?? 0,
        avgCostImpact: failure.costIncurred,
        avgQualityImpact: failure.recovered ? 0.2 : 0.5,
        successfulResolutions: failure.recovered ? 1 : 0,
        failedResolutions: failure.recovered ? 0 : 1,
        bestStrategy: failure.recovered ? failure.strategy : null,
        trend: 'stable',
        preventionStrategies: [],
      };
      
      this.patterns.set(signature, pattern);
    } else {
      // Update existing pattern
      pattern.occurrenceCount++;
      pattern.lastOccurrence = failure.timestamp;
      
      // Update averages
      pattern.avgCostImpact =
        (pattern.avgCostImpact * (pattern.occurrenceCount - 1) + failure.costIncurred) /
        pattern.occurrenceCount;
      
      if (failure.recoveryTimeMs) {
        pattern.avgRecoveryTimeMs =
          (pattern.avgRecoveryTimeMs * (pattern.successfulResolutions) + failure.recoveryTimeMs) /
          (pattern.successfulResolutions + 1);
      }
      
      if (failure.recovered) {
        pattern.successfulResolutions++;
      } else {
        pattern.failedResolutions++;
      }
      
      // Add new symptoms
      const symptom = failure.error.slice(0, 100);
      if (!pattern.symptoms.includes(symptom)) {
        pattern.symptoms.push(symptom);
        if (pattern.symptoms.length > 10) {
          pattern.symptoms.shift();
        }
      }
      
      // Update trend
      const recentCount = this.failures.filter(
        f => f.category === failure.category &&
             f.strategy === failure.strategy &&
             f.timestamp > new Date(Date.now() - 24 * 60 * 60 * 1000)
      ).length;
      
      pattern.trend = recentCount > pattern.occurrenceCount / 7 ? 'increasing' :
                      recentCount < pattern.occurrenceCount / 14 ? 'decreasing' : 'stable';
    }
  }
  
  private extractTriggers(failure: FailureInstance): string[] {
    const triggers: string[] = [];
    
    // Extract from goal
    const goalWords = failure.goal.toLowerCase().split(/\s+/);
    for (const word of goalWords) {
      if (word.length > 4 && !['about', 'with', 'from', 'that', 'this', 'have'].includes(word)) {
        triggers.push(word);
      }
    }
    
    // Add strategy as trigger
    triggers.push(failure.strategy);
    
    return triggers.slice(0, 5);
  }
  
  private findPatternForFailure(failure: FailureInstance): FailurePattern | null {
    const signature = `${failure.category}-${failure.strategy}`;
    return this.patterns.get(signature) ?? null;
  }
  
  private findSimilarFailures(failure: FailureInstance): FailureInstance[] {
    return this.failures.filter(f =>
      f.id !== failure.id &&
      f.category === failure.category &&
      f.strategy === failure.strategy
    );
  }
  
  // ============================================
  // METRICS
  // ============================================
  
  getMetrics(): FailureIntelligenceMetrics {
    const now = Date.now();
    const dayAgo = new Date(now - 24 * 60 * 60 * 1000);
    
    // By category
    const failuresByCategory: Record<FailureCategory, number> = {
      reasoning_breakdown: 0,
      planning_failure: 0,
      execution_failure: 0,
      memory_failure: 0,
      strategy_mismatch: 0,
      model_limitation: 0,
      context_overflow: 0,
      hallucination: 0,
      timeout: 0,
      resource_exhaustion: 0,
      dependency_failure: 0,
      self_correction_failed: 0,
      goal_drift: 0,
      learning_maladaptation: 0,
      autonomy_overreach: 0,
    };
    
    const failuresBySeverity: Record<FailureSeverity, number> = {
      minor: 0,
      moderate: 0,
      severe: 0,
      critical: 0,
    };
    
    let totalCostImpact = 0;
    let totalTimeLostMs = 0;
    let recoveredCount = 0;
    let totalRecoveryTimeMs = 0;
    let totalRecoveryCost = 0;
    
    for (const failure of this.failures) {
      failuresByCategory[failure.category]++;
      failuresBySeverity[failure.severity]++;
      totalCostImpact += failure.costIncurred;
      totalTimeLostMs += failure.timeLostMs;
      
      if (failure.recovered) {
        recoveredCount++;
        totalRecoveryTimeMs += failure.recoveryTimeMs ?? 0;
        totalRecoveryCost += failure.recoveryCost ?? 0;
      }
    }
    
    const recentFailures = this.failures.filter(f => f.timestamp > dayAgo);
    const recentFailureRate = recentFailures.length / Math.max(1, recentFailures.length);
    
    // Determine trend
    const twoDaysAgo = new Date(now - 48 * 60 * 60 * 1000);
    const olderFailures = this.failures.filter(f => f.timestamp > twoDaysAgo && f.timestamp <= dayAgo);
    
    const failureTrend = recentFailures.length > olderFailures.length * 1.2 ? 'increasing' :
                         recentFailures.length < olderFailures.length * 0.8 ? 'decreasing' : 'stable';
    
    return {
      totalFailures: this.failures.length,
      failuresByCategory,
      failuresBySeverity,
      failureRate: this.failures.length / Math.max(1, this.failures.length),
      recentFailureRate,
      failureTrend,
      totalCostImpact,
      totalTimeLostMs,
      avgRecoveryTimeMs: recoveredCount > 0 ? totalRecoveryTimeMs / recoveredCount : 0,
      recoveryRate: this.failures.length > 0 ? recoveredCount / this.failures.length : 0,
      avgRecoveryCost: recoveredCount > 0 ? totalRecoveryCost / recoveredCount : 0,
      identifiedPatterns: this.patterns.size,
      patternPredictions: 0,  // Updated by controller
      lessonsLearned: 0,      // Updated by reflection
      preventionsApplied: 0,  // Updated by controller
    };
  }
  
  getFailures(limit?: number): FailureInstance[] {
    const sorted = [...this.failures].sort((a, b) => b.timestamp.getTime() - a.timestamp.getTime());
    return limit ? sorted.slice(0, limit) : sorted;
  }
  
  getPatterns(): FailurePattern[] {
    return Array.from(this.patterns.values())
      .sort((a, b) => b.occurrenceCount - a.occurrenceCount);
  }
  
  getFailure(id: string): FailureInstance | null {
    return this.failures.find(f => f.id === id) ?? null;
  }
  
  clear(): void {
    this.failures = [];
    this.patterns.clear();
  }
}

// ============================================
// SINGLETON
// ============================================

let instance: FailureAnalyzer | null = null;

export function getFailureAnalyzer(): FailureAnalyzer {
  if (!instance) {
    instance = new FailureAnalyzer();
  }
  return instance;
}

export function createFailureAnalyzer(config?: {
  maxMemory?: number;
  patternMinOccurrences?: number;
}): FailureAnalyzer {
  return new FailureAnalyzer(config);
}

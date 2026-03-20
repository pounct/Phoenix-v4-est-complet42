/**
 * Phoenix v4 - Phase 11 Decision Reviewer
 * 
 * REFLECTION LAYER - Decision Quality Analysis
 * 
 * Key Principle:
 *   "Learning adjusts. Reflection understands."
 *   
 * This component:
 *   1. Reviews decisions post-execution
 *   2. Identifies reasoning gaps
 *   3. Detects cognitive biases
 *   4. Extracts lessons from mistakes
 */

import type {
  DecisionReview,
  MistakePattern,
  ReflectionSession,
  ReflectionInsight,
  ReflectionRecommendation,
  FailureInstance,
} from './cognitive_integrity_types';
import type { StrategyName } from '../strategy';
import type { ModelType } from '../gateway';

// ============================================
// COGNITIVE BIAS DETECTION
// ============================================

/**
 * Detectable cognitive biases in agent decisions
 */
export const COGNITIVE_BIASES = {
  anchoring: {
    name: 'Anchoring Bias',
    description: 'Over-relying on initial information',
    indicators: ['stuck on first', 'initial approach', 'original plan'],
  },
  confirmation: {
    name: 'Confirmation Bias',
    description: 'Seeking information that confirms existing beliefs',
    indicators: ['as expected', 'confirms', 'validates assumption'],
  },
  availability: {
    name: 'Availability Heuristic',
    description: 'Over-weighting recent or memorable events',
    indicators: ['just like last time', 'similar to recent', 'remember when'],
  },
  sunk_cost: {
    name: 'Sunk Cost Fallacy',
    description: 'Continuing due to invested effort',
    indicators: ['already invested', 'too far to stop', 'must continue'],
  },
  overconfidence: {
    name: 'Overconfidence',
    description: 'Overestimating capabilities or accuracy',
    indicators: ['definitely', 'certainly', 'will work', '100%'],
  },
  planning_fallacy: {
    name: 'Planning Fallacy',
    description: 'Underestimating time and resources needed',
    indicators: ['quick', 'simple', 'straightforward', 'easy'],
  },
  recency: {
    name: 'Recency Bias',
    description: 'Over-weighting most recent outcomes',
    indicators: ['just succeeded', 'recently worked', 'last time worked'],
  },
  status_quo: {
    name: 'Status Quo Bias',
    description: 'Preferring current state over change',
    indicators: ['keep current', 'no need to change', 'works fine'],
  },
} as const;

// ============================================
// DECISION REVIEWER
// ============================================

export class DecisionReviewer {
  private reviews: DecisionReview[] = [];
  private mistakePatterns: Map<string, MistakePattern> = new Map();
  private sessions: ReflectionSession[] = [];
  
  private maxReviews: number;
  private maxSessions: number;
  
  constructor(config?: { maxReviews?: number; maxSessions?: number }) {
    this.maxReviews = config?.maxReviews ?? 1000;
    this.maxSessions = config?.maxSessions ?? 100;
  }
  
  // ============================================
  // MAIN API
  // ============================================
  
  /**
   * Review a decision
   */
  reviewDecision(params: {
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
    const review: DecisionReview = {
      id: `review-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
      timestamp: new Date(),
      decision: params.decision,
      context: params.context,
      options: params.options,
      chosenOption: params.chosenOption,
      reasoning: params.reasoning,
      outcome: params.outcome,
      outcomeQuality: params.outcomeQuality,
      wasOptimal: false,
      betterOptions: [],
      reasoningGaps: [],
      biasesDetected: [],
    };
    
    // Analyze if decision was optimal
    review.wasOptimal = this.analyzeOptimality(review);
    
    // Find better options
    review.betterOptions = this.findBetterOptions(review);
    
    // Identify reasoning gaps
    review.reasoningGaps = this.identifyReasoningGaps(review);
    
    // Detect biases
    review.biasesDetected = this.detectBiases(review);
    
    // Extract lesson
    if (!review.wasOptimal || params.outcome === 'failure') {
      review.lessonLearned = this.extractLesson(review);
      review.patternIdentified = this.identifyPattern(review);
    }
    
    // Store
    this.reviews.push(review);
    
    // Trim if needed
    if (this.reviews.length > this.maxReviews) {
      this.reviews.shift();
    }
    
    // Update mistake patterns
    if (!review.wasOptimal || params.outcomeQuality < 0.5) {
      this.updateMistakePatterns(review);
    }
    
    return review;
  }
  
  /**
   * Analyze failure and extract insights
   */
  analyzeFailure(failure: FailureInstance): ReflectionInsight[] {
    const insights: ReflectionInsight[] = [];
    
    // Find related reviews
    const relatedReviews = this.reviews.filter(r =>
      r.context.executionId === failure.executionId ||
      (r.outcome === 'failure' && r.decision.includes(failure.goal.slice(0, 30)))
    );
    
    for (const review of relatedReviews) {
      // Check for reasoning gaps
      if (review.reasoningGaps.length > 0) {
        insights.push({
          id: `insight-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
          type: 'gap',
          title: 'Reasoning Gap Identified',
          description: `Gap found in decision: ${review.reasoningGaps.join(', ')}`,
          evidence: [review.decision, review.reasoning],
          confidence: 0.7,
          actionable: true,
        });
      }
      
      // Check for biases
      if (review.biasesDetected.length > 0) {
        insights.push({
          id: `insight-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
          type: 'bias',
          title: 'Cognitive Bias Detected',
          description: `Biases detected: ${review.biasesDetected.join(', ')}`,
          evidence: [review.reasoning],
          confidence: 0.8,
          actionable: true,
        });
      }
    }
    
    // Pattern-based insight
    const pattern = this.findMistakePattern(failure);
    if (pattern) {
      insights.push({
        id: `insight-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
        type: 'pattern',
        title: 'Mistake Pattern Identified',
        description: `Pattern: ${pattern.name} - ${pattern.description}`,
        evidence: [`Occurred ${pattern.occurrenceCount} times`],
        confidence: Math.min(0.9, pattern.occurrenceCount * 0.1 + 0.5),
        actionable: pattern.preventionStrategies.length > 0,
      });
    }
    
    return insights;
  }
  
  /**
   * Run reflection session
   */
  runReflectionSession(params: {
    periodStart: Date;
    periodEnd: Date;
    failures: FailureInstance[];
    executions: Array<{
      goal: string;
      strategy: StrategyName;
      success: boolean;
      quality: number;
    }>;
  }): ReflectionSession {
    const session: ReflectionSession = {
      id: `session-${Date.now()}`,
      timestamp: new Date(),
      periodStart: params.periodStart,
      periodEnd: params.periodEnd,
      executionsReviewed: params.executions.length,
      failuresAnalyzed: params.failures.length,
      decisionsReviewed: 0,
      identifiedPatterns: [],
      decisionGaps: [],
      rootCauses: [],
      insights: [],
      recommendations: [],
      applied: false,
    };
    
    // Analyze failures
    for (const failure of params.failures) {
      const failureInsights = this.analyzeFailure(failure);
      session.insights.push(...failureInsights);
      
      // Extract root cause
      if (failure.rootCause) {
        session.rootCauses.push(failure.rootCause);
      }
    }
    
    // Review poor decisions
    const poorDecisions = this.reviews.filter(r =>
      r.timestamp >= params.periodStart &&
      r.timestamp <= params.periodEnd &&
      (r.outcome === 'failure' || r.outcomeQuality < 0.5)
    );
    
    session.decisionsReviewed = poorDecisions.length;
    session.decisionGaps = poorDecisions;
    
    // Identify patterns from mistakes
    session.identifiedPatterns = Array.from(this.mistakePatterns.values())
      .filter(p => p.lastOccurrence >= params.periodStart)
      .sort((a, b) => b.occurrenceCount - a.occurrenceCount);
    
    // Generate recommendations
    session.recommendations = this.generateRecommendations(session);
    
    // Store session
    this.sessions.push(session);
    
    if (this.sessions.length > this.maxSessions) {
      this.sessions.shift();
    }
    
    return session;
  }
  
  /**
   * Get improvement suggestions
   */
  getImprovementSuggestions(): Array<{
    area: string;
    issue: string;
    suggestion: string;
    priority: 'low' | 'medium' | 'high';
  }> {
    const suggestions: Array<{
      area: string;
      issue: string;
      suggestion: string;
      priority: 'low' | 'medium' | 'high';
    }> = [];
    
    // Analyze recent failures
    const recentReviews = this.reviews.filter(r =>
      r.timestamp > new Date(Date.now() - 24 * 60 * 60 * 1000) &&
      r.outcome === 'failure'
    );
    
    // Check for repeated mistakes
    for (const pattern of this.mistakePatterns.values()) {
      if (pattern.occurrenceCount >= 3) {
        suggestions.push({
          area: 'Decision Making',
          issue: `Repeated pattern: ${pattern.name}`,
          suggestion: pattern.preventionStrategies[0] ?? 'Review decision criteria',
          priority: pattern.avgImpact > 0.5 ? 'high' : 'medium',
        });
      }
    }
    
    // Check for bias trends
    const biasCounts: Record<string, number> = {};
    for (const review of recentReviews) {
      for (const bias of review.biasesDetected) {
        biasCounts[bias] = (biasCounts[bias] ?? 0) + 1;
      }
    }
    
    for (const [bias, count] of Object.entries(biasCounts)) {
      if (count >= 3) {
        suggestions.push({
          area: 'Cognitive Bias',
          issue: `${bias} detected ${count} times`,
          suggestion: `Implement counter-measure for ${bias}`,
          priority: count >= 5 ? 'high' : 'medium',
        });
      }
    }
    
    // Check for reasoning gaps
    const gapCounts: Record<string, number> = {};
    for (const review of recentReviews) {
      for (const gap of review.reasoningGaps) {
        gapCounts[gap] = (gapCounts[gap] ?? 0) + 1;
      }
    }
    
    for (const [gap, count] of Object.entries(gapCounts)) {
      if (count >= 2) {
        suggestions.push({
          area: 'Reasoning',
          issue: `Common gap: ${gap}`,
          suggestion: 'Add validation step for this reasoning gap',
          priority: 'medium',
        });
      }
    }
    
    return suggestions.sort((a, b) => {
      const priorityOrder = { high: 0, medium: 1, low: 2 };
      return priorityOrder[a.priority] - priorityOrder[b.priority];
    });
  }
  
  // ============================================
  // ANALYSIS METHODS
  // ============================================
  
  private analyzeOptimality(review: DecisionReview): boolean {
    // If outcome quality is high, decision was likely optimal
    if (review.outcomeQuality >= 0.8 && review.outcome === 'success') {
      return true;
    }
    
    // If there were better options available, not optimal
    if (review.betterOptions.length > 0) {
      return false;
    }
    
    // If reasoning had gaps, not optimal
    if (review.reasoningGaps.length > 0) {
      return false;
    }
    
    // Default to quality-based assessment
    return review.outcomeQuality >= 0.6;
  }
  
  private findBetterOptions(review: DecisionReview): string[] {
    const better: string[] = [];
    
    // Check if unchosen options would have been better
    for (const option of review.options) {
      if (option === review.chosenOption) continue;
      
      // Simple heuristic: check if other options mentioned important aspects
      // that were missing from reasoning
      const importantKeywords = ['verify', 'check', 'validate', 'confirm'];
      for (const keyword of importantKeywords) {
        if (option.toLowerCase().includes(keyword) &&
            !review.reasoning.toLowerCase().includes(keyword)) {
          better.push(option);
          break;
        }
      }
    }
    
    return better;
  }
  
  private identifyReasoningGaps(review: DecisionReview): string[] {
    const gaps: string[] = [];
    const reasoningLower = review.reasoning.toLowerCase();
    
    // Check for common gaps
    const gapPatterns = [
      { pattern: /didn'?t consider|not considered|overlooked/i, name: 'incomplete consideration' },
      { pattern: /assumed|assumption/i, name: 'unverified assumption' },
      { pattern: /should have|could have|would have/i, name: 'missed alternative' },
      { pattern: /uncertain|unclear|ambiguous/i, name: 'ambiguity not resolved' },
      { pattern: /guess|estimate|approximate/i, name: 'lack of precision' },
    ];
    
    for (const { pattern, name } of gapPatterns) {
      if (pattern.test(review.reasoning)) {
        gaps.push(name);
      }
    }
    
    // Check for missing analysis in failures
    if (review.outcome === 'failure') {
      if (!reasoningLower.includes('because') && !reasoningLower.includes('due to')) {
        gaps.push('no causal analysis');
      }
      if (!reasoningLower.includes('alternative') && !reasoningLower.includes('option')) {
        gaps.push('no alternatives considered');
      }
    }
    
    return gaps;
  }
  
  private detectBiases(review: DecisionReview): string[] {
    const biases: string[] = [];
    const reasoningLower = review.reasoning.toLowerCase();
    
    for (const [key, bias] of Object.entries(COGNITIVE_BIASES)) {
      for (const indicator of bias.indicators) {
        if (reasoningLower.includes(indicator.toLowerCase())) {
          biases.push(bias.name);
          break;
        }
      }
    }
    
    // Detect overconfidence by checking for extreme language
    const extremeWords = ['definitely', 'certainly', 'always', 'never', '100%', 'guaranteed'];
    const hasOverconfidence = extremeWords.some(w => reasoningLower.includes(w));
    if (hasOverconfidence && review.outcomeQuality < 0.7) {
      if (!biases.includes(COGNITIVE_BIASES.overconfidence.name)) {
        biases.push(COGNITIVE_BIASES.overconfidence.name);
      }
    }
    
    return biases;
  }
  
  private extractLesson(review: DecisionReview): string {
    if (review.outcome === 'success' && review.outcomeQuality >= 0.5) {
      return `For similar decisions, ${review.chosenOption} was effective`;
    }
    
    // Failure analysis
    const parts: string[] = [];
    
    if (review.betterOptions.length > 0) {
      parts.push(`Consider ${review.betterOptions[0]} instead of ${review.chosenOption}`);
    }
    
    if (review.reasoningGaps.length > 0) {
      parts.push(`Address ${review.reasoningGaps[0]} in future reasoning`);
    }
    
    if (review.biasesDetected.length > 0) {
      parts.push(`Be aware of ${review.biasesDetected[0]}`);
    }
    
    if (parts.length === 0) {
      return `Review decision approach for: ${review.decision}`;
    }
    
    return parts.join('. ');
  }
  
  private identifyPattern(review: DecisionReview): string | undefined {
    // Find matching mistake pattern
    for (const pattern of this.mistakePatterns.values()) {
      if (review.reasoningGaps.some(g => pattern.conditions.some(c => c.includes(g)))) {
        return pattern.name;
      }
    }
    
    return undefined;
  }
  
  private updateMistakePatterns(review: DecisionReview): void {
    // Create pattern key from gaps and biases
    const factors = [...review.reasoningGaps, ...review.biasesDetected];
    
    if (factors.length === 0) return;
    
    const key = factors.slice(0, 2).sort().join('-');
    
    let pattern = this.mistakePatterns.get(key);
    
    if (!pattern) {
      pattern = {
        id: `mistake-${key}`,
        name: `${factors[0]} pattern`,
        description: `Mistakes involving ${factors.join(' and ')}`,
        conditions: factors,
        behavior: review.decision,
        occurrenceCount: 1,
        lastOccurrence: review.timestamp,
        avgImpact: 1 - review.outcomeQuality,
        correctBehavior: review.betterOptions[0] ?? 'Review and reconsider',
        detectionHeuristics: factors,
        preventionStrategies: [],
        preventionSuccessRate: 0,
      };
      
      this.mistakePatterns.set(key, pattern);
    } else {
      pattern.occurrenceCount++;
      pattern.lastOccurrence = review.timestamp;
      pattern.avgImpact = (pattern.avgImpact * (pattern.occurrenceCount - 1) + (1 - review.outcomeQuality)) /
                          pattern.occurrenceCount;
    }
    
    // Add prevention strategy from lesson
    if (review.lessonLearned && !pattern.preventionStrategies.includes(review.lessonLearned)) {
      pattern.preventionStrategies.push(review.lessonLearned);
    }
  }
  
  private findMistakePattern(failure: FailureInstance): MistakePattern | undefined {
    for (const pattern of this.mistakePatterns.values()) {
      if (pattern.conditions.some(c =>
        failure.error.toLowerCase().includes(c.toLowerCase()) ||
        failure.category.includes(c.toLowerCase())
      )) {
        return pattern;
      }
    }
    return undefined;
  }
  
  private generateRecommendations(session: ReflectionSession): ReflectionRecommendation[] {
    const recommendations: ReflectionRecommendation[] = [];
    
    // From identified patterns
    for (const pattern of session.identifiedPatterns.slice(0, 3)) {
      recommendations.push({
        id: `rec-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
        priority: pattern.avgImpact > 0.5 ? 'high' : 'medium',
        category: 'behavior',
        recommendation: `Address ${pattern.name}: ${pattern.correctBehavior}`,
        rationale: `Pattern occurred ${pattern.occurrenceCount} times`,
        expectedImpact: `Reduce failures by ${Math.round(pattern.avgImpact * 30)}%`,
        implemented: false,
      });
    }
    
    // From decision gaps
    const gapInsights = session.insights.filter(i => i.type === 'gap');
    for (const insight of gapInsights.slice(0, 2)) {
      recommendations.push({
        id: `rec-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
        priority: 'medium',
        category: 'strategy',
        recommendation: insight.description,
        rationale: insight.evidence.join('; '),
        expectedImpact: 'Improve decision quality',
        implemented: false,
      });
    }
    
    // From bias detection
    const biasInsights = session.insights.filter(i => i.type === 'bias');
    for (const insight of biasInsights.slice(0, 2)) {
      recommendations.push({
        id: `rec-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
        priority: 'medium',
        category: 'learning',
        recommendation: `Implement counter-bias measure for ${insight.description}`,
        rationale: 'Detected in recent decisions',
        expectedImpact: 'Reduce biased decisions',
        implemented: false,
      });
    }
    
    return recommendations.sort((a, b) => {
      const priorityOrder = { critical: 0, high: 1, medium: 2, low: 3 };
      return priorityOrder[a.priority] - priorityOrder[b.priority];
    });
  }
  
  // ============================================
  // ACCESSORS
  // ============================================
  
  getReviews(limit?: number): DecisionReview[] {
    const sorted = [...this.reviews].sort((a, b) => b.timestamp.getTime() - a.timestamp.getTime());
    return limit ? sorted.slice(0, limit) : sorted;
  }
  
  getMistakePatterns(): MistakePattern[] {
    return Array.from(this.mistakePatterns.values())
      .sort((a, b) => b.occurrenceCount - a.occurrenceCount);
  }
  
  getSessions(): ReflectionSession[] {
    return [...this.sessions].sort((a, b) => b.timestamp.getTime() - a.timestamp.getTime());
  }
  
  getStatistics(): {
    totalReviews: number;
    successfulDecisions: number;
    failedDecisions: number;
    avgOutcomeQuality: number;
    biasesDetected: number;
    patternsIdentified: number;
    sessionsCompleted: number;
  } {
    const successful = this.reviews.filter(r => r.outcome === 'success').length;
    const failed = this.reviews.filter(r => r.outcome === 'failure').length;
    const avgQuality = this.reviews.length > 0
      ? this.reviews.reduce((sum, r) => sum + r.outcomeQuality, 0) / this.reviews.length
      : 0;
    const biases = this.reviews.reduce((sum, r) => sum + r.biasesDetected.length, 0);
    
    return {
      totalReviews: this.reviews.length,
      successfulDecisions: successful,
      failedDecisions: failed,
      avgOutcomeQuality: avgQuality,
      biasesDetected: biases,
      patternsIdentified: this.mistakePatterns.size,
      sessionsCompleted: this.sessions.length,
    };
  }
  
  clear(): void {
    this.reviews = [];
    this.mistakePatterns.clear();
    this.sessions = [];
  }
}

// ============================================
// SINGLETON
// ============================================

let instance: DecisionReviewer | null = null;

export function getDecisionReviewer(): DecisionReviewer {
  if (!instance) {
    instance = new DecisionReviewer();
  }
  return instance;
}

export function createDecisionReviewer(config?: {
  maxReviews?: number;
  maxSessions?: number;
}): DecisionReviewer {
  return new DecisionReviewer(config);
}

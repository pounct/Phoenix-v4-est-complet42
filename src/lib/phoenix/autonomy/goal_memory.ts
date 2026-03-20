/**
 * Phoenix v4 - Goal Memory
 * 
 * GOAL STORAGE AND HISTORY
 * 
 * Critical Rules:
 *   - Autonomy NEVER touches memory directly
 *   - Only through Phoenix
 *   - Track outcomes for learning
 *   - Prevent repeated mistakes
 */

import type {
  PhoenixGoal,
  GoalHistoryEntry,
  GoalType,
  GoalStatus,
  AutonomySignal,
} from './autonomy_types';

// ============================================
// CONFIG
// ============================================

export interface GoalMemoryConfig {
  maxActiveGoals: number;
  maxHistoryEntries: number;
  maxSignals: number;
  historyRetentionMs: number;
}

const DEFAULT_GOAL_MEMORY_CONFIG: GoalMemoryConfig = {
  maxActiveGoals: 50,
  maxHistoryEntries: 1000,
  maxSignals: 500,
  historyRetentionMs: 30 * 24 * 60 * 60 * 1000, // 30 days
};

// ============================================
// GOAL MEMORY
// ============================================

export class GoalMemory {
  private config: GoalMemoryConfig;
  
  // Storage
  private goals: Map<string, PhoenixGoal>;
  private history: GoalHistoryEntry[];
  private signals: Map<string, AutonomySignal>;
  
  // Indices for fast lookup
  private goalsByStatus: Map<GoalStatus, Set<string>>;
  private goalsByType: Map<GoalType, Set<string>>;
  
  // Statistics
  private stats: {
    totalGoals: number;
    totalHistory: number;
    totalSignals: number;
  };
  
  constructor(config?: Partial<GoalMemoryConfig>) {
    this.config = { ...DEFAULT_GOAL_MEMORY_CONFIG, ...config };
    
    this.goals = new Map();
    this.history = [];
    this.signals = new Map();
    
    this.goalsByStatus = new Map();
    this.goalsByType = new Map();
    
    this.stats = {
      totalGoals: 0,
      totalHistory: 0,
      totalSignals: 0,
    };
    
    // Initialize status index
    const statuses: GoalStatus[] = ['pending', 'approved', 'rejected', 'executing', 'completed', 'failed'];
    for (const status of statuses) {
      this.goalsByStatus.set(status, new Set());
    }
  }
  
  // ============================================
  // GOAL OPERATIONS
  // ============================================
  
  /**
   * Store a goal
   */
  storeGoal(goal: PhoenixGoal): void {
    this.goals.set(goal.id, goal);
    this.stats.totalGoals++;
    
    // Update indices
    this.goalsByStatus.get(goal.status)?.add(goal.id);
    this.goalsByType.get(goal.type)?.add(goal.id);
    
    // Trim if needed
    if (this.goals.size > this.config.maxActiveGoals * 2) {
      this.trimGoals();
    }
  }
  
  /**
   * Get a goal by ID
   */
  getGoal(id: string): PhoenixGoal | undefined {
    return this.goals.get(id);
  }
  
  /**
   * Update goal status
   */
  updateGoalStatus(id: string, status: GoalStatus, outcome?: PhoenixGoal['outcome']): boolean {
    const goal = this.goals.get(id);
    if (!goal) return false;
    
    // Remove from old status index
    this.goalsByStatus.get(goal.status)?.delete(id);
    
    // Update goal
    goal.status = status;
    if (outcome) {
      goal.outcome = outcome;
    }
    
    // Add to new status index
    this.goalsByStatus.get(status)?.add(id);
    
    // If completed or failed, add to history
    if (status === 'completed' || status === 'failed') {
      this.addToHistory(goal);
    }
    
    return true;
  }
  
  /**
   * Get all active goals
   */
  getActiveGoals(): PhoenixGoal[] {
    const activeIds = new Set([
      ...this.goalsByStatus.get('pending') || [],
      ...this.goalsByStatus.get('approved') || [],
      ...this.goalsByStatus.get('executing') || [],
    ]);
    
    return Array.from(activeIds)
      .map(id => this.goals.get(id))
      .filter((g): g is PhoenixGoal => g !== undefined);
  }
  
  /**
   * Get goals by status
   */
  getGoalsByStatus(status: GoalStatus): PhoenixGoal[] {
    const ids = this.goalsByStatus.get(status) || new Set();
    return Array.from(ids)
      .map(id => this.goals.get(id))
      .filter((g): g is PhoenixGoal => g !== undefined);
  }
  
  /**
   * Get goals by type
   */
  getGoalsByType(type: GoalType): PhoenixGoal[] {
    const ids = this.goalsByType.get(type) || new Set();
    return Array.from(ids)
      .map(id => this.goals.get(id))
      .filter((g): g is PhoenixGoal => g !== undefined);
  }
  
  /**
   * Get pending goals (sorted by priority and score)
   */
  getPendingGoals(): PhoenixGoal[] {
    const pending = this.getGoalsByStatus('pending');
    
    return pending.sort((a, b) => {
      // Priority order: critical > high > medium > low
      const priorityOrder: Record<string, number> = {
        critical: 0,
        high: 1,
        medium: 2,
        low: 3,
      };
      
      const priorityDiff = (priorityOrder[a.priority] || 2) - (priorityOrder[b.priority] || 2);
      if (priorityDiff !== 0) return priorityDiff;
      
      // Then by expected value
      return b.expectedValue - a.expectedValue;
    });
  }
  
  /**
   * Find duplicate goals
   */
  findDuplicate(goal: PhoenixGoal): PhoenixGoal | undefined {
    for (const existing of this.goals.values()) {
      if (
        existing.type === goal.type &&
        existing.title === goal.title &&
        existing.status !== 'completed' &&
        existing.status !== 'failed'
      ) {
        return existing;
      }
    }
    return undefined;
  }
  
  /**
   * Check if similar goal exists
   */
  hasSimilarGoal(type: GoalType, description: string): boolean {
    for (const goal of this.goals.values()) {
      if (
        goal.type === type &&
        goal.status !== 'completed' &&
        goal.status !== 'failed' &&
        this.calculateSimilarity(goal.description, description) > 0.8
      ) {
        return true;
      }
    }
    return false;
  }
  
  // ============================================
  // HISTORY OPERATIONS
  // ============================================
  
  /**
   * Add goal to history
   */
  private addToHistory(goal: PhoenixGoal): void {
    const entry: GoalHistoryEntry = {
      goalId: goal.id,
      goalType: goal.type,
      predictedValue: goal.expectedValue,
      actualValue: goal.outcome?.valueGenerated || 0,
      predictionAccuracy: this.calculatePredictionAccuracy(goal),
      cost: goal.outcome?.actualCost || 0,
      duration: goal.outcome?.actualDuration || 0,
      success: goal.outcome?.success || false,
      proposedAt: goal.createdAt,
      executedAt: goal.approvedAt || goal.createdAt,
      completedAt: goal.outcome?.completedAt || new Date(),
      outcome: goal.outcome?.success ? 'success' : 'failure',
    };
    
    this.history.push(entry);
    this.stats.totalHistory++;
    
    // Trim history if needed
    if (this.history.length > this.config.maxHistoryEntries) {
      this.history = this.history.slice(-this.config.maxHistoryEntries);
    }
  }
  
  /**
   * Get history for a goal type
   */
  getHistoryForType(type: GoalType): GoalHistoryEntry[] {
    return this.history.filter(h => h.goalType === type);
  }
  
  /**
   * Get recent history
   */
  getRecentHistory(count = 20): GoalHistoryEntry[] {
    return this.history.slice(-count);
  }
  
  /**
   * Get statistics from history
   */
  getHistoryStatistics(): {
    totalAttempts: number;
    successRate: number;
    averageValue: number;
    averageCost: number;
    averagePredictionAccuracy: number;
  } {
    if (this.history.length === 0) {
      return {
        totalAttempts: 0,
        successRate: 0,
        averageValue: 0,
        averageCost: 0,
        averagePredictionAccuracy: 0,
      };
    }
    
    const successes = this.history.filter(h => h.success).length;
    const totalValue = this.history.reduce((sum, h) => sum + h.actualValue, 0);
    const totalCost = this.history.reduce((sum, h) => sum + h.cost, 0);
    const totalAccuracy = this.history.reduce((sum, h) => sum + h.predictionAccuracy, 0);
    
    return {
      totalAttempts: this.history.length,
      successRate: successes / this.history.length,
      averageValue: totalValue / this.history.length,
      averageCost: totalCost / this.history.length,
      averagePredictionAccuracy: totalAccuracy / this.history.length,
    };
  }
  
  // ============================================
  // SIGNAL OPERATIONS
  // ============================================
  
  /**
   * Store a signal
   */
  storeSignal(signal: AutonomySignal): void {
    this.signals.set(signal.id, signal);
    this.stats.totalSignals++;
    
    // Trim if needed
    if (this.signals.size > this.config.maxSignals) {
      this.trimSignals();
    }
  }
  
  /**
   * Get unprocessed signals
   */
  getUnprocessedSignals(): AutonomySignal[] {
    return Array.from(this.signals.values())
      .filter(s => !s.processed)
      .sort((a, b) => {
        // Sort by severity first, then by time
        const severityOrder = { critical: 0, warning: 1, info: 2 };
        const severityDiff = (severityOrder[a.severity] || 2) - (severityOrder[b.severity] || 2);
        if (severityDiff !== 0) return severityDiff;
        return a.timestamp.getTime() - b.timestamp.getTime();
      });
  }
  
  /**
   * Mark signal as processed
   */
  markSignalProcessed(id: string, goalGenerated: boolean, goalId?: string): void {
    const signal = this.signals.get(id);
    if (signal) {
      signal.processed = true;
      signal.goalGenerated = goalGenerated;
      signal.generatedGoalId = goalId;
    }
  }
  
  // ============================================
  // STATISTICS
  // ============================================
  
  getStatistics(): {
    goals: {
      total: number;
      byStatus: Record<GoalStatus, number>;
      byType: Record<GoalType, number>;
    };
    history: ReturnType<GoalMemory['getHistoryStatistics']>;
    signals: {
      total: number;
      unprocessed: number;
    };
  } {
    const byStatus: Record<GoalStatus, number> = {
      pending: this.goalsByStatus.get('pending')?.size || 0,
      approved: this.goalsByStatus.get('approved')?.size || 0,
      rejected: this.goalsByStatus.get('rejected')?.size || 0,
      executing: this.goalsByStatus.get('executing')?.size || 0,
      completed: this.goalsByStatus.get('completed')?.size || 0,
      failed: this.goalsByStatus.get('failed')?.size || 0,
    };
    
    const byType: Record<GoalType, number> = {
      user: 0,
      optimization: 0,
      maintenance: 0,
      investigation: 0,
      learning: 0,
      recovery: 0,
    };
    
    for (const goal of this.goals.values()) {
      byType[goal.type]++;
    }
    
    return {
      goals: {
        total: this.goals.size,
        byStatus,
        byType,
      },
      history: this.getHistoryStatistics(),
      signals: {
        total: this.signals.size,
        unprocessed: this.getUnprocessedSignals().length,
      },
    };
  }
  
  // ============================================
  // CLEANUP
  // ============================================
  
  /**
   * Clear all data
   */
  clear(): void {
    this.goals.clear();
    this.history = [];
    this.signals.clear();
    
    for (const status of this.goalsByStatus.keys()) {
      this.goalsByStatus.set(status, new Set());
    }
    this.goalsByType.clear();
    
    this.stats = {
      totalGoals: 0,
      totalHistory: 0,
      totalSignals: 0,
    };
  }
  
  /**
   * Remove old completed/failed goals
   */
  private trimGoals(): void {
    const now = Date.now();
    const retentionMs = this.config.historyRetentionMs;
    
    for (const [id, goal] of this.goals) {
      if (
        (goal.status === 'completed' || goal.status === 'failed') &&
        goal.outcome?.completedAt &&
        now - goal.outcome.completedAt.getTime() > retentionMs
      ) {
        this.goals.delete(id);
        this.goalsByStatus.get(goal.status)?.delete(id);
        this.goalsByType.get(goal.type)?.delete(id);
      }
    }
  }
  
  /**
   * Remove old signals
   */
  private trimSignals(): void {
    const now = Date.now();
    const maxAge = 24 * 60 * 60 * 1000; // 24 hours
    
    for (const [id, signal] of this.signals) {
      if (now - signal.timestamp.getTime() > maxAge) {
        this.signals.delete(id);
      }
    }
  }
  
  /**
   * Calculate similarity between two strings
   */
  private calculateSimilarity(a: string, b: string): number {
    const wordsA = new Set(a.toLowerCase().split(/\s+/));
    const wordsB = new Set(b.toLowerCase().split(/\s+/));
    
    const intersection = new Set([...wordsA].filter(x => wordsB.has(x)));
    const union = new Set([...wordsA, ...wordsB]);
    
    return intersection.size / union.size;
  }
  
  /**
   * Calculate prediction accuracy for a goal
   */
  private calculatePredictionAccuracy(goal: PhoenixGoal): number {
    if (!goal.outcome) return 0;
    
    const predicted = goal.expectedValue;
    const actual = goal.outcome.valueGenerated;
    
    if (predicted === 0) return actual === 0 ? 1 : 0;
    
    const error = Math.abs(predicted - actual) / predicted;
    return Math.max(0, 1 - error);
  }
}

// ============================================
// SINGLETON
// ============================================

let instance: GoalMemory | null = null;

export function getGoalMemory(): GoalMemory {
  if (!instance) {
    instance = new GoalMemory();
  }
  return instance;
}

export function createGoalMemory(config?: Partial<GoalMemoryConfig>): GoalMemory {
  return new GoalMemory(config);
}

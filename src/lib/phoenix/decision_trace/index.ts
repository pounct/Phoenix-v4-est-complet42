/**
 * Phoenix v4 - Phase 12: Decision Trace System
 * 
 * THE FINAL PROPERTY 2: Cognitive Determinism
 * 
 * Key Principle:
 *   "Every decision must be explainable.
 *    Same input + same context + same constraints = same reasoning path."
 * 
 * This enables:
 *   - Decision replay
 *   - Strategy debugging
 *   - Learning validation
 *   - Auditable reasoning
 */

// ============================================
// TYPES
// ============================================

export type {
  ReasoningStepType,
  ReasoningStep,
  DecisionTrace,
  StrategySelectionTrace,
  DecisionSnapshot,
  DeterminismCheckResult,
  DeterminismPolicy,
  DecisionReplayRequest,
  DecisionReplayResult,
  TraceStorageStats,
  TraceSearchCriteria,
  TraceExportFormat,
  ExportedTrace,
} from './decision_trace_types';

export {
  DEFAULT_DETERMINISM_POLICIES,
  MAX_TRACES_IN_MEMORY,
  MAX_SNAPSHOTS_PER_TRACE,
  TRACE_RETENTION_MS,
} from './decision_trace_types';

// ============================================
// TRACE MANAGER
// ============================================

export {
  DecisionTraceManager,
  getDecisionTraceManager,
  createDecisionTraceManager,
  startTrace,
  addStep,
  completeTrace,
  getTraceStatus,
} from './decision_trace';

// ============================================
// REPLAY ENGINE
// ============================================

export {
  DecisionReplayEngine,
  getDecisionReplayEngine,
  createDecisionReplayEngine,
  explainDecision,
  answerWhy,
  replayDecision,
} from './decision_replay';

// ============================================
// CONVENIENCE FUNCTIONS
// ============================================

import { getDecisionTraceManager } from './decision_trace';
import { getDecisionReplayEngine } from './decision_replay';

/**
 * Get decision trace system status
 */
export function getDecisionTraceStatus(): {
  traceManager: {
    totalTraces: number;
    totalSteps: number;
    totalSnapshots: number;
    avgDurationMs: number;
    avgStepsPerTrace: number;
  };
  capabilities: string[];
} {
  const manager = getDecisionTraceManager();
  const stats = manager.getStatistics();

  return {
    traceManager: {
      totalTraces: stats.totalTraces,
      totalSteps: stats.totalSteps,
      totalSnapshots: stats.totalSnapshots,
      avgDurationMs: stats.avgDurationMs,
      avgStepsPerTrace: stats.avgStepsPerTrace,
    },
    capabilities: [
      'trace_capture',
      'determinism_check',
      'decision_replay',
      'explanation_generation',
    ],
  };
}

/**
 * Initialize the decision trace system
 */
export function initializeDecisionTraceSystem(): {
  initialized: boolean;
  features: string[];
} {
  // The system is already initialized via singletons
  // This function is for explicit initialization if needed
  
  return {
    initialized: true,
    features: [
      'trace_capture',
      'determinism_check',
      'decision_replay',
      'explanation_generation',
      'snapshot_capture',
      'why_questions',
    ],
  };
}

/**
 * Quick determinism test
 */
export function testDeterminism(traceId1: string, traceId2: string): {
  deterministic: boolean;
  similarity: number;
  message: string;
} | null {
  const manager = getDecisionTraceManager();
  const result = manager.checkDeterminism(traceId1, traceId2);
  
  if (!result) {
    return null;
  }

  return {
    deterministic: result.isDeterministic,
    similarity: result.similarityScore,
    message: result.isDeterministic
      ? 'Traces are deterministic - same reasoning path'
      : `Traces diverged. Similarity: ${Math.round(result.similarityScore * 100)}%`,
  };
}

/**
 * Get recent traces
 */
export function getRecentTraces(limit: number = 10): ReturnType<ReturnType<typeof getDecisionTraceManager>['getAllTraces']> {
  const manager = getDecisionTraceManager();
  const traces = manager.getAllTraces();
  
  return traces
    .sort((a, b) => b.startTime.getTime() - a.startTime.getTime())
    .slice(0, limit);
}

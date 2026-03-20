/**
 * Phoenix v4 - Phase 12: Decision Trace System Types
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
// REASONING STEP
// ============================================

/**
 * Type of reasoning step
 */
export type ReasoningStepType =
  | 'perceive'     // Observation/input processing
  | 'orient'       // Context building
  | 'analyze'      // Analysis/deduction
  | 'decide'       // Decision making
  | 'plan'         // Planning
  | 'act'          // Action execution
  | 'reflect'      // Reflection
  | 'learn'        // Learning
  | 'error'        // Error handling
  | 'recover';     // Recovery

/**
 * A single step in the reasoning chain
 */
export interface ReasoningStep {
  /** Unique step ID */
  id: string;
  /** Step type */
  type: ReasoningStepType;
  /** Step description */
  description: string;
  /** Timestamp */
  timestamp: Date;
  /** Duration in milliseconds */
  durationMs?: number;
  /** Input to this step */
  input: Record<string, unknown>;
  /** Output from this step */
  output: Record<string, unknown>;
  /** Confidence in this step's result */
  confidence: number;
  /** Strategy used (if applicable) */
  strategy?: string;
  /** Capability used (if applicable) */
  capability?: string;
  /** Model used (if applicable) */
  model?: string;
  /** Tokens used (if applicable) */
  tokens?: number;
  /** Parent step ID (for nested reasoning) */
  parentId?: string;
  /** Child step IDs */
  childIds: string[];
  /** Tags for categorization */
  tags: string[];
  /** Metadata */
  metadata: Record<string, unknown>;
}

// ============================================
// DECISION TRACE
// ============================================

/**
 * A complete decision trace
 */
export interface DecisionTrace {
  /** Unique trace ID */
  id: string;
  /** Execution/agent session ID */
  executionId: string;
  /** Goal that was processed */
  goal: string;
  /** Context hash (for determinism check) */
  contextHash: string;
  /** Start timestamp */
  startTime: Date;
  /** End timestamp */
  endTime: Date;
  /** Total duration */
  totalDurationMs: number;
  /** All reasoning steps */
  steps: ReasoningStep[];
  /** Final decision/outcome */
  outcome: {
    success: boolean;
    result: unknown;
    quality: number;
    confidence: number;
  };
  /** Strategy used */
  strategy: {
    selected: string;
    scores: Record<string, number>;
    confidence: number;
    trace?: StrategySelectionTrace;
  };
  /** Capabilities used */
  capabilities: string[];
  /** Models used */
  models: string[];
  /** Resources consumed */
  resources: {
    totalTokens: number;
    totalToolCalls: number;
    totalMemoryUsed: number;
  };
  /** Determinism check result */
  determinism?: DeterminismCheckResult;
  /** Tags */
  tags: string[];
}

/**
 * Strategy selection trace
 */
export interface StrategySelectionTrace {
  /** Analyzed goal */
  goal: string;
  /** Detected patterns */
  patterns: Array<{
    pattern: string;
    confidence: number;
    keywords: string[];
  }>;
  /** Complexity score */
  complexityScore: number;
  /** Uncertainty score */
  uncertaintyScore: number;
  /** Strategy scores with factors */
  strategyScores: Record<string, {
    score: number;
    factors: string[];
  }>;
  /** Winner */
  winner: string;
  /** Winner margin */
  winnerMargin: number;
  /** Exploration applied */
  explorationApplied: boolean;
  /** Baseline adjustments */
  baselineAdjustments: Record<string, number>;
}

// ============================================
// DECISION SNAPSHOT
// ============================================

/**
 * A snapshot of decision state at a point in time
 */
export interface DecisionSnapshot {
  /** Snapshot ID */
  id: string;
  /** Trace ID this belongs to */
  traceId: string;
  /** Step ID this was taken at */
  stepId: string;
  /** Timestamp */
  timestamp: Date;
  /** Agent state at this point */
  agentState: {
    status: string;
    currentGoal: string;
    currentThought?: string;
    perceptionCount: number;
    reasoningChainLength: number;
    memoryUtilization: number;
  };
  /** Reasoning context */
  reasoningContext: {
    observations: Array<{
      type: string;
      summary: string;
      relevance: number;
    }>;
    decisions: Array<{
      action: string;
      confidence: number;
      reasoning: string;
    }>;
    pendingActions: string[];
  };
  /** Memory state */
  memoryState: {
    workingMemoryItems: number;
    shortTermCount: number;
    longTermRefs: string[];
  };
  /** Metrics at this point */
  metrics: {
    tasksCompleted: number;
    toolsCalled: number;
    tokensUsed: number;
    executionTimeMs: number;
  };
  /** Hash of state for comparison */
  stateHash: string;
}

// ============================================
// DETERMINISM CHECK
// ============================================

/**
 * Result of a determinism check
 */
export interface DeterminismCheckResult {
  /** Is this trace deterministic? */
  isDeterministic: boolean;
  /** Overall similarity score (0-1) */
  similarityScore: number;
  /** Compared traces */
  comparedTraces: string[];
  /** Step-by-step comparison */
  stepComparison: Array<{
    stepId: string;
    stepType: ReasoningStepType;
    match: boolean;
    similarity: number;
    differences: string[];
  }>;
  /** Outcome comparison */
  outcomeComparison: {
    sameOutcome: boolean;
    qualityDiff: number;
    confidenceDiff: number;
  };
  /** Path comparison */
  pathComparison: {
    samePath: boolean;
    pathLengthDiff: number;
    divergentStep?: string;
  };
  /** Recommendations */
  recommendations: string[];
}

/**
 * Determinism policy for different decision types
 */
export interface DeterminismPolicy {
  /** Policy name */
  name: string;
  /** Decision types this applies to */
  appliesTo: ('strategy' | 'capability' | 'model' | 'tool' | 'all')[];
  /** Required similarity threshold */
  similarityThreshold: number;
  /** Are variations allowed? */
  allowVariations: boolean;
  /** Maximum allowed variations */
  maxVariations?: number;
  /** Required deterministic zones */
  deterministicZones: ReasoningStepType[];
}

// ============================================
// REPLAY
// ============================================

/**
 * Request to replay a decision
 */
export interface DecisionReplayRequest {
  /** Trace ID to replay */
  traceId: string;
  /** Replay mode */
  mode: 'full' | 'partial' | 'explain';
  /** Steps to replay (for partial) */
  steps?: string[];
  /** Include snapshots? */
  includeSnapshots: boolean;
  /** Generate explanation? */
  generateExplanation: boolean;
  /** Verify determinism? */
  verifyDeterminism: boolean;
}

/**
 * Result of a decision replay
 */
export interface DecisionReplayResult {
  /** Original trace ID */
  originalTraceId: string;
  /** New trace ID */
  replayTraceId?: string;
  /** Replay mode used */
  mode: 'full' | 'partial' | 'explain';
  /** Success */
  success: boolean;
  /** Explanation of reasoning path */
  explanation: string;
  /** Step explanations */
  stepExplanations: Array<{
    stepId: string;
    stepType: ReasoningStepType;
    explanation: string;
    whyThisDecision: string;
    alternativesConsidered: string[];
  }>;
  /** Determinism check (if requested) */
  determinismCheck?: DeterminismCheckResult;
  /** Warnings during replay */
  warnings: string[];
  /** Replay duration */
  replayDurationMs: number;
}

// ============================================
// TRACE STORAGE
// ============================================

/**
 * Trace storage statistics
 */
export interface TraceStorageStats {
  /** Total traces stored */
  totalTraces: number;
  /** Total steps stored */
  totalSteps: number;
  /** Total snapshots stored */
  totalSnapshots: number;
  /** Storage size in bytes (approximate) */
  storageSizeBytes: number;
  /** Oldest trace date */
  oldestTrace?: Date;
  /** Newest trace date */
  newestTrace?: Date;
  /** Traces by outcome */
  byOutcome: {
    success: number;
    failure: number;
    partial: number;
  };
  /** Traces by strategy */
  byStrategy: Record<string, number>;
  /** Average trace duration */
  avgDurationMs: number;
  /** Average steps per trace */
  avgStepsPerTrace: number;
}

/**
 * Trace search criteria
 */
export interface TraceSearchCriteria {
  /** Filter by goal text */
  goalContains?: string;
  /** Filter by strategy */
  strategy?: string;
  /** Filter by capability */
  capability?: string;
  /** Filter by success */
  success?: boolean;
  /** Filter by date range */
  dateRange?: {
    start: Date;
    end: Date;
  };
  /** Filter by duration range */
  durationRange?: {
    minMs: number;
    maxMs: number;
  };
  /** Filter by tags */
  tags?: string[];
  /** Limit results */
  limit?: number;
  /** Offset for pagination */
  offset?: number;
  /** Sort order */
  sortOrder?: 'asc' | 'desc';
  /** Sort field */
  sortField?: 'date' | 'duration' | 'quality' | 'steps';
}

// ============================================
// TRACE EXPORT
// ============================================

/**
 * Export format for traces
 */
export type TraceExportFormat = 'json' | 'markdown' | 'html' | 'csv';

/**
 * Exported trace
 */
export interface ExportedTrace {
  /** Trace ID */
  id: string;
  /** Export format */
  format: TraceExportFormat;
  /** Export timestamp */
  exportedAt: Date;
  /** Exported content */
  content: string;
  /** Included components */
  included: {
    steps: boolean;
    snapshots: boolean;
    determinismCheck: boolean;
    metadata: boolean;
  };
}

// ============================================
// CONSTANTS
// ============================================

/**
 * Default determinism policies
 */
export const DEFAULT_DETERMINISM_POLICIES: DeterminismPolicy[] = [
  {
    name: 'critical_decisions',
    appliesTo: ['strategy', 'tool'],
    similarityThreshold: 0.95,
    allowVariations: false,
    deterministicZones: ['decide', 'act'],
  },
  {
    name: 'optimization',
    appliesTo: ['model'],
    similarityThreshold: 0.7,
    allowVariations: true,
    maxVariations: 3,
    deterministicZones: [],
  },
  {
    name: 'exploration',
    appliesTo: ['capability'],
    similarityThreshold: 0.5,
    allowVariations: true,
    deterministicZones: [],
  },
];

/**
 * Maximum traces to keep in memory
 */
export const MAX_TRACES_IN_MEMORY = 1000;

/**
 * Maximum snapshots per trace
 */
export const MAX_SNAPSHOTS_PER_TRACE = 50;

/**
 * Trace retention period in milliseconds (7 days)
 */
export const TRACE_RETENTION_MS = 7 * 24 * 60 * 60 * 1000;

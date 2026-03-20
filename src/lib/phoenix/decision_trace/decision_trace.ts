/**
 * Phoenix v4 - Phase 12: Decision Trace System
 * 
 * REASONING TRACE CAPTURE
 * 
 * Key Principle:
 *   "Every decision must be traceable.
 *    We must be able to answer: Why did Phoenix choose this?"
 */

import type {
  ReasoningStep,
  ReasoningStepType,
  DecisionTrace,
  DecisionSnapshot,
  DeterminismCheckResult,
  DeterminismPolicy,
  TraceStorageStats,
  TraceSearchCriteria,
  DecisionReplayRequest,
  DecisionReplayResult,
  StrategySelectionTrace,
} from './decision_trace_types';

import {
  DEFAULT_DETERMINISM_POLICIES,
  MAX_TRACES_IN_MEMORY,
  MAX_SNAPSHOTS_PER_TRACE,
  TRACE_RETENTION_MS,
} from './decision_trace_types';

// ============================================
// TRACE MANAGER STATE
// ============================================

interface TraceManagerState {
  /** All stored traces */
  traces: Map<string, DecisionTrace>;
  /** Snapshots by trace ID */
  snapshots: Map<string, DecisionSnapshot[]>;
  /** Current active trace */
  activeTrace: DecisionTrace | null;
  /** Current active steps */
  activeSteps: ReasoningStep[];
  /** Determinism policies */
  policies: DeterminismPolicy[];
  /** Statistics */
  stats: TraceStorageStats;
  /** Step counter for ID generation */
  stepCounter: number;
  /** Trace counter for ID generation */
  traceCounter: number;
}

// ============================================
// TRACE MANAGER CLASS
// ============================================

/**
 * The Decision Trace Manager
 * 
 * Captures, stores, and manages decision traces
 */
export class DecisionTraceManager {
  private state: TraceManagerState = {
    traces: new Map(),
    snapshots: new Map(),
    activeTrace: null,
    activeSteps: [],
    policies: [...DEFAULT_DETERMINISM_POLICIES],
    stats: {
      totalTraces: 0,
      totalSteps: 0,
      totalSnapshots: 0,
      storageSizeBytes: 0,
      byOutcome: { success: 0, failure: 0, partial: 0 },
      byStrategy: {},
      avgDurationMs: 0,
      avgStepsPerTrace: 0,
    },
    stepCounter: 0,
    traceCounter: 0,
  };

  private static instance: DecisionTraceManager | null = null;

  private constructor() {}

  /**
   * Get singleton instance
   */
  static getInstance(): DecisionTraceManager {
    if (!DecisionTraceManager.instance) {
      DecisionTraceManager.instance = new DecisionTraceManager();
    }
    return DecisionTraceManager.instance;
  }

  // ============================================
  // TRACE LIFECYCLE
  // ============================================

  /**
   * Start a new trace
   */
  startTrace(goal: string, executionId: string, contextHash: string): string {
    const id = `trace-${++this.state.traceCounter}-${Date.now()}`;

    this.state.activeTrace = {
      id,
      executionId,
      goal,
      contextHash,
      startTime: new Date(),
      endTime: new Date(),
      totalDurationMs: 0,
      steps: [],
      outcome: {
        success: false,
        result: null,
        quality: 0,
        confidence: 0,
      },
      strategy: {
        selected: '',
        scores: {},
        confidence: 0,
      },
      capabilities: [],
      models: [],
      resources: {
        totalTokens: 0,
        totalToolCalls: 0,
        totalMemoryUsed: 0,
      },
      tags: [],
    };

    this.state.activeSteps = [];

    return id;
  }

  /**
   * Add a step to the active trace
   */
  addStep(
    type: ReasoningStepType,
    description: string,
    input: Record<string, unknown>,
    output: Record<string, unknown>,
    options: {
      confidence?: number;
      strategy?: string;
      capability?: string;
      model?: string;
      tokens?: number;
      parentId?: string;
      tags?: string[];
      metadata?: Record<string, unknown>;
    } = {}
  ): string {
    if (!this.state.activeTrace) {
      throw new Error('No active trace. Call startTrace() first.');
    }

    const id = `step-${++this.state.stepCounter}`;
    const now = new Date();

    const step: ReasoningStep = {
      id,
      type,
      description,
      timestamp: now,
      input,
      output,
      confidence: options.confidence ?? 0.5,
      strategy: options.strategy,
      capability: options.capability,
      model: options.model,
      tokens: options.tokens,
      parentId: options.parentId,
      childIds: [],
      tags: options.tags ?? [],
      metadata: options.metadata ?? {},
    };

    // Link to parent
    if (options.parentId) {
      const parentStep = this.state.activeSteps.find(s => s.id === options.parentId);
      if (parentStep) {
        parentStep.childIds.push(id);
      }
    }

    this.state.activeSteps.push(step);
    this.state.activeTrace.steps.push(step);

    // Update trace metadata
    if (options.strategy && !this.state.activeTrace.strategy.selected) {
      this.state.activeTrace.strategy.selected = options.strategy;
    }
    if (options.capability && !this.state.activeTrace.capabilities.includes(options.capability)) {
      this.state.activeTrace.capabilities.push(options.capability);
    }
    if (options.model && !this.state.activeTrace.models.includes(options.model)) {
      this.state.activeTrace.models.push(options.model);
    }
    if (options.tokens) {
      this.state.activeTrace.resources.totalTokens += options.tokens;
    }

    return id;
  }

  /**
   * End a step with duration
   */
  endStep(stepId: string, durationMs: number): void {
    const step = this.state.activeSteps.find(s => s.id === stepId);
    if (step) {
      step.durationMs = durationMs;
    }
  }

  /**
   * Complete the active trace
   */
  completeTrace(
    outcome: {
      success: boolean;
      result: unknown;
      quality: number;
      confidence: number;
    },
    strategy?: {
      selected: string;
      scores: Record<string, number>;
      confidence: number;
      trace?: StrategySelectionTrace;
    }
  ): DecisionTrace | null {
    if (!this.state.activeTrace) {
      return null;
    }

    const trace = this.state.activeTrace;
    trace.endTime = new Date();
    trace.totalDurationMs = trace.endTime.getTime() - trace.startTime.getTime();
    trace.outcome = outcome;
    
    if (strategy) {
      trace.strategy = strategy;
    }

    // Store the trace
    this.storeTrace(trace);

    // Clear active state
    const completedTrace = { ...trace };
    this.state.activeTrace = null;
    this.state.activeSteps = [];

    return completedTrace;
  }

  /**
   * Store a trace
   */
  private storeTrace(trace: DecisionTrace): void {
    // Check capacity
    if (this.state.traces.size >= MAX_TRACES_IN_MEMORY) {
      // Remove oldest trace
      const oldestId = this.state.traces.keys().next().value;
      if (oldestId) {
        this.deleteTrace(oldestId);
      }
    }

    this.state.traces.set(trace.id, trace);

    // Update stats
    this.updateStats(trace);
  }

  /**
   * Delete a trace
   */
  deleteTrace(traceId: string): boolean {
    const trace = this.state.traces.get(traceId);
    if (!trace) return false;

    this.state.traces.delete(traceId);
    this.state.snapshots.delete(traceId);

    // Update stats
    this.state.stats.totalTraces--;
    this.state.stats.totalSteps -= trace.steps.length;
    
    if (trace.outcome.success) {
      this.state.stats.byOutcome.success--;
    } else if (trace.outcome.quality > 0) {
      this.state.stats.byOutcome.partial--;
    } else {
      this.state.stats.byOutcome.failure--;
    }

    return true;
  }

  // ============================================
  // SNAPSHOTS
  // ============================================

  /**
   * Take a snapshot of current state
   */
  takeSnapshot(
    agentState: DecisionSnapshot['agentState'],
    reasoningContext: DecisionSnapshot['reasoningContext'],
    memoryState: DecisionSnapshot['memoryState'],
    metrics: DecisionSnapshot['metrics']
  ): DecisionSnapshot | null {
    if (!this.state.activeTrace) {
      return null;
    }

    // Check snapshot limit
    let traceSnapshots = this.state.snapshots.get(this.state.activeTrace.id) || [];
    if (traceSnapshots.length >= MAX_SNAPSHOTS_PER_TRACE) {
      // Remove oldest snapshot
      traceSnapshots.shift();
    }

    const snapshot: DecisionSnapshot = {
      id: `snap-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
      traceId: this.state.activeTrace.id,
      stepId: this.state.activeSteps[this.state.activeSteps.length - 1]?.id || '',
      timestamp: new Date(),
      agentState,
      reasoningContext,
      memoryState,
      metrics,
      stateHash: this.computeStateHash(agentState, reasoningContext, memoryState),
    };

    traceSnapshots.push(snapshot);
    this.state.snapshots.set(this.state.activeTrace.id, traceSnapshots);
    this.state.stats.totalSnapshots++;

    return snapshot;
  }

  /**
   * Get snapshots for a trace
   */
  getSnapshots(traceId: string): DecisionSnapshot[] {
    return this.state.snapshots.get(traceId) || [];
  }

  // ============================================
  // DETERMINISM CHECKING
  // ============================================

  /**
   * Check determinism between two traces
   */
  checkDeterminism(traceId1: string, traceId2: string): DeterminismCheckResult | null {
    const trace1 = this.state.traces.get(traceId1);
    const trace2 = this.state.traces.get(traceId2);

    if (!trace1 || !trace2) {
      return null;
    }

    // Check if same context
    if (trace1.contextHash !== trace2.contextHash) {
      return {
        isDeterministic: false,
        similarityScore: 0,
        comparedTraces: [traceId1, traceId2],
        stepComparison: [],
        outcomeComparison: {
          sameOutcome: false,
          qualityDiff: Math.abs(trace1.outcome.quality - trace2.outcome.quality),
          confidenceDiff: Math.abs(trace1.outcome.confidence - trace2.outcome.confidence),
        },
        pathComparison: {
          samePath: false,
          pathLengthDiff: Math.abs(trace1.steps.length - trace2.steps.length),
        },
        recommendations: ['Traces have different contexts - cannot compare for determinism'],
      };
    }

    // Compare steps
    const stepComparison: DeterminismCheckResult['stepComparison'] = [];
    let totalSimilarity = 0;
    let divergentStep: string | undefined;

    const maxSteps = Math.max(trace1.steps.length, trace2.steps.length);
    for (let i = 0; i < maxSteps; i++) {
      const step1 = trace1.steps[i];
      const step2 = trace2.steps[i];

      if (!step1 || !step2) {
        if (!divergentStep) divergentStep = step1?.id || step2?.id;
        stepComparison.push({
          stepId: step1?.id || step2?.id || '',
          stepType: step1?.type || step2?.type || 'error',
          match: false,
          similarity: 0,
          differences: ['Missing step in one trace'],
        });
        totalSimilarity += 0;
        continue;
      }

      const similarity = this.computeStepSimilarity(step1, step2);
      const match = similarity > 0.9;
      
      if (!match && !divergentStep) {
        divergentStep = step1.id;
      }

      const differences: string[] = [];
      if (step1.type !== step2.type) {
        differences.push(`Different types: ${step1.type} vs ${step2.type}`);
      }
      if (step1.strategy !== step2.strategy) {
        differences.push(`Different strategies: ${step1.strategy} vs ${step2.strategy}`);
      }
      if (step1.capability !== step2.capability) {
        differences.push(`Different capabilities: ${step1.capability} vs ${step2.capability}`);
      }

      stepComparison.push({
        stepId: step1.id,
        stepType: step1.type,
        match,
        similarity,
        differences,
      });

      totalSimilarity += similarity;
    }

    const avgSimilarity = totalSimilarity / maxSteps;

    // Compare outcomes
    const sameOutcome = 
      trace1.outcome.success === trace2.outcome.success &&
      Math.abs(trace1.outcome.quality - trace2.outcome.quality) < 0.1;

    // Compare paths
    const samePath = stepComparison.every(s => s.match);

    // Generate recommendations
    const recommendations: string[] = [];
    if (!samePath) {
      recommendations.push('Consider making decision logic more deterministic');
    }
    if (!sameOutcome) {
      recommendations.push('Outcomes differ - check for randomness in decision making');
    }
    if (divergentStep) {
      recommendations.push(`Divergence starts at step ${divergentStep}`);
    }

    // Check policies
    for (const policy of this.state.policies) {
      if (policy.appliesTo.includes('all')) {
        if (avgSimilarity < policy.similarityThreshold && !policy.allowVariations) {
          recommendations.push(
            `Policy '${policy.name}' requires ${policy.similarityThreshold * 100}% similarity, got ${Math.round(avgSimilarity * 100)}%`
          );
        }
      }
    }

    return {
      isDeterministic: samePath && sameOutcome && avgSimilarity >= 0.9,
      similarityScore: avgSimilarity,
      comparedTraces: [traceId1, traceId2],
      stepComparison,
      outcomeComparison: {
        sameOutcome,
        qualityDiff: Math.abs(trace1.outcome.quality - trace2.outcome.quality),
        confidenceDiff: Math.abs(trace1.outcome.confidence - trace2.outcome.confidence),
      },
      pathComparison: {
        samePath,
        pathLengthDiff: Math.abs(trace1.steps.length - trace2.steps.length),
        divergentStep,
      },
      recommendations,
    };
  }

  // ============================================
  // RETRIEVAL
  // ============================================

  /**
   * Get a trace by ID
   */
  getTrace(traceId: string): DecisionTrace | undefined {
    return this.state.traces.get(traceId);
  }

  /**
   * Get all traces
   */
  getAllTraces(): DecisionTrace[] {
    return Array.from(this.state.traces.values());
  }

  /**
   * Search traces
   */
  searchTraces(criteria: TraceSearchCriteria): DecisionTrace[] {
    let traces = this.getAllTraces();

    // Apply filters
    if (criteria.goalContains) {
      const search = criteria.goalContains.toLowerCase();
      traces = traces.filter(t => t.goal.toLowerCase().includes(search));
    }

    if (criteria.strategy) {
      traces = traces.filter(t => t.strategy.selected === criteria.strategy);
    }

    if (criteria.capability) {
      traces = traces.filter(t => t.capabilities.includes(criteria.capability));
    }

    if (criteria.success !== undefined) {
      traces = traces.filter(t => t.outcome.success === criteria.success);
    }

    if (criteria.dateRange) {
      traces = traces.filter(t => 
        t.startTime >= criteria.dateRange!.start &&
        t.startTime <= criteria.dateRange!.end
      );
    }

    if (criteria.durationRange) {
      traces = traces.filter(t =>
        t.totalDurationMs >= criteria.durationRange!.minMs &&
        t.totalDurationMs <= criteria.durationRange!.maxMs
      );
    }

    if (criteria.tags && criteria.tags.length > 0) {
      traces = traces.filter(t =>
        criteria.tags!.some(tag => t.tags.includes(tag))
      );
    }

    // Sort
    const sortField = criteria.sortField || 'date';
    const sortOrder = criteria.sortOrder || 'desc';
    
    traces.sort((a, b) => {
      let comparison = 0;
      switch (sortField) {
        case 'date':
          comparison = a.startTime.getTime() - b.startTime.getTime();
          break;
        case 'duration':
          comparison = a.totalDurationMs - b.totalDurationMs;
          break;
        case 'quality':
          comparison = a.outcome.quality - b.outcome.quality;
          break;
        case 'steps':
          comparison = a.steps.length - b.steps.length;
          break;
      }
      return sortOrder === 'desc' ? -comparison : comparison;
    });

    // Paginate
    if (criteria.offset) {
      traces = traces.slice(criteria.offset);
    }
    if (criteria.limit) {
      traces = traces.slice(0, criteria.limit);
    }

    return traces;
  }

  // ============================================
  // EXPLANATION
  // ============================================

  /**
   * Explain a trace
   */
  explainTrace(traceId: string): string {
    const trace = this.state.traces.get(traceId);
    if (!trace) {
      return `Trace ${traceId} not found`;
    }

    const lines: string[] = [
      `# Decision Trace: ${traceId}`,
      ``,
      `**Goal**: ${trace.goal}`,
      ``,
      `**Outcome**: ${trace.outcome.success ? '✓ Success' : '✗ Failed'}`,
      `- Quality: ${(trace.outcome.quality * 100).toFixed(0)}%`,
      `- Confidence: ${(trace.outcome.confidence * 100).toFixed(0)}%`,
      ``,
      `**Strategy**: ${trace.strategy.selected || 'None'}`,
      `**Capabilities**: ${trace.capabilities.join(', ') || 'None'}`,
      `**Duration**: ${trace.totalDurationMs}ms`,
      ``,
      `## Reasoning Steps`,
      ``,
    ];

    for (const step of trace.steps) {
      const indent = step.parentId ? '  ' : '';
      lines.push(`${indent}### ${step.type.toUpperCase()} (${step.id})`);
      lines.push(`${indent}${step.description}`);
      lines.push(`${indent}- Confidence: ${(step.confidence * 100).toFixed(0)}%`);
      if (step.strategy) lines.push(`${indent}- Strategy: ${step.strategy}`);
      if (step.capability) lines.push(`${indent}- Capability: ${step.capability}`);
      lines.push(``);
    }

    return lines.join('\n');
  }

  /**
   * Explain a specific step
   */
  explainStep(traceId: string, stepId: string): string {
    const trace = this.state.traces.get(traceId);
    if (!trace) {
      return `Trace ${traceId} not found`;
    }

    const step = trace.steps.find(s => s.id === stepId);
    if (!step) {
      return `Step ${stepId} not found in trace ${traceId}`;
    }

    const lines: string[] = [
      `# Step Explanation: ${stepId}`,
      ``,
      `**Type**: ${step.type}`,
      `**Description**: ${step.description}`,
      ``,
      `**Input**:`,
      '```json',
      JSON.stringify(step.input, null, 2),
      '```',
      ``,
      `**Output**:`,
      '```json',
      JSON.stringify(step.output, null, 2),
      '```',
      ``,
      `**Confidence**: ${(step.confidence * 100).toFixed(0)}%`,
    ];

    if (step.strategy) {
      lines.push(`**Strategy**: ${step.strategy}`);
    }
    if (step.capability) {
      lines.push(`**Capability**: ${step.capability}`);
    }
    if (step.model) {
      lines.push(`**Model**: ${step.model}`);
    }
    if (step.tokens) {
      lines.push(`**Tokens**: ${step.tokens}`);
    }

    return lines.join('\n');
  }

  // ============================================
  // STATISTICS
  // ============================================

  /**
   * Get storage statistics
   */
  getStatistics(): TraceStorageStats {
    return { ...this.state.stats };
  }

  /**
   * Update statistics
   */
  private updateStats(trace: DecisionTrace): void {
    this.state.stats.totalTraces++;
    this.state.stats.totalSteps += trace.steps.length;

    if (trace.outcome.success) {
      this.state.stats.byOutcome.success++;
    } else if (trace.outcome.quality > 0) {
      this.state.stats.byOutcome.partial++;
    } else {
      this.state.stats.byOutcome.failure++;
    }

    if (trace.strategy.selected) {
      this.state.stats.byStrategy[trace.strategy.selected] = 
        (this.state.stats.byStrategy[trace.strategy.selected] || 0) + 1;
    }

    // Update averages
    const n = this.state.stats.totalTraces;
    this.state.stats.avgDurationMs = 
      (this.state.stats.avgDurationMs * (n - 1) + trace.totalDurationMs) / n;
    this.state.stats.avgStepsPerTrace = 
      (this.state.stats.avgStepsPerTrace * (n - 1) + trace.steps.length) / n;
  }

  /**
   * Clear all traces
   */
  clearAll(): void {
    this.state.traces.clear();
    this.state.snapshots.clear();
    this.state.activeTrace = null;
    this.state.activeSteps = [];
    this.state.stats = {
      totalTraces: 0,
      totalSteps: 0,
      totalSnapshots: 0,
      storageSizeBytes: 0,
      byOutcome: { success: 0, failure: 0, partial: 0 },
      byStrategy: {},
      avgDurationMs: 0,
      avgStepsPerTrace: 0,
    };
  }

  // ============================================
  // UTILITY
  // ============================================

  /**
   * Compute state hash for snapshots
   */
  private computeStateHash(
    agentState: DecisionSnapshot['agentState'],
    reasoningContext: DecisionSnapshot['reasoningContext'],
    memoryState: DecisionSnapshot['memoryState']
  ): string {
    const state = JSON.stringify({ agentState, reasoningContext, memoryState });
    // Simple hash function
    let hash = 0;
    for (let i = 0; i < state.length; i++) {
      const char = state.charCodeAt(i);
      hash = ((hash << 5) - hash) + char;
      hash = hash & hash;
    }
    return hash.toString(16);
  }

  /**
   * Compute step similarity
   */
  private computeStepSimilarity(step1: ReasoningStep, step2: ReasoningStep): number {
    let score = 0;
    let factors = 0;

    // Same type
    if (step1.type === step2.type) {
      score += 1;
    }
    factors += 1;

    // Same strategy
    if (step1.strategy === step2.strategy) {
      score += 1;
    }
    factors += 1;

    // Same capability
    if (step1.capability === step2.capability) {
      score += 1;
    }
    factors += 1;

    // Similar confidence
    const confidenceDiff = Math.abs(step1.confidence - step2.confidence);
    score += 1 - confidenceDiff;
    factors += 1;

    return score / factors;
  }
}

// ============================================
// SINGLETON EXPORT
// ============================================

/**
 * Get the global trace manager
 */
export function getDecisionTraceManager(): DecisionTraceManager {
  return DecisionTraceManager.getInstance();
}

/**
 * Create a new trace manager (for testing)
 */
export function createDecisionTraceManager(): DecisionTraceManager {
  return new DecisionTraceManager();
}

// ============================================
// CONVENIENCE FUNCTIONS
// ============================================

/**
 * Start a new trace
 */
export function startTrace(goal: string, executionId: string, contextHash: string): string {
  return getDecisionTraceManager().startTrace(goal, executionId, contextHash);
}

/**
 * Add a step
 */
export function addStep(
  type: ReasoningStepType,
  description: string,
  input: Record<string, unknown>,
  output: Record<string, unknown>,
  options?: Parameters<DecisionTraceManager['addStep']>[4]
): string {
  return getDecisionTraceManager().addStep(type, description, input, output, options);
}

/**
 * Complete the current trace
 */
export function completeTrace(
  outcome: Parameters<DecisionTraceManager['completeTrace']>[0],
  strategy?: Parameters<DecisionTraceManager['completeTrace']>[1]
): DecisionTrace | null {
  return getDecisionTraceManager().completeTrace(outcome, strategy);
}

/**
 * Get trace status
 */
export function getTraceStatus(): {
  activeTrace: string | null;
  totalTraces: number;
  totalSteps: number;
} {
  const manager = getDecisionTraceManager();
  const stats = manager.getStatistics();
  
  return {
    activeTrace: null, // Would need to expose
    totalTraces: stats.totalTraces,
    totalSteps: stats.totalSteps,
  };
}

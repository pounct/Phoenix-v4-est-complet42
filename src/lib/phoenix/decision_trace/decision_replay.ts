/**
 * Phoenix v4 - Phase 12: Decision Replay
 * 
 * DECISION REPLAY AND EXPLANATION
 * 
 * Key Principle:
 *   "Every decision must be explainable.
 *    We must be able to answer: Why did Phoenix choose this?"
 */

import type {
  DecisionTrace,
  ReasoningStep,
  DecisionReplayRequest,
  DecisionReplayResult,
  DeterminismCheckResult,
} from './decision_trace_types';

import { DecisionTraceManager, getDecisionTraceManager } from './decision_trace';

// ============================================
// REPLAY ENGINE
// ============================================

/**
 * The Decision Replay Engine
 * 
 * Handles replay and explanation of decisions
 */
export class DecisionReplayEngine {
  private traceManager: DecisionTraceManager;
  private static instance: DecisionReplayEngine | null = null;

  private constructor(traceManager: DecisionTraceManager = getDecisionTraceManager()) {
    this.traceManager = traceManager;
  }

  /**
   * Get singleton instance
   */
  static getInstance(): DecisionReplayEngine {
    if (!DecisionReplayEngine.instance) {
      DecisionReplayEngine.instance = new DecisionReplayEngine();
    }
    return DecisionReplayEngine.instance;
  }

  // ============================================
  // REPLAY
  // ============================================

  /**
   * Replay a decision
   */
  async replay(request: DecisionReplayRequest): Promise<DecisionReplayResult> {
    const startTime = Date.now();
    const trace = this.traceManager.getTrace(request.traceId);

    if (!trace) {
      return {
        originalTraceId: request.traceId,
        mode: request.mode,
        success: false,
        explanation: `Trace ${request.traceId} not found`,
        stepExplanations: [],
        warnings: ['Trace not found'],
        replayDurationMs: Date.now() - startTime,
      };
    }

    const stepExplanations = this.generateStepExplanations(
      trace,
      request.steps
    );

    const explanation = this.generateFullExplanation(trace, stepExplanations);

    let determinismCheck: DeterminismCheckResult | undefined;
    if (request.verifyDeterminism) {
      // Find similar traces to compare
      const similarTraces = this.findSimilarTraces(trace);
      if (similarTraces.length > 0) {
        determinismCheck = this.traceManager.checkDeterminism(
          trace.id,
          similarTraces[0].id
        );
      }
    }

    return {
      originalTraceId: request.traceId,
      mode: request.mode,
      success: true,
      explanation,
      stepExplanations,
      determinismCheck,
      warnings: [],
      replayDurationMs: Date.now() - startTime,
    };
  }

  /**
   * Find similar traces
   */
  private findSimilarTraces(trace: DecisionTrace): DecisionTrace[] {
    const allTraces = this.traceManager.getAllTraces();
    
    return allTraces.filter(t => 
      t.id !== trace.id &&
      t.contextHash === trace.contextHash &&
      t.goal === trace.goal
    );
  }

  // ============================================
  // EXPLANATION GENERATION
  // ============================================

  /**
   * Generate full explanation
   */
  private generateFullExplanation(
    trace: DecisionTrace,
    stepExplanations: DecisionReplayResult['stepExplanations']
  ): string {
    const lines: string[] = [
      `# Decision Replay: ${trace.id}`,
      ``,
      `## Overview`,
      ``,
      `**Goal**: ${trace.goal}`,
      ``,
      `**Outcome**: ${trace.outcome.success ? '✓ Success' : '✗ Failed'}`,
      `- Quality: ${(trace.outcome.quality * 100).toFixed(0)}%`,
      `- Confidence: ${(trace.outcome.confidence * 100).toFixed(0)}%`,
      ``,
      `## Strategy Selection`,
      ``,
      `**Selected Strategy**: ${trace.strategy.selected}`,
      `- Confidence: ${(trace.strategy.confidence * 100).toFixed(0)}%`,
      ``,
      `**Score Breakdown**:`,
    ];

    for (const [strategy, score] of Object.entries(trace.strategy.scores)) {
      const marker = strategy === trace.strategy.selected ? '✓' : ' ';
      lines.push(`  ${marker} ${strategy}: ${(score * 100).toFixed(0)}%`);
    }

    lines.push(``);
    lines.push(`## Reasoning Path`);
    lines.push(``);

    // Build reasoning path visualization
    const path = this.buildReasoningPath(trace.steps);
    lines.push(...path);

    lines.push(``);
    lines.push(`## Step Details`);
    lines.push(``);

    for (const exp of stepExplanations) {
      lines.push(`### ${exp.stepType.toUpperCase()}`);
      lines.push(``);
      lines.push(exp.explanation);
      lines.push(``);
      lines.push(`**Why this decision?**`);
      lines.push(exp.whyThisDecision);
      lines.push(``);
      if (exp.alternativesConsidered.length > 0) {
        lines.push(`**Alternatives considered:**`);
        for (const alt of exp.alternativesConsidered) {
          lines.push(`- ${alt}`);
        }
        lines.push(``);
      }
    }

    lines.push(`## Resources Used`);
    lines.push(``);
    lines.push(`- Total tokens: ${trace.resources.totalTokens}`);
    lines.push(`- Tool calls: ${trace.resources.totalToolCalls}`);
    lines.push(`- Duration: ${trace.totalDurationMs}ms`);
    lines.push(``);

    return lines.join('\n');
  }

  /**
   * Generate step explanations
   */
  private generateStepExplanations(
    trace: DecisionTrace,
    selectedSteps?: string[]
  ): DecisionReplayResult['stepExplanations'] {
    const explanations: DecisionReplayResult['stepExplanations'] = [];

    for (const step of trace.steps) {
      // Skip if not in selected steps
      if (selectedSteps && !selectedSteps.includes(step.id)) {
        continue;
      }

      explanations.push({
        stepId: step.id,
        stepType: step.type,
        explanation: this.explainStep(step),
        whyThisDecision: this.explainWhy(step, trace),
        alternativesConsidered: this.findAlternatives(step, trace),
      });
    }

    return explanations;
  }

  /**
   * Explain a single step
   */
  private explainStep(step: ReasoningStep): string {
    const parts: string[] = [step.description];

    if (step.strategy) {
      parts.push(`Using strategy: ${step.strategy}`);
    }

    if (step.capability) {
      parts.push(`Using capability: ${step.capability}`);
    }

    if (step.model) {
      parts.push(`Using model: ${step.model}`);
    }

    parts.push(`Confidence: ${(step.confidence * 100).toFixed(0)}%`);

    // Describe input/output
    if (Object.keys(step.input).length > 0) {
      parts.push(`Input: ${this.summarizeValue(step.input)}`);
    }

    if (Object.keys(step.output).length > 0) {
      parts.push(`Output: ${this.summarizeValue(step.output)}`);
    }

    return parts.join('\n');
  }

  /**
   * Explain why this decision was made
   */
  private explainWhy(step: ReasoningStep, trace: DecisionTrace): string {
    const reasons: string[] = [];

    switch (step.type) {
      case 'perceive':
        reasons.push('This observation was needed to understand the context.');
        break;
      case 'orient':
        reasons.push('Context building was necessary to make informed decisions.');
        break;
      case 'analyze':
        reasons.push('Analysis was required to understand the problem structure.');
        break;
      case 'decide':
        reasons.push(`The decision was made based on available information with ${(step.confidence * 100).toFixed(0)}% confidence.`);
        if (step.strategy) {
          reasons.push(`The ${step.strategy} strategy influenced this decision.`);
        }
        break;
      case 'plan':
        reasons.push('Planning was needed to structure the approach to the goal.');
        break;
      case 'act':
        reasons.push('Action execution was the next logical step in the reasoning chain.');
        if (step.capability) {
          reasons.push(`The ${step.capability} capability was determined to be the best fit.`);
        }
        break;
      case 'reflect':
        reasons.push('Reflection was triggered to evaluate the outcome quality.');
        break;
      case 'learn':
        reasons.push('Learning was triggered to improve future decisions.');
        break;
      case 'error':
        reasons.push('An error occurred that required special handling.');
        break;
      case 'recover':
        reasons.push('Recovery was initiated to handle the error gracefully.');
        break;
    }

    // Add confidence-based reasoning
    if (step.confidence < 0.5) {
      reasons.push('Note: This step had low confidence, indicating uncertainty.');
    } else if (step.confidence >= 0.9) {
      reasons.push('This step had high confidence, indicating certainty.');
    }

    return reasons.join(' ');
  }

  /**
   * Find alternatives that were considered
   */
  private findAlternatives(step: ReasoningStep, trace: DecisionTrace): string[] {
    const alternatives: string[] = [];

    // If this was a strategy selection, show other strategies
    if (step.type === 'decide' && trace.strategy.scores) {
      const strategies = Object.entries(trace.strategy.scores)
        .filter(([name]) => name !== step.strategy)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 3);

      for (const [name, score] of strategies) {
        alternatives.push(`${name} (score: ${(score * 100).toFixed(0)}%)`);
      }
    }

    // If this was a capability selection, show other capabilities
    if (step.type === 'act' && step.capability) {
      const otherCapabilities = trace.capabilities.filter(c => c !== step.capability);
      for (const cap of otherCapabilities.slice(0, 3)) {
        alternatives.push(`${cap} capability`);
      }
    }

    // Check for alternative paths in siblings
    if (step.parentId) {
      const parent = trace.steps.find(s => s.id === step.parentId);
      if (parent && parent.childIds.length > 1) {
        alternatives.push(`Parallel exploration of ${parent.childIds.length} options`);
      }
    }

    return alternatives;
  }

  /**
   * Build reasoning path visualization
   */
  private buildReasoningPath(steps: ReasoningStep[]): string[] {
    const lines: string[] = [];
    
    // Group by parent
    const rootSteps = steps.filter(s => !s.parentId);
    
    for (const step of rootSteps) {
      this.renderStep(step, steps, 0, lines);
    }

    return lines;
  }

  /**
   * Render a step with children
   */
  private renderStep(
    step: ReasoningStep,
    allSteps: ReasoningStep[],
    depth: number,
    lines: string[]
  ): void {
    const indent = '  '.repeat(depth);
    const marker = step.confidence >= 0.8 ? '✓' : step.confidence >= 0.5 ? '○' : '△';
    
    lines.push(`${indent}${marker} ${step.type}: ${step.description.slice(0, 50)}...`);

    // Render children
    for (const childId of step.childIds) {
      const child = allSteps.find(s => s.id === childId);
      if (child) {
        this.renderStep(child, allSteps, depth + 1, lines);
      }
    }
  }

  /**
   * Summarize a value for display
   */
  private summarizeValue(value: unknown, maxLength = 100): string {
    const str = typeof value === 'string' 
      ? value 
      : JSON.stringify(value);
    
    if (str.length > maxLength) {
      return str.slice(0, maxLength) + '...';
    }
    return str;
  }

  // ============================================
  // QUERY INTERFACE
  // ============================================

  /**
   * Answer a "why" question about a decision
   */
  answerWhyQuestion(traceId: string, question: string): string | null {
    const trace = this.traceManager.getTrace(traceId);
    if (!trace) return null;

    const questionLower = question.toLowerCase();

    // Pattern matching for common questions
    if (questionLower.includes('strategy')) {
      return this.answerWhyStrategy(trace);
    }

    if (questionLower.includes('capability')) {
      return this.answerWhyCapability(trace);
    }

    if (questionLower.includes('fail') || questionLower.includes('error')) {
      return this.answerWhyFailed(trace);
    }

    if (questionLower.includes('succeed')) {
      return this.answerWhySucceeded(trace);
    }

    // Generic explanation
    return this.generateFullExplanation(trace, []);
  }

  /**
   * Answer why a strategy was selected
   */
  private answerWhyStrategy(trace: DecisionTrace): string {
    const lines: string[] = [
      `# Why was "${trace.strategy.selected}" strategy selected?`,
      ``,
      `**Selection confidence**: ${(trace.strategy.confidence * 100).toFixed(0)}%`,
      ``,
      `**Score comparison**:`,
    ];

    const sorted = Object.entries(trace.strategy.scores)
      .sort((a, b) => b[1] - a[1]);

    for (const [name, score] of sorted) {
      const marker = name === trace.strategy.selected ? '✓' : ' ';
      lines.push(`  ${marker} ${name}: ${(score * 100).toFixed(0)}%`);
    }

    lines.push(``);
    lines.push(`The ${trace.strategy.selected} strategy was chosen because it had the highest score for this goal type.`);

    return lines.join('\n');
  }

  /**
   * Answer why a capability was used
   */
  private answerWhyCapability(trace: DecisionTrace): string {
    const actSteps = trace.steps.filter(s => s.type === 'act' && s.capability);

    if (actSteps.length === 0) {
      return 'No capabilities were explicitly used in this trace.';
    }

    const lines: string[] = [
      `# Why were these capabilities used?`,
      ``,
    ];

    for (const step of actSteps) {
      lines.push(`## ${step.capability}`);
      lines.push(``);
      lines.push(step.description);
      lines.push(``);
      lines.push(`Confidence: ${(step.confidence * 100).toFixed(0)}%`);
      lines.push(``);
    }

    return lines.join('\n');
  }

  /**
   * Answer why the trace failed
   */
  private answerWhyFailed(trace: DecisionTrace): string {
    if (trace.outcome.success) {
      return 'This trace actually succeeded!';
    }

    const lines: string[] = [
      `# Why did this decision fail?`,
      ``,
    ];

    // Find error steps
    const errorSteps = trace.steps.filter(s => s.type === 'error');
    if (errorSteps.length > 0) {
      lines.push(`**Errors encountered**:`);
      for (const step of errorSteps) {
        lines.push(`- ${step.description}`);
      }
      lines.push(``);
    }

    // Find low confidence steps
    const lowConfidenceSteps = trace.steps.filter(s => s.confidence < 0.5);
    if (lowConfidenceSteps.length > 0) {
      lines.push(`**Low confidence steps**:`);
      for (const step of lowConfidenceSteps) {
        lines.push(`- ${step.type}: ${(step.confidence * 100).toFixed(0)}%`);
      }
      lines.push(``);
    }

    // Check outcome
    if (trace.outcome.quality < 0.5) {
      lines.push(`**Low outcome quality**: ${(trace.outcome.quality * 100).toFixed(0)}%`);
    }

    return lines.join('\n');
  }

  /**
   * Answer why the trace succeeded
   */
  private answerWhySucceeded(trace: DecisionTrace): string {
    if (!trace.outcome.success) {
      return 'This trace actually failed!';
    }

    const lines: string[] = [
      `# Why did this decision succeed?`,
      ``,
      `**Outcome quality**: ${(trace.outcome.quality * 100).toFixed(0)}%`,
      `**Confidence**: ${(trace.outcome.confidence * 100).toFixed(0)}%`,
      ``,
    ];

    // Find high confidence steps
    const highConfidenceSteps = trace.steps.filter(s => s.confidence >= 0.8);
    if (highConfidenceSteps.length > 0) {
      lines.push(`**Strong decision points**:`);
      for (const step of highConfidenceSteps) {
        lines.push(`- ${step.type}: ${(step.confidence * 100).toFixed(0)}%`);
      }
      lines.push(``);
    }

    // Check strategy effectiveness
    lines.push(`**Strategy used**: ${trace.strategy.selected}`);
    lines.push(``);

    return lines.join('\n');
  }
}

// ============================================
// SINGLETON EXPORT
// ============================================

/**
 * Get the global replay engine
 */
export function getDecisionReplayEngine(): DecisionReplayEngine {
  return DecisionReplayEngine.getInstance();
}

/**
 * Create a new replay engine (for testing)
 */
export function createDecisionReplayEngine(
  traceManager?: DecisionTraceManager
): DecisionReplayEngine {
  return new DecisionReplayEngine(traceManager);
}

// ============================================
// CONVENIENCE FUNCTIONS
// ============================================

/**
 * Explain a decision
 */
export function explainDecision(traceId: string): string {
  const traceManager = getDecisionTraceManager();
  const trace = traceManager.getTrace(traceId);
  if (!trace) {
    return `Trace ${traceId} not found`;
  }
  return traceManager.explainTrace(traceId);
}

/**
 * Answer a why question
 */
export function answerWhy(traceId: string, question: string): string | null {
  return getDecisionReplayEngine().answerWhyQuestion(traceId, question);
}

/**
 * Replay a decision
 */
export async function replayDecision(
  traceId: string,
  mode: DecisionReplayRequest['mode'] = 'explain'
): Promise<DecisionReplayResult> {
  return getDecisionReplayEngine().replay({
    traceId,
    mode,
    includeSnapshots: false,
    generateExplanation: true,
    verifyDeterminism: false,
  });
}

/**
 * Phoenix Code Assistant - Code Analysis Capability
 * 
 * Analyzes code for patterns, quality, issues, and improvements.
 * Uses Phoenix architecture: Strategy → Gateway → Learning → Decision Trace
 */

import type {
  PhoenixCapability,
  CapabilityId,
  CapabilityDomain,
  CapabilityMetadata,
  CapabilityRequirements,
  CapabilityInput,
  CapabilityOutput,
  CapabilityEvaluation,
  CapabilityStatistics,
} from '@/lib/phoenix/capabilities';

import { getDecisionTraceManager } from '@/lib/phoenix/decision_trace';
import { getPhoenixOrchestrator } from '@/lib/phoenix/core/phoenix_orchestrator';

// ============================================
// ANALYSIS RESULT TYPES
// ============================================

export interface CodeAnalysisResult {
  /** File or code being analyzed */
  target: string;
  /** Overall quality score (0-1) */
  qualityScore: number;
  /** Detected patterns */
  patterns: Array<{
    type: string;
    description: string;
    location?: string;
    severity: 'info' | 'warning' | 'error';
  }>;
  /** Issues found */
  issues: Array<{
    type: string;
    message: string;
    line?: number;
    severity: 'info' | 'warning' | 'error';
    suggestion?: string;
  }>;
  /** Improvement suggestions */
  suggestions: Array<{
    description: string;
    priority: 'low' | 'medium' | 'high';
    impact: string;
  }>;
  /** Complexity metrics */
  metrics: {
    complexity: number;
    maintainability: number;
    linesOfCode: number;
    functions: number;
    classes: number;
  };
  /** Analysis timestamp */
  timestamp: Date;
}

// ============================================
// CODE ANALYSIS CAPABILITY
// ============================================

export class CodeAnalysisCapability implements PhoenixCapability {
  readonly id: CapabilityId = {
    namespace: 'phoenix.code-assistant',
    name: 'code-analysis',
    version: '1.0.0',
  };

  readonly domain: CapabilityDomain = 'analysis';

  readonly metadata: CapabilityMetadata = {
    displayName: 'Code Analysis',
    description: 'Analyzes code for patterns, quality, issues, and improvement opportunities',
    keywords: ['analyze', 'code', 'quality', 'patterns', 'issues', 'bugs', 'review'],
    author: 'Phoenix Team',
    examples: [
      {
        input: { goal: 'Analyze this code for issues', context: { code: 'function foo() {...}' } },
        description: 'Analyze code quality',
      },
    ],
  };

  private stats: CapabilityStatistics = {
    totalExecutions: 0,
    successfulExecutions: 0,
    avgExecutionTimeMs: 0,
    avgQuality: 0,
    avgConfidence: 0,
    totalTokens: 0,
    errorCount: 0,
    errorRate: 0,
  };

  getRequirements(): CapabilityRequirements {
    return {
      models: {
        modelTypes: ['reasoning', 'fast'],
        allowFallback: true,
      },
      tools: {
        required: [],
        optional: ['file_read', 'memory_recall', 'memory_store'],
      },
      memory: {
        workingMemorySlots: 4,
        shortTermMemory: true,
      },
      capabilities: [],
      domains: [],
    };
  }

  checkRequirementsSatisfied(): { satisfied: boolean; missing: string[]; warnings: string[] } {
    // Built-in capability - requirements always satisfied
    return { satisfied: true, missing: [], warnings: [] };
  }

  async evaluate(input: CapabilityInput): Promise<CapabilityEvaluation> {
    const goal = input.goal.toLowerCase();
    const context = input.context;

    // Check for analysis-related keywords
    const hasAnalysisKeywords = this.metadata.keywords.some(kw => goal.includes(kw));
    
    // Check if code is provided
    const hasCode = context.code || context.file || context.filePath;

    // Check for specific analysis types
    const analysisTypes = {
      quality: goal.includes('quality') || goal.includes('maintainability'),
      bugs: goal.includes('bug') || goal.includes('issue') || goal.includes('problem'),
      patterns: goal.includes('pattern') || goal.includes('structure'),
      security: goal.includes('security') || goal.includes('vulnerability'),
      performance: goal.includes('performance') || goal.includes('slow') || goal.includes('optimize'),
    };

    const isAnalysisTask = hasAnalysisKeywords || hasCode || Object.values(analysisTypes).some(Boolean);

    // Calculate confidence based on signals
    let confidence = isAnalysisTask ? 0.7 : 0.1;
    if (hasCode) confidence += 0.15;
    if (hasAnalysisKeywords) confidence += 0.1;
    confidence = Math.min(confidence, 0.95);

    return {
      canHandle: isAnalysisTask,
      confidence,
      estimatedCost: {
        tokens: hasCode ? 1500 : 800,
        time: hasCode ? 3000 : 1500,
        memory: 4,
      },
      rejectionReason: isAnalysisTask ? undefined : 'Not a code analysis task',
      alternatives: isAnalysisTask ? undefined : ['code-generation', 'code-review'],
    };
  }

  async execute(input: CapabilityInput): Promise<CapabilityOutput> {
    const startTime = Date.now();
    const traceManager = getDecisionTraceManager();
    
    // Start trace step
    const stepId = traceManager.addStep(
      'analyze',
      `Analyzing code: ${input.goal}`,
      { goal: input.goal, context: input.context },
      {},
      { confidence: 0.9, capability: 'code-analysis' }
    );

    try {
      const code = this.extractCode(input.context);
      const analysisType = this.determineAnalysisType(input.goal);

      // Perform analysis
      const result = await this.performAnalysis(code, analysisType, input.goal);

      const executionTimeMs = Date.now() - startTime;
      
      // Update trace
      traceManager.endStep(stepId, executionTimeMs);

      // Calculate quality and confidence
      const quality = this.calculateQuality(result);
      const confidence = this.calculateConfidence(result);

      // Update stats
      this.updateStats(true, executionTimeMs, quality, confidence, 800);

      return {
        success: true,
        result,
        quality,
        confidence,
        executionTimeMs,
        resources: {
          tokens: 800,
          toolCalls: 0,
          memoryUsed: 4,
        },
        warnings: result.issues.filter(i => i.severity === 'warning').map(i => i.message),
        followups: result.suggestions.slice(0, 3).map(s => s.description),
      };

    } catch (error) {
      const executionTimeMs = Date.now() - startTime;
      traceManager.endStep(stepId, executionTimeMs);
      
      this.updateStats(false, executionTimeMs, 0, 0, 0);

      return {
        success: false,
        result: { error: error instanceof Error ? error.message : String(error) },
        quality: 0,
        confidence: 0,
        executionTimeMs,
        resources: { tokens: 0, toolCalls: 0, memoryUsed: 0 },
      };
    }
  }

  // ============================================
  // PRIVATE METHODS
  // ============================================

  private extractCode(context: Record<string, unknown>): string {
    if (typeof context.code === 'string') return context.code;
    if (typeof context.file === 'string') return context.file;
    if (typeof context.filePath === 'string') return `// File: ${context.filePath}`;
    return '';
  }

  private determineAnalysisType(goal: string): string[] {
    const types: string[] = [];
    const lower = goal.toLowerCase();

    if (lower.includes('quality') || lower.includes('maintainability')) types.push('quality');
    if (lower.includes('bug') || lower.includes('issue')) types.push('bugs');
    if (lower.includes('pattern')) types.push('patterns');
    if (lower.includes('security')) types.push('security');
    if (lower.includes('performance')) types.push('performance');
    if (lower.includes('complexity')) types.push('complexity');

    return types.length > 0 ? types : ['general'];
  }

  private async performAnalysis(
    code: string,
    analysisTypes: string[],
    goal: string
  ): Promise<CodeAnalysisResult> {
    // Simulated analysis - in production this would use LLM via Gateway
    const lines = code.split('\n');
    
    const result: CodeAnalysisResult = {
      target: 'provided code',
      qualityScore: 0.75,
      patterns: [],
      issues: [],
      suggestions: [],
      metrics: {
        complexity: this.estimateComplexity(code),
        maintainability: 0.7,
        linesOfCode: lines.length,
        functions: this.countFunctions(code),
        classes: this.countClasses(code),
      },
      timestamp: new Date(),
    };

    // Pattern detection
    if (analysisTypes.includes('patterns') || analysisTypes.includes('general')) {
      result.patterns.push(
        {
          type: 'structure',
          description: 'Code follows modular structure',
          severity: 'info',
        },
        {
          type: 'architecture',
          description: 'Function-based design detected',
          severity: 'info',
        }
      );
    }

    // Issue detection (simulated)
    if (analysisTypes.includes('bugs') || analysisTypes.includes('general')) {
      // Check for common issues
      if (code.includes('any')) {
        result.issues.push({
          type: 'type-safety',
          message: 'Usage of "any" type detected',
          severity: 'warning',
          suggestion: 'Consider using a more specific type',
        });
      }

      if (code.includes('console.log')) {
        result.issues.push({
          type: 'debugging',
          message: 'Console.log statements found',
          severity: 'info',
          suggestion: 'Remove or replace with proper logging',
        });
      }

      // Simulated issue based on complexity
      if (result.metrics.complexity > 10) {
        result.issues.push({
          type: 'complexity',
          message: 'High cyclomatic complexity detected',
          severity: 'warning',
          suggestion: 'Consider breaking down into smaller functions',
        });
      }
    }

    // Suggestions
    result.suggestions.push(
      {
        description: 'Add type annotations for better type safety',
        priority: 'medium',
        impact: 'Improves code maintainability and catches errors early',
      },
      {
        description: 'Consider adding unit tests',
        priority: 'high',
        impact: 'Increases code reliability and enables safe refactoring',
      }
    );

    // Adjust quality based on findings
    result.qualityScore = Math.max(0.1, 1 - (result.issues.length * 0.1));
    if (result.metrics.complexity > 15) result.qualityScore -= 0.1;

    return result;
  }

  private estimateComplexity(code: string): number {
    // Simple cyclomatic complexity estimation
    const controlFlow = (code.match(/if|else|for|while|switch|case|catch/g) || []).length;
    const functions = this.countFunctions(code);
    return Math.max(1, controlFlow + functions);
  }

  private countFunctions(code: string): number {
    return (code.match(/function\s+\w+|const\s+\w+\s*=\s*(async\s*)?\(|=>\s*{/g) || []).length;
  }

  private countClasses(code: string): number {
    return (code.match(/class\s+\w+/g) || []).length;
  }

  private calculateQuality(result: CodeAnalysisResult): number {
    return result.qualityScore;
  }

  private calculateConfidence(result: CodeAnalysisResult): number {
    // Higher confidence if more patterns and metrics detected
    let confidence = 0.7;
    if (result.patterns.length > 0) confidence += 0.1;
    if (result.metrics.linesOfCode > 0) confidence += 0.1;
    if (result.issues.length > 0) confidence += 0.05;
    return Math.min(confidence, 0.95);
  }

  private updateStats(
    success: boolean,
    executionTimeMs: number,
    quality: number,
    confidence: number,
    tokens: number
  ): void {
    const n = this.stats.totalExecutions;
    this.stats.totalExecutions++;

    if (success) {
      this.stats.successfulExecutions++;
    } else {
      this.stats.errorCount++;
    }

    this.stats.avgExecutionTimeMs = (this.stats.avgExecutionTimeMs * n + executionTimeMs) / (n + 1);
    this.stats.avgQuality = (this.stats.avgQuality * n + quality) / (n + 1);
    this.stats.avgConfidence = (this.stats.avgConfidence * n + confidence) / (n + 1);
    this.stats.totalTokens += tokens;
    this.stats.errorRate = this.stats.errorCount / this.stats.totalExecutions;
  }

  getStatistics(): CapabilityStatistics {
    return { ...this.stats };
  }

  resetStatistics(): void {
    this.stats = {
      totalExecutions: 0,
      successfulExecutions: 0,
      avgExecutionTimeMs: 0,
      avgQuality: 0,
      avgConfidence: 0,
      totalTokens: 0,
      errorCount: 0,
      errorRate: 0,
    };
  }

  healthCheck(): { healthy: boolean; issues: string[]; lastCheck: Date } {
    return {
      healthy: true,
      issues: [],
      lastCheck: new Date(),
    };
  }
}

// ============================================
// SINGLETON EXPORT
// ============================================

let instance: CodeAnalysisCapability | null = null;

export function getCodeAnalysisCapability(): CodeAnalysisCapability {
  if (!instance) {
    instance = new CodeAnalysisCapability();
  }
  return instance;
}

export function createCodeAnalysisCapability(): CodeAnalysisCapability {
  return new CodeAnalysisCapability();
}

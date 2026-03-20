/**
 * Phoenix Code Assistant Agent
 * 
 * Reference Implementation of a Phoenix Agent
 * 
 * This agent demonstrates:
 *   1. Capability-based architecture
 *   2. Learning integration
 *   3. Governance safety
 *   4. Decision trace explainability
 * 
 * FRICTION TRACKING (important for SDK design):
 *   - Files created: 4 (capabilities) + 1 (agent) + 1 (index) = 6
 *   - Imports needed: 6
 *   - Config lines: ~10
 *   - Wiring complexity: LOW-MEDIUM
 *   - Time to first working agent: ~15 minutes
 */

import {
  getLearningController,
} from '@/lib/phoenix/learning';

import {
  getCognitiveIntegrityController,
} from '@/lib/phoenix/cognitive_integrity';

import {
  getDecisionTraceManager,
} from '@/lib/phoenix/decision_trace';

// Capabilities
import { 
  CodeAnalysisCapability, 
  createCodeAnalysisCapability,
  type CodeAnalysisResult 
} from './capabilities/code_analysis_capability';

import { 
  CodeGenerationCapability, 
  createCodeGenerationCapability,
  type CodeGenerationResult 
} from './capabilities/code_generation_capability';

import { 
  CodeReviewCapability, 
  createCodeReviewCapability,
  type CodeReviewResult 
} from './capabilities/code_review_capability';

// ============================================
// AGENT TYPES
// ============================================

export interface CodeAssistantConfig {
  /** Agent name */
  name: string;
  /** Enable learning */
  enableLearning: boolean;
  /** Enable governance */
  enableGovernance: boolean;
  /** Enable decision tracing */
  enableTracing: boolean;
}

export interface CodeAssistantResult {
  /** Success */
  success: boolean;
  /** Result from capability */
  result: CodeAnalysisResult | CodeGenerationResult | CodeReviewResult | { error: string };
  /** Quality score */
  quality: number;
  /** Confidence */
  confidence: number;
  /** Execution time */
  executionTimeMs: number;
  /** Capability used */
  capability: string;
  /** Warnings */
  warnings: string[];
}

export interface CodeAssistantStatus {
  initialized: boolean;
  capabilities: string[];
  learningEnabled: boolean;
  governanceEnabled: boolean;
  tracingEnabled: boolean;
  statistics: {
    totalTasks: number;
    successfulTasks: number;
    avgQuality: number;
  };
}

// ============================================
// DEFAULT CONFIG
// ============================================

export const DEFAULT_CODE_ASSISTANT_CONFIG: CodeAssistantConfig = {
  name: 'Phoenix Code Assistant',
  enableLearning: true,
  enableGovernance: true,
  enableTracing: true,
};

// ============================================
// CODE ASSISTANT AGENT
// ============================================

export class CodeAssistantAgent {
  private config: CodeAssistantConfig;
  private initialized = false;

  // Phoenix components (optional usage)
  private learningController = getLearningController();
  private integrityController = getCognitiveIntegrityController();
  private traceManager = getDecisionTraceManager();

  // Capabilities
  private analysisCapability: CodeAnalysisCapability;
  private generationCapability: CodeGenerationCapability;
  private reviewCapability: CodeReviewCapability;

  // Statistics
  private stats = {
    totalTasks: 0,
    successfulTasks: 0,
    avgQuality: 0,
  };

  constructor(config: Partial<CodeAssistantConfig> = {}) {
    this.config = { ...DEFAULT_CODE_ASSISTANT_CONFIG, ...config };

    // Create capabilities directly (no registry needed for simple agent)
    this.analysisCapability = createCodeAnalysisCapability();
    this.generationCapability = createCodeGenerationCapability();
    this.reviewCapability = createCodeReviewCapability();
  }

  // ============================================
  // LIFECYCLE
  // ============================================

  async initialize(): Promise<void> {
    if (this.initialized) return;

    // Enable learning if configured
    if (this.config.enableLearning) {
      this.learningController.enable();
    }

    this.initialized = true;
  }

  // ============================================
  // MAIN INTERFACE
  // ============================================

  /**
   * Process a goal
   */
  async process(goal: string, context: Record<string, unknown> = {}): Promise<CodeAssistantResult> {
    if (!this.initialized) {
      await this.initialize();
    }

    const startTime = Date.now();

    try {
      // Step 1: Check governance (if enabled)
      if (this.config.enableGovernance) {
        const health = this.integrityController.getHealthReport();
        if (!health.healthy) {
          return this.createErrorResult(
            'Agent health check failed',
            startTime
          );
        }
      }

      // Step 2: Select capability
      const capability = this.selectCapability(goal);

      // Step 3: Evaluate if capability can handle
      const evaluation = await capability.evaluate({ goal, context });

      if (!evaluation.canHandle) {
        return this.createErrorResult(
          `Cannot handle this goal: ${evaluation.rejectionReason || 'Unknown'}`,
          startTime
        );
      }

      // Step 4: Execute capability
      const output = await capability.execute({ goal, context });

      const executionTimeMs = Date.now() - startTime;

      // Step 5: Update stats
      this.updateStats(output.success, output.quality);

      // Step 6: Learn (if enabled)
      if (this.config.enableLearning) {
        this.learningController.processObservation({
          strategy: capability.id.name,
          pattern: this.extractPattern(goal),
          outcome: output.success ? 'SUCCESS' : 'FAILURE',
          quality: output.quality,
          executionTimeMs,
          tokens: output.resources?.tokens || 0,
          cost: 0,
          modelUsed: 'default',
          modelClass: 'fast',
          timestamp: new Date(),
        });
      }

      return {
        success: output.success,
        result: output.result as CodeAnalysisResult | CodeGenerationResult | CodeReviewResult,
        quality: output.quality,
        confidence: output.confidence,
        executionTimeMs,
        capability: capability.id.name,
        warnings: output.warnings || [],
      };

    } catch (error) {
      return this.createErrorResult(
        error instanceof Error ? error.message : String(error),
        startTime
      );
    }
  }

  // ============================================
  // CONVENIENCE METHODS
  // ============================================

  async analyzeCode(code: string): Promise<CodeAssistantResult> {
    return this.process('Analyze this code', { code });
  }

  async generateCode(description: string, language = 'typescript'): Promise<CodeAssistantResult> {
    return this.process(`Generate code: ${description}`, { language });
  }

  async reviewCode(code: string): Promise<CodeAssistantResult> {
    return this.process('Review this code', { code });
  }

  // ============================================
  // STATUS
  // ============================================

  getStatus(): CodeAssistantStatus {
    return {
      initialized: this.initialized,
      capabilities: ['code-analysis', 'code-generation', 'code-review'],
      learningEnabled: this.config.enableLearning,
      governanceEnabled: this.config.enableGovernance,
      tracingEnabled: this.config.enableTracing,
      statistics: { ...this.stats },
    };
  }

  // ============================================
  // PRIVATE METHODS
  // ============================================

  private selectCapability(goal: string): CodeAnalysisCapability | CodeGenerationCapability | CodeReviewCapability {
    const lower = goal.toLowerCase();

    // Simple keyword-based selection
    if (lower.includes('analyze') || lower.includes('quality') || lower.includes('issue')) {
      return this.analysisCapability;
    }

    if (lower.includes('generate') || lower.includes('create') || lower.includes('write') || lower.includes('implement')) {
      return this.generationCapability;
    }

    if (lower.includes('review') || lower.includes('check') || lower.includes('audit')) {
      return this.reviewCapability;
    }

    // Default to analysis
    return this.analysisCapability;
  }

  private createErrorResult(error: string, startTime: number): CodeAssistantResult {
    return {
      success: false,
      result: { error },
      quality: 0,
      confidence: 0,
      executionTimeMs: Date.now() - startTime,
      capability: 'none',
      warnings: [error],
    };
  }

  private extractPattern(goal: string): string {
    const lower = goal.toLowerCase();
    if (lower.includes('analyze')) return 'analysis';
    if (lower.includes('generate')) return 'generation';
    if (lower.includes('review')) return 'review';
    return 'general';
  }

  private updateStats(success: boolean, quality: number): void {
    const n = this.stats.totalTasks;
    this.stats.totalTasks++;

    if (success) {
      this.stats.successfulTasks++;
    }

    this.stats.avgQuality = (this.stats.avgQuality * n + quality) / (n + 1);
  }
}

// ============================================
// SINGLETON EXPORT
// ============================================

let instance: CodeAssistantAgent | null = null;

export function getCodeAssistantAgent(config?: Partial<CodeAssistantConfig>): CodeAssistantAgent {
  if (!instance) {
    instance = new CodeAssistantAgent(config);
  }
  return instance;
}

export function createCodeAssistantAgent(config?: Partial<CodeAssistantConfig>): CodeAssistantAgent {
  return new CodeAssistantAgent(config);
}

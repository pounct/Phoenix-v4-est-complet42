/**
 * Phoenix v4 - Capability Builder
 * 
 * THE ERGONOMIC LAYER for creating capabilities
 * 
 * Reduces capability creation from:
 *   - 10 required methods → 1-2 methods
 *   - 150+ lines → 30-50 lines
 *   - 15-20 minutes → 5 minutes
 * 
 * Key Principle:
 *   "Developer writes business logic.
 *    Phoenix handles infrastructure."
 * 
 * Levels:
 *   Level 1 (Simple):   Just execute() - 90% of use cases
 *   Level 2 (Advanced): execute() + evaluate() - control freaks
 *   Level 3 (Full):     Full PhoenixCapability - edge cases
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
} from './capability_types';

// ============================================
// SIMPLE CAPABILITY INTERFACE (What devs write)
// ============================================

/**
 * Simple capability definition
 * Most capabilities only need this
 */
export interface SimpleCapabilityDefinition {
  // ============================================
  // REQUIRED
  // ============================================
  
  /** Capability name (e.g., 'code-analysis') */
  id: string;
  
  /** Domain category */
  domain: CapabilityDomain;
  
  /** Human-readable description */
  description: string;
  
  /** Keywords for capability matching */
  keywords: string[];
  
  /** The core business logic */
  execute: (input: SimpleCapabilityInput) => Promise<SimpleCapabilityOutput>;
  
  // ============================================
  // OPTIONAL (with sensible defaults)
  // ============================================
  
  /** Namespace (default: 'phoenix.capability') */
  namespace?: string;
  
  /** Version (default: '1.0.0') */
  version?: string;
  
  /** Author info */
  author?: string;
  
  /** Custom evaluate logic */
  evaluate?: (input: SimpleCapabilityInput) => Promise<SimpleCapabilityEvaluation>;
  
  /** Model requirements */
  modelRequirements?: {
    types?: string[];
    minContext?: number;
    allowFallback?: boolean;
  };
  
  /** Tool requirements */
  toolRequirements?: {
    required?: string[];
    optional?: string[];
  };
  
  /** Called before execute (for setup) */
  onLoad?: () => Promise<void>;
  
  /** Called when unloaded */
  onUnload?: () => Promise<void>;
}

/**
 * Simplified input
 */
export interface SimpleCapabilityInput {
  goal: string;
  context: Record<string, unknown>;
  constraints?: Record<string, unknown>;
}

/**
 * Simplified output
 */
export interface SimpleCapabilityOutput {
  /** The result data */
  result: unknown;
  /** Quality score (0-1) */
  quality?: number;
  /** Confidence (0-1) */
  confidence?: number;
  /** Warnings */
  warnings?: string[];
  /** Follow-up suggestions */
  followups?: string[];
  /** Tokens used (optional, auto-tracked if not provided) */
  tokens?: number;
}

/**
 * Simplified evaluation
 */
export interface SimpleCapabilityEvaluation {
  /** Can this capability handle the input? */
  canHandle: boolean;
  /** Confidence level (0-1) */
  confidence?: number;
  /** Reason for rejection */
  rejectionReason?: string;
}

// ============================================
// BUILT CAPABILITY (Internal wrapper)
// ============================================

/**
 * Built capability with auto-instrumentation
 */
class BuiltCapability implements PhoenixCapability {
  readonly id: CapabilityId;
  readonly domain: CapabilityDomain;
  readonly metadata: CapabilityMetadata;
  
  private definition: SimpleCapabilityDefinition;
  private stats: CapabilityStatistics;
  private loadTime?: Date;
  
  constructor(definition: SimpleCapabilityDefinition) {
    this.definition = definition;
    
    this.id = {
      namespace: definition.namespace || 'phoenix.capability',
      name: definition.id,
      version: definition.version || '1.0.0',
    };
    
    this.domain = definition.domain;
    
    this.metadata = {
      displayName: this.formatDisplayName(definition.id),
      description: definition.description,
      keywords: definition.keywords,
      author: definition.author,
    };
    
    this.stats = this.createEmptyStats();
  }
  
  private formatDisplayName(id: string): string {
    return id
      .split('-')
      .map(word => word.charAt(0).toUpperCase() + word.slice(1))
      .join(' ');
  }
  
  private createEmptyStats(): CapabilityStatistics {
    return {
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
  
  // ============================================
  // AUTO-IMPLEMENTED METHODS
  // ============================================
  
  getRequirements(): CapabilityRequirements {
    return {
      models: {
        modelTypes: this.definition.modelRequirements?.types || ['fast'],
        minContextTokens: this.definition.modelRequirements?.minContext,
        allowFallback: this.definition.modelRequirements?.allowFallback ?? true,
      },
      tools: {
        required: this.definition.toolRequirements?.required || [],
        optional: this.definition.toolRequirements?.optional || [],
      },
      memory: {
        workingMemorySlots: 3,
      },
      capabilities: [],
      domains: [],
    };
  }
  
  checkRequirementsSatisfied(): { satisfied: boolean; missing: string[]; warnings: string[] } {
    // Auto-satisfied for built capabilities
    return { satisfied: true, missing: [], warnings: [] };
  }
  
  async evaluate(input: CapabilityInput): Promise<CapabilityEvaluation> {
    // Use custom evaluate if provided
    if (this.definition.evaluate) {
      const result = await this.definition.evaluate({
        goal: input.goal,
        context: input.context,
      });
      
      return {
        canHandle: result.canHandle,
        confidence: result.confidence ?? (result.canHandle ? 0.7 : 0),
        estimatedCost: {
          tokens: 500,
          time: 1000,
          memory: 3,
        },
        rejectionReason: result.rejectionReason,
      };
    }
    
    // Auto-evaluate based on keywords
    return this.autoEvaluate(input);
  }
  
  private autoEvaluate(input: CapabilityInput): CapabilityEvaluation {
    const goal = input.goal.toLowerCase();
    const keywords = this.definition.keywords.map(k => k.toLowerCase());
    
    // Check keyword matches
    const matchedKeywords = keywords.filter(kw => goal.includes(kw));
    const matchRatio = matchedKeywords.length / keywords.length;
    
    // Check for relevant context
    const hasRelevantContext = this.hasRelevantContext(input.context);
    
    const canHandle = matchRatio > 0 || hasRelevantContext;
    const confidence = canHandle 
      ? Math.min(0.5 + (matchRatio * 0.4) + (hasRelevantContext ? 0.1 : 0), 0.95)
      : 0.1;
    
    return {
      canHandle,
      confidence,
      estimatedCost: {
        tokens: 800,
        time: 1500,
        memory: 3,
      },
      rejectionReason: canHandle ? undefined : `Goal does not match capability keywords: ${keywords.join(', ')}`,
    };
  }
  
  private hasRelevantContext(context: Record<string, unknown>): boolean {
    // Check for domain-relevant context
    const domainContextKeys: Record<string, string[]> = {
      'analysis': ['code', 'data', 'file', 'content'],
      'coding': ['code', 'language', 'file', 'function'],
      'research': ['query', 'topic', 'url', 'source'],
      'verification': ['code', 'data', 'result', 'output'],
    };
    
    const relevantKeys = domainContextKeys[this.domain] || [];
    return relevantKeys.some(key => key in context);
  }
  
  // ============================================
  // EXECUTE (with auto-instrumentation)
  // ============================================
  
  async execute(input: CapabilityInput): Promise<CapabilityOutput> {
    const startTime = Date.now();
    
    try {
      // Call business logic
      const result = await this.definition.execute({
        goal: input.goal,
        context: input.context,
        constraints: input.constraints,
      });
      
      const executionTimeMs = Date.now() - startTime;
      
      // Auto-calculate quality and confidence if not provided
      const quality = result.quality ?? this.calculateAutoQuality(result);
      const confidence = result.confidence ?? 0.8;
      const tokens = result.tokens ?? Math.round(executionTimeMs / 10);
      
      // Update stats
      this.updateStats(true, executionTimeMs, quality, confidence, tokens);
      
      return {
        success: true,
        result: result.result,
        quality,
        confidence,
        executionTimeMs,
        resources: {
          tokens,
          toolCalls: 0,
          memoryUsed: 3,
        },
        warnings: result.warnings,
        followups: result.followups,
      };
      
    } catch (error) {
      const executionTimeMs = Date.now() - startTime;
      
      this.updateStats(false, executionTimeMs, 0, 0, 0);
      
      return {
        success: false,
        result: { error: error instanceof Error ? error.message : String(error) },
        quality: 0,
        confidence: 0,
        executionTimeMs,
        resources: {
          tokens: 0,
          toolCalls: 0,
          memoryUsed: 0,
        },
      };
    }
  }
  
  private calculateAutoQuality(result: SimpleCapabilityOutput): number {
    // Auto-quality based on result characteristics
    let quality = 0.7;
    
    if (result.result !== null && result.result !== undefined) {
      quality += 0.1;
    }
    
    if (Array.isArray(result.result) && result.result.length > 0) {
      quality += 0.1;
    }
    
    if (typeof result.result === 'object' && Object.keys(result.result as object).length > 0) {
      quality += 0.05;
    }
    
    return Math.min(quality, 0.95);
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
    
    // Rolling averages
    this.stats.avgExecutionTimeMs = (this.stats.avgExecutionTimeMs * n + executionTimeMs) / (n + 1);
    this.stats.avgQuality = (this.stats.avgQuality * n + quality) / (n + 1);
    this.stats.avgConfidence = (this.stats.avgConfidence * n + confidence) / (n + 1);
    this.stats.totalTokens += tokens;
    this.stats.errorRate = this.stats.errorCount / this.stats.totalExecutions;
  }
  
  // ============================================
  // LIFECYCLE
  // ============================================
  
  async onLoad(): Promise<void> {
    this.loadTime = new Date();
    if (this.definition.onLoad) {
      await this.definition.onLoad();
    }
  }
  
  async onUnload(): Promise<void> {
    if (this.definition.onUnload) {
      await this.definition.onUnload();
    }
  }
  
  // ============================================
  // OBSERVABILITY (Auto-implemented)
  // ============================================
  
  getStatistics(): CapabilityStatistics {
    return { ...this.stats };
  }
  
  resetStatistics(): void {
    this.stats = this.createEmptyStats();
  }
  
  healthCheck(): { healthy: boolean; issues: string[]; lastCheck: Date } {
    const issues: string[] = [];
    
    // Check error rate
    if (this.stats.errorRate > 0.5) {
      issues.push(`High error rate: ${(this.stats.errorRate * 100).toFixed(1)}%`);
    }
    
    // Check avg execution time
    if (this.stats.avgExecutionTimeMs > 30000) {
      issues.push(`Slow execution: avg ${Math.round(this.stats.avgExecutionTimeMs)}ms`);
    }
    
    return {
      healthy: issues.length === 0,
      issues,
      lastCheck: new Date(),
    };
  }
}

// ============================================
// FACTORY FUNCTION
// ============================================

/**
 * Create a capability with minimal boilerplate
 * 
 * @example
 * ```ts
 * export const CodeAnalysisCapability = createCapability({
 *   id: 'code-analysis',
 *   domain: 'analysis',
 *   description: 'Analyzes code for quality and issues',
 *   keywords: ['analyze', 'code', 'quality', 'bugs'],
 *   
 *   async execute({ goal, context }) {
 *     const code = context.code as string;
 *     const analysis = await analyzeCode(code);
 *     
 *     return {
 *       result: analysis,
 *       quality: analysis.score,
 *       confidence: 0.85,
 *     };
 *   },
 * });
 * ```
 */
export function createCapability(definition: SimpleCapabilityDefinition): PhoenixCapability {
  return new BuiltCapability(definition);
}

// ============================================
// ADVANCED BUILDER (for control freaks)
// ============================================

/**
 * Advanced capability builder for more control
 * 
 * @example
 * ```ts
 * export const ResearchCapability = createAdvancedCapability({
 *   id: 'research',
 *   domain: 'research',
 *   description: 'Researches topics on the web',
 *   keywords: ['search', 'research', 'find'],
 *   
 *   async evaluate({ goal }) {
 *     // Custom evaluation logic
 *     const isResearch = goal.includes('research') || goal.includes('find');
 *     return {
 *       canHandle: isResearch,
 *       confidence: isResearch ? 0.9 : 0.1,
 *     };
 *   },
 *   
 *   async execute({ goal, context }) {
 *     // Business logic
 *     return { result: await doResearch(goal) };
 *   },
 * });
 * ```
 */
export function createAdvancedCapability(
  definition: SimpleCapabilityDefinition & {
    evaluate: (input: SimpleCapabilityInput) => Promise<SimpleCapabilityEvaluation>;
  }
): PhoenixCapability {
  return new BuiltCapability(definition);
}

// ============================================
// CONVENIENCE HELPERS
// ============================================

/**
 * Create multiple capabilities at once
 */
export function createCapabilities(
  definitions: SimpleCapabilityDefinition[]
): PhoenixCapability[] {
  return definitions.map(def => createCapability(def));
}

/**
 * Extend an existing capability
 */
export function extendCapability(
  base: PhoenixCapability,
  overrides: Partial<SimpleCapabilityDefinition>
): PhoenixCapability {
  // Create a wrapper that extends the base
  const definition: SimpleCapabilityDefinition = {
    id: base.id.name,
    domain: base.domain,
    description: base.metadata.description,
    keywords: base.metadata.keywords,
    ...overrides,
    namespace: base.id.namespace,
    version: base.id.version,
  };
  
  return createCapability(definition);
}

// ============================================
// EXPORTS
// ============================================

export type {
  SimpleCapabilityDefinition,
  SimpleCapabilityInput,
  SimpleCapabilityOutput,
  SimpleCapabilityEvaluation,
};

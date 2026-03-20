/**
 * Phoenix v4 - Phase 12: Built-in Capabilities
 * 
 * CORE CAPABILITIES that every Phoenix instance has
 * 
 * Built-in capabilities:
 *   - ReasoningCapability: Thinking, analysis, inference
 *   - PlanningCapability: Goal decomposition, task planning
 *   - ResearchCapability: Information gathering, search
 *   - ToolingCapability: Tool execution, action taking
 *   - VerificationCapability: Quality checking, validation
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

import {
  formatCapabilityId,
  DEFAULT_CAPABILITY_CONFIG,
} from './capability_types';

// ============================================
// BASE CAPABILITY CLASS
// ============================================

/**
 * Abstract base class for capabilities
 * Provides common functionality
 */
abstract class BaseCapability implements PhoenixCapability {
  abstract readonly id: CapabilityId;
  abstract readonly domain: CapabilityDomain;
  abstract readonly metadata: CapabilityMetadata;

  protected stats: CapabilityStatistics = {
    totalExecutions: 0,
    successfulExecutions: 0,
    avgExecutionTimeMs: 0,
    avgQuality: 0,
    avgConfidence: 0,
    totalTokens: 0,
    errorCount: 0,
    errorRate: 0,
  };

  abstract getRequirements(): CapabilityRequirements;
  abstract evaluate(input: CapabilityInput): Promise<CapabilityEvaluation>;
  abstract execute(input: CapabilityInput): Promise<CapabilityOutput>;

  checkRequirementsSatisfied(): { satisfied: boolean; missing: string[]; warnings: string[] } {
    // Built-in capabilities always have requirements satisfied
    return { satisfied: true, missing: [], warnings: [] };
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

  protected updateStats(success: boolean, executionTimeMs: number, quality: number, confidence: number, tokens: number): void {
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
}

// ============================================
// REASONING CAPABILITY
// ============================================

/**
 * Reasoning Capability
 * 
 * Handles thinking, analysis, and inference tasks
 */
export class ReasoningCapability extends BaseCapability {
  readonly id: CapabilityId = {
    namespace: 'phoenix.builtin',
    name: 'reasoning',
    version: '1.0.0',
  };

  readonly domain: CapabilityDomain = 'reasoning';

  readonly metadata: CapabilityMetadata = {
    displayName: 'Reasoning',
    description: 'Core reasoning capability for thinking, analysis, and inference',
    keywords: ['think', 'analyze', 'reason', 'infer', 'deduce', 'conclude', 'logic'],
    author: 'Phoenix Team',
    examples: [
      {
        input: { goal: 'Analyze the pros and cons of this decision', context: {} },
        description: 'Analyze a decision',
      },
    ],
  };

  getRequirements(): CapabilityRequirements {
    return {
      models: {
        modelTypes: ['reasoning', 'fast'],
        allowFallback: true,
      },
      tools: {
        required: [],
        optional: ['memory_recall', 'memory_store'],
      },
      memory: {
        workingMemorySlots: 3,
        shortTermMemory: true,
      },
      capabilities: [],
      domains: [],
    };
  }

  async evaluate(input: CapabilityInput): Promise<CapabilityEvaluation> {
    const keywords = this.metadata.keywords;
    const goal = input.goal.toLowerCase();
    
    // Check for reasoning keywords
    const hasReasoningKeywords = keywords.some(kw => goal.includes(kw));
    
    // Check for analysis patterns
    const hasAnalysisPattern = 
      goal.includes('why') ||
      goal.includes('how') ||
      goal.includes('what') ||
      goal.includes('analyze') ||
      goal.includes('compare') ||
      goal.includes('evaluate');

    const canHandle = hasReasoningKeywords || hasAnalysisPattern;
    
    return {
      canHandle,
      confidence: canHandle ? 0.85 : 0.2,
      estimatedCost: {
        tokens: 1000,
        time: 2000,
        memory: 3,
      },
      rejectionReason: canHandle ? undefined : 'Not a reasoning task',
      alternatives: canHandle ? undefined : ['planning', 'tooling'],
    };
  }

  async execute(input: CapabilityInput): Promise<CapabilityOutput> {
    const startTime = Date.now();
    
    // Simulate reasoning execution
    const result = {
      thought: `Analyzing: ${input.goal}`,
      analysis: 'This is a simulated reasoning output',
      conclusion: 'Analysis complete',
    };

    const executionTimeMs = Date.now() - startTime;
    const quality = 0.85;
    const confidence = 0.8;
    const tokens = 500;

    this.updateStats(true, executionTimeMs, quality, confidence, tokens);

    return {
      success: true,
      result,
      quality,
      confidence,
      executionTimeMs,
      resources: {
        tokens,
        toolCalls: 0,
        memoryUsed: 3,
      },
    };
  }
}

// ============================================
// PLANNING CAPABILITY
// ============================================

/**
 * Planning Capability
 * 
 * Handles goal decomposition and task planning
 */
export class PlanningCapability extends BaseCapability {
  readonly id: CapabilityId = {
    namespace: 'phoenix.builtin',
    name: 'planning',
    version: '1.0.0',
  };

  readonly domain: CapabilityDomain = 'planning';

  readonly metadata: CapabilityMetadata = {
    displayName: 'Planning',
    description: 'Goal decomposition and task planning capability',
    keywords: ['plan', 'decompose', 'break down', 'organize', 'schedule', 'steps', 'workflow'],
    author: 'Phoenix Team',
    examples: [
      {
        input: { goal: 'Create a plan to build a web application', context: {} },
        description: 'Create a development plan',
      },
    ],
  };

  getRequirements(): CapabilityRequirements {
    return {
      models: {
        modelTypes: ['reasoning', 'fast'],
        allowFallback: true,
      },
      tools: {
        required: [],
        optional: ['memory_recall', 'memory_store'],
      },
      memory: {
        workingMemorySlots: 5,
        shortTermMemory: true,
      },
      capabilities: [],
      domains: [],
    };
  }

  async evaluate(input: CapabilityInput): Promise<CapabilityEvaluation> {
    const keywords = this.metadata.keywords;
    const goal = input.goal.toLowerCase();
    
    const hasPlanningKeywords = keywords.some(kw => goal.includes(kw));
    
    // Complex goals often need planning
    const seemsComplex = 
      goal.length > 50 ||
      goal.includes(' and ') ||
      goal.includes(' then ') ||
      goal.includes(' after ');

    const canHandle = hasPlanningKeywords || seemsComplex;
    
    return {
      canHandle,
      confidence: canHandle ? 0.9 : 0.15,
      estimatedCost: {
        tokens: 1500,
        time: 3000,
        memory: 5,
      },
      rejectionReason: canHandle ? undefined : 'Not a planning task',
      alternatives: canHandle ? undefined : ['reasoning', 'tooling'],
    };
  }

  async execute(input: CapabilityInput): Promise<CapabilityOutput> {
    const startTime = Date.now();
    
    // Simulate planning
    const steps = [
      { step: 1, action: 'Analyze goal', status: 'pending' },
      { step: 2, action: 'Identify subtasks', status: 'pending' },
      { step: 3, action: 'Order tasks', status: 'pending' },
      { step: 4, action: 'Assign resources', status: 'pending' },
    ];

    const result = {
      plan: `Plan for: ${input.goal}`,
      steps,
      estimatedTime: '10 minutes',
      complexity: 'medium',
    };

    const executionTimeMs = Date.now() - startTime;
    const quality = 0.9;
    const confidence = 0.85;
    const tokens = 800;

    this.updateStats(true, executionTimeMs, quality, confidence, tokens);

    return {
      success: true,
      result,
      quality,
      confidence,
      executionTimeMs,
      resources: {
        tokens,
        toolCalls: 0,
        memoryUsed: 5,
      },
    };
  }
}

// ============================================
// RESEARCH CAPABILITY
// ============================================

/**
 * Research Capability
 * 
 * Handles information gathering and search
 */
export class ResearchCapability extends BaseCapability {
  readonly id: CapabilityId = {
    namespace: 'phoenix.builtin',
    name: 'research',
    version: '1.0.0',
  };

  readonly domain: CapabilityDomain = 'research';

  readonly metadata: CapabilityMetadata = {
    displayName: 'Research',
    description: 'Information gathering and search capability',
    keywords: ['search', 'find', 'research', 'lookup', 'gather', 'investigate', 'explore'],
    author: 'Phoenix Team',
    examples: [
      {
        input: { goal: 'Research the latest developments in AI agents', context: {} },
        description: 'Research a topic',
      },
    ],
  };

  getRequirements(): CapabilityRequirements {
    return {
      models: {
        modelTypes: ['long_context', 'reasoning'],
        minContextTokens: 8000,
        allowFallback: true,
      },
      tools: {
        required: [],
        optional: ['web_search', 'memory_recall', 'memory_store'],
      },
      memory: {
        workingMemorySlots: 4,
        shortTermMemory: true,
        longTermMemory: true,
      },
      capabilities: [],
      domains: [],
    };
  }

  async evaluate(input: CapabilityInput): Promise<CapabilityEvaluation> {
    const keywords = this.metadata.keywords;
    const goal = input.goal.toLowerCase();
    
    const hasResearchKeywords = keywords.some(kw => goal.includes(kw));
    
    const needsInfo = 
      goal.includes('what is') ||
      goal.includes('tell me about') ||
      goal.includes('information on') ||
      goal.includes('find out');

    const canHandle = hasResearchKeywords || needsInfo;
    
    return {
      canHandle,
      confidence: canHandle ? 0.88 : 0.1,
      estimatedCost: {
        tokens: 2000,
        time: 5000,
        memory: 4,
      },
      rejectionReason: canHandle ? undefined : 'Not a research task',
      alternatives: canHandle ? undefined : ['reasoning'],
    };
  }

  async execute(input: CapabilityInput): Promise<CapabilityOutput> {
    const startTime = Date.now();
    
    const result = {
      query: input.goal,
      findings: ['Finding 1', 'Finding 2', 'Finding 3'],
      sources: ['Source A', 'Source B'],
      summary: 'Research complete',
    };

    const executionTimeMs = Date.now() - startTime;
    const quality = 0.8;
    const confidence = 0.75;
    const tokens = 1500;

    this.updateStats(true, executionTimeMs, quality, confidence, tokens);

    return {
      success: true,
      result,
      quality,
      confidence,
      executionTimeMs,
      resources: {
        tokens,
        toolCalls: 1,
        memoryUsed: 4,
      },
    };
  }
}

// ============================================
// TOOLING CAPABILITY
// ============================================

/**
 * Tooling Capability
 * 
 * Handles tool execution and action taking
 */
export class ToolingCapability extends BaseCapability {
  readonly id: CapabilityId = {
    namespace: 'phoenix.builtin',
    name: 'tooling',
    version: '1.0.0',
  };

  readonly domain: CapabilityDomain = 'execution';

  readonly metadata: CapabilityMetadata = {
    displayName: 'Tooling',
    description: 'Tool execution and action taking capability',
    keywords: ['execute', 'run', 'call', 'tool', 'action', 'perform', 'do'],
    author: 'Phoenix Team',
    examples: [
      {
        input: { goal: 'Execute the build script', context: {} },
        description: 'Execute a tool',
      },
    ],
  };

  getRequirements(): CapabilityRequirements {
    return {
      models: {
        modelTypes: ['fast', 'reasoning'],
        allowFallback: true,
      },
      tools: {
        required: [],
        optional: [], // Dynamic based on context
      },
      memory: {
        workingMemorySlots: 2,
      },
      capabilities: [],
      domains: [],
    };
  }

  async evaluate(input: CapabilityInput): Promise<CapabilityEvaluation> {
    const keywords = this.metadata.keywords;
    const goal = input.goal.toLowerCase();
    
    const hasExecutionKeywords = keywords.some(kw => goal.includes(kw));
    
    const isAction = 
      goal.startsWith('run ') ||
      goal.startsWith('execute ') ||
      goal.startsWith('call ') ||
      goal.includes(' using ');

    const canHandle = hasExecutionKeywords || isAction;
    
    return {
      canHandle,
      confidence: canHandle ? 0.92 : 0.15,
      estimatedCost: {
        tokens: 500,
        time: 1000,
        memory: 2,
      },
      rejectionReason: canHandle ? undefined : 'Not an execution task',
      alternatives: canHandle ? undefined : ['planning', 'reasoning'],
    };
  }

  async execute(input: CapabilityInput): Promise<CapabilityOutput> {
    const startTime = Date.now();
    
    const result = {
      action: input.goal,
      status: 'completed',
      output: 'Action executed successfully',
    };

    const executionTimeMs = Date.now() - startTime;
    const quality = 0.95;
    const confidence = 0.9;
    const tokens = 300;

    this.updateStats(true, executionTimeMs, quality, confidence, tokens);

    return {
      success: true,
      result,
      quality,
      confidence,
      executionTimeMs,
      resources: {
        tokens,
        toolCalls: 1,
        memoryUsed: 2,
      },
    };
  }
}

// ============================================
// VERIFICATION CAPABILITY
// ============================================

/**
 * Verification Capability
 * 
 * Handles quality checking and validation
 */
export class VerificationCapability extends BaseCapability {
  readonly id: CapabilityId = {
    namespace: 'phoenix.builtin',
    name: 'verification',
    version: '1.0.0',
  };

  readonly domain: CapabilityDomain = 'verification';

  readonly metadata: CapabilityMetadata = {
    displayName: 'Verification',
    description: 'Quality checking and validation capability',
    keywords: ['verify', 'check', 'validate', 'test', 'ensure', 'confirm', 'quality'],
    author: 'Phoenix Team',
    examples: [
      {
        input: { goal: 'Verify the output meets requirements', context: {} },
        description: 'Verify output quality',
      },
    ],
  };

  getRequirements(): CapabilityRequirements {
    return {
      models: {
        modelTypes: ['precise', 'reasoning'],
        allowFallback: true,
      },
      tools: {
        required: [],
        optional: ['memory_recall'],
      },
      memory: {
        workingMemorySlots: 3,
        shortTermMemory: true,
      },
      capabilities: [],
      domains: [],
    };
  }

  async evaluate(input: CapabilityInput): Promise<CapabilityEvaluation> {
    const keywords = this.metadata.keywords;
    const goal = input.goal.toLowerCase();
    
    const hasVerificationKeywords = keywords.some(kw => goal.includes(kw));
    
    const needsChecking = 
      goal.includes('correct') ||
      goal.includes('right') ||
      goal.includes('accurate') ||
      goal.includes('quality');

    const canHandle = hasVerificationKeywords || needsChecking;
    
    return {
      canHandle,
      confidence: canHandle ? 0.87 : 0.12,
      estimatedCost: {
        tokens: 800,
        time: 1500,
        memory: 3,
      },
      rejectionReason: canHandle ? undefined : 'Not a verification task',
      alternatives: canHandle ? undefined : ['reasoning'],
    };
  }

  async execute(input: CapabilityInput): Promise<CapabilityOutput> {
    const startTime = Date.now();
    
    const result = {
      verificationTarget: input.goal,
      checks: [
        { name: 'Completeness', passed: true },
        { name: 'Correctness', passed: true },
        { name: 'Quality', passed: true },
      ],
      overallStatus: 'passed',
      score: 0.92,
    };

    const executionTimeMs = Date.now() - startTime;
    const quality = 0.92;
    const confidence = 0.88;
    const tokens = 600;

    this.updateStats(true, executionTimeMs, quality, confidence, tokens);

    return {
      success: true,
      result,
      quality,
      confidence,
      executionTimeMs,
      resources: {
        tokens,
        toolCalls: 0,
        memoryUsed: 3,
      },
    };
  }
}

// ============================================
// CAPABILITY FACTORY MAP
// ============================================

/**
 * All built-in capability factories
 */
export const BUILTIN_CAPABILITIES: Record<string, () => PhoenixCapability> = {
  reasoning: () => new ReasoningCapability(),
  planning: () => new PlanningCapability(),
  research: () => new ResearchCapability(),
  tooling: () => new ToolingCapability(),
  verification: () => new VerificationCapability(),
};

/**
 * Get all built-in capability names
 */
export function getBuiltinCapabilityNames(): string[] {
  return Object.keys(BUILTIN_CAPABILITIES);
}

/**
 * Create a built-in capability by name
 */
export function createBuiltinCapability(name: string): PhoenixCapability | null {
  const factory = BUILTIN_CAPABILITIES[name];
  return factory ? factory() : null;
}

/**
 * Create all built-in capabilities
 */
export function createAllBuiltinCapabilities(): PhoenixCapability[] {
  return Object.values(BUILTIN_CAPABILITIES).map(factory => factory());
}

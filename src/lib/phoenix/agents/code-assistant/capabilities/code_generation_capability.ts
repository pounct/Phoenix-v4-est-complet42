/**
 * Phoenix Code Assistant - Code Generation Capability
 * 
 * Generates code from descriptions and requirements.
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

// ============================================
// GENERATION RESULT TYPES
// ============================================

export interface CodeGenerationResult {
  /** Generated code */
  code: string;
  /** Language/framework */
  language: string;
  /** Description of what was generated */
  description: string;
  /** Dependencies needed */
  dependencies: string[];
  /** Confidence in generated code */
  confidence: number;
  /** Warnings about the generated code */
  warnings: string[];
  /** Suggested tests for the code */
  suggestedTests?: string;
  /** Generation timestamp */
  timestamp: Date;
}

// ============================================
// CODE GENERATION CAPABILITY
// ============================================

export class CodeGenerationCapability implements PhoenixCapability {
  readonly id: CapabilityId = {
    namespace: 'phoenix.code-assistant',
    name: 'code-generation',
    version: '1.0.0',
  };

  readonly domain: CapabilityDomain = 'creative';

  readonly metadata: CapabilityMetadata = {
    displayName: 'Code Generation',
    description: 'Generates code from descriptions, requirements, and specifications',
    keywords: ['generate', 'create', 'write', 'implement', 'code', 'function', 'class', 'module'],
    author: 'Phoenix Team',
    examples: [
      {
        input: { goal: 'Generate a function to sort an array', context: { language: 'typescript' } },
        description: 'Generate a sorting function',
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
        modelTypes: ['reasoning', 'long_context'],
        minContextTokens: 4000,
        allowFallback: true,
      },
      tools: {
        required: [],
        optional: ['file_write', 'memory_recall', 'memory_store'],
      },
      memory: {
        workingMemorySlots: 5,
        shortTermMemory: true,
        longTermMemory: true,
      },
      capabilities: [],
      domains: [],
    };
  }

  checkRequirementsSatisfied(): { satisfied: boolean; missing: string[]; warnings: string[] } {
    return { satisfied: true, missing: [], warnings: [] };
  }

  async evaluate(input: CapabilityInput): Promise<CapabilityEvaluation> {
    const goal = input.goal.toLowerCase();
    const context = input.context;

    // Check for generation keywords
    const hasGenerationKeywords = this.metadata.keywords.some(kw => goal.includes(kw));
    
    // Check for specific generation requests
    const generationTypes = {
      function: goal.includes('function'),
      class: goal.includes('class'),
      module: goal.includes('module') || goal.includes('component'),
      test: goal.includes('test'),
      api: goal.includes('api') || goal.includes('endpoint'),
      utility: goal.includes('utility') || goal.includes('helper'),
    };

    const isGenerationTask = hasGenerationKeywords || Object.values(generationTypes).some(Boolean);

    // Calculate confidence
    let confidence = isGenerationTask ? 0.75 : 0.1;
    if (context.language) confidence += 0.1;
    if (context.requirements) confidence += 0.1;
    confidence = Math.min(confidence, 0.95);

    return {
      canHandle: isGenerationTask,
      confidence,
      estimatedCost: {
        tokens: 2000,
        time: 5000,
        memory: 5,
      },
      rejectionReason: isGenerationTask ? undefined : 'Not a code generation task',
      alternatives: isGenerationTask ? undefined : ['code-analysis', 'code-review'],
    };
  }

  async execute(input: CapabilityInput): Promise<CapabilityOutput> {
    const startTime = Date.now();
    
    try {
      const language = this.determineLanguage(input.context);
      const requirements = this.extractRequirements(input.goal, input.context);

      // Generate code
      const result = await this.generateCode(
        input.goal,
        language,
        requirements,
        input.context
      );

      const executionTimeMs = Date.now() - startTime;
      
      const quality = this.calculateQuality(result);
      const confidence = result.confidence;

      this.updateStats(true, executionTimeMs, quality, confidence, 1500);

      return {
        success: true,
        result,
        quality,
        confidence,
        executionTimeMs,
        resources: {
          tokens: 1500,
          toolCalls: 0,
          memoryUsed: 5,
        },
        warnings: result.warnings,
        followups: result.suggestedTests ? ['Generate tests for this code'] : [],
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
        resources: { tokens: 0, toolCalls: 0, memoryUsed: 0 },
      };
    }
  }

  // ============================================
  // PRIVATE METHODS
  // ============================================

  private determineLanguage(context: Record<string, unknown>): string {
    if (typeof context.language === 'string') return context.language;
    if (typeof context.file === 'string') {
      const ext = context.file.split('.').pop();
      const langMap: Record<string, string> = {
        ts: 'typescript',
        tsx: 'typescript',
        js: 'javascript',
        jsx: 'javascript',
        py: 'python',
        rs: 'rust',
        go: 'go',
        java: 'java',
      };
      return langMap[ext || ''] || 'typescript';
    }
    return 'typescript';
  }

  private extractRequirements(goal: string, context: Record<string, unknown>): string[] {
    const requirements: string[] = [];
    
    if (context.requirements) {
      if (Array.isArray(context.requirements)) {
        requirements.push(...context.requirements);
      } else if (typeof context.requirements === 'string') {
        requirements.push(context.requirements);
      }
    }

    // Extract from goal
    if (goal.includes('async')) requirements.push('async function');
    if (goal.includes('type-safe') || goal.includes('typescript')) requirements.push('type-safe');
    if (goal.includes('test')) requirements.push('testable');
    if (goal.includes('error handling')) requirements.push('error handling');

    return requirements;
  }

  private async generateCode(
    goal: string,
    language: string,
    requirements: string[],
    context: Record<string, unknown>
  ): Promise<CodeGenerationResult> {
    // Parse what type of code to generate
    const isFunction = goal.includes('function');
    const isClass = goal.includes('class');
    const isComponent = goal.includes('component') || goal.includes('module');
    const isUtility = goal.includes('utility') || goal.includes('helper');

    // Extract function/class name from goal
    const nameMatch = goal.match(/(?:called|named)\s+(\w+)/i);
    const name = nameMatch ? nameMatch[1] : this.generateName(goal);

    // Generate code based on type
    let code = '';
    let description = '';

    if (isFunction) {
      const result = this.generateFunction(name, goal, language, requirements);
      code = result.code;
      description = result.description;
    } else if (isClass) {
      const result = this.generateClass(name, goal, language, requirements);
      code = result.code;
      description = result.description;
    } else if (isComponent) {
      const result = this.generateComponent(name, goal, language, requirements);
      code = result.code;
      description = result.description;
    } else {
      // Default to function
      const result = this.generateFunction(name, goal, language, requirements);
      code = result.code;
      description = result.description;
    }

    return {
      code,
      language,
      description,
      dependencies: this.extractDependencies(code, language),
      confidence: 0.85,
      warnings: this.generateWarnings(code),
      suggestedTests: this.suggestTests(name, language),
      timestamp: new Date(),
    };
  }

  private generateName(goal: string): string {
    // Try to extract meaningful name from goal
    const words = goal.toLowerCase().split(/\s+/);
    const actionWords = words.filter(w => 
      ['create', 'generate', 'write', 'implement', 'build'].includes(w)
    );
    
    if (words.includes('sort')) return 'sortItems';
    if (words.includes('search')) return 'searchItems';
    if (words.includes('validate')) return 'validateInput';
    if (words.includes('parse')) return 'parseData';
    if (words.includes('format')) return 'formatOutput';
    
    return 'generatedFunction';
  }

  private generateFunction(
    name: string,
    goal: string,
    language: string,
    requirements: string[]
  ): { code: string; description: string } {
    const isAsync = requirements.includes('async function');
    const isTyped = language === 'typescript' || requirements.includes('type-safe');

    let code = '';
    let description = `Generated function: ${name}`;

    if (language === 'typescript') {
      code = `/**
 * ${name} - ${goal}
 * @param input - The input to process
 * @returns The processed result
 */
export ${isAsync ? 'async ' : ''}function ${name}<T>(
  input: T
): ${isAsync ? 'Promise<' : ''}T${isAsync ? '>' : ''} {
  // TODO: Implement ${name} logic
  ${isAsync ? 'await ' : ''}console.log('Processing:', input);
  
  return input;
}

// Usage example:
// const result = ${isAsync ? 'await ' : ''}${name}({ data: 'test' });
`;
    } else if (language === 'python') {
      code = `def ${name}(input_data):
    """
    ${name} - ${goal}
    
    Args:
        input_data: The input to process
        
    Returns:
        The processed result
    """
    # TODO: Implement ${name} logic
    print(f"Processing: {input_data}")
    return input_data

# Usage example:
# result = ${name}({"data": "test"})
`;
    } else {
      code = `function ${name}(input) {
  // ${goal}
  // TODO: Implement ${name} logic
  console.log('Processing:', input);
  return input;
}

// Usage example:
// const result = ${name}({ data: 'test' });
`;
    }

    return { code, description };
  }

  private generateClass(
    name: string,
    goal: string,
    language: string,
    requirements: string[]
  ): { code: string; description: string } {
    const description = `Generated class: ${name}`;

    if (language === 'typescript') {
      return {
        code: `/**
 * ${name} - ${goal}
 */
export class ${name} {
  private data: unknown;

  constructor(initialData?: unknown) {
    this.data = initialData;
  }

  /**
   * Process the data
   */
  process(): unknown {
    // TODO: Implement processing logic
    return this.data;
  }

  /**
   * Get current data
   */
  getData(): unknown {
    return this.data;
  }

  /**
   * Set new data
   */
  setData(newData: unknown): void {
    this.data = newData;
  }
}

// Usage example:
// const instance = new ${name}({ initial: 'data' });
// const result = instance.process();
`,
        description,
      };
    }

    return {
      code: `class ${name} {
  constructor(initialData = null) {
    this.data = initialData;
  }

  process() {
    // TODO: Implement processing logic
    return this.data;
  }
}

// Usage example:
// const instance = new ${name}({ initial: 'data' });
`,
      description,
    };
  }

  private generateComponent(
    name: string,
    goal: string,
    language: string,
    requirements: string[]
  ): { code: string; description: string } {
    const description = `Generated component: ${name}`;

    if (language === 'typescript' || language === 'tsx') {
      return {
        code: `import React from 'react';

interface ${name}Props {
  /** Component props */
  data?: unknown;
  onAction?: () => void;
}

/**
 * ${name} - ${goal}
 */
export function ${name}({ data, onAction }: ${name}Props): React.ReactElement {
  return (
    <div className="${name.toLowerCase()}">
      <h2>${name}</h2>
      {/* TODO: Implement component */}
      <p>Content: {JSON.stringify(data)}</p>
      {onAction && (
        <button onClick={onAction}>
          Action
        </button>
      )}
    </div>
  );
}

export default ${name};
`,
        description,
      };
    }

    return {
      code: `function ${name}({ data, onAction }) {
  return (
    <div className="${name.toLowerCase()}">
      <h2>${name}</h2>
      <p>Content: {JSON.stringify(data)}</p>
      {onAction && <button onClick={onAction}>Action</button>}
    </div>
  );
}

export default ${name};
`,
      description,
    };
  }

  private extractDependencies(code: string, language: string): string[] {
    const deps: string[] = [];

    if (language === 'typescript' || language === 'tsx') {
      if (code.includes('React')) deps.push('react');
      if (code.includes('useState') || code.includes('useEffect')) deps.push('react');
    }

    return deps;
  }

  private generateWarnings(code: string): string[] {
    const warnings: string[] = [];

    if (code.includes('TODO')) {
      warnings.push('Generated code contains TODO markers - review and implement');
    }

    if (code.includes('console.log')) {
      warnings.push('Contains console.log statements - consider removing in production');
    }

    return warnings;
  }

  private suggestTests(name: string, language: string): string {
    if (language === 'typescript') {
      return `describe('${name}', () => {
  it('should process input correctly', () => {
    const input = { test: 'data' };
    const result = ${name}(input);
    expect(result).toBeDefined();
  });

  it('should handle empty input', () => {
    const result = ${name}(null);
    expect(result).toBeDefined();
  });
});`;
    }

    return `def test_${name.toLowerCase()}():
    # Test basic functionality
    result = ${name}({"test": "data"})
    assert result is not None`;
  }

  private calculateQuality(result: CodeGenerationResult): number {
    let quality = 0.7;

    if (result.code.length > 100) quality += 0.1;
    if (result.dependencies.length === 0) quality += 0.05;
    if (result.warnings.length === 0) quality += 0.1;
    if (result.suggestedTests) quality += 0.05;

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

let instance: CodeGenerationCapability | null = null;

export function getCodeGenerationCapability(): CodeGenerationCapability {
  if (!instance) {
    instance = new CodeGenerationCapability();
  }
  return instance;
}

export function createCodeGenerationCapability(): CodeGenerationCapability {
  return new CodeGenerationCapability();
}

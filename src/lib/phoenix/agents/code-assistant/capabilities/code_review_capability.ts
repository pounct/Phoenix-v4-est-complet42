/**
 * Phoenix Code Assistant - Code Review Capability
 * 
 * Reviews code for quality, best practices, and improvements.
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

// ============================================
// REVIEW RESULT TYPES
// ============================================

export interface CodeReviewResult {
  /** Code being reviewed */
  target: string;
  /** Overall score (0-100) */
  overallScore: number;
  /** Categories scored */
  scores: {
    readability: number;
    maintainability: number;
    performance: number;
    security: number;
    testing: number;
    documentation: number;
  };
  /** Review comments */
  comments: Array<{
    line?: number;
    category: string;
    severity: 'info' | 'warning' | 'error' | 'success';
    message: string;
    suggestion?: string;
  }>;
  /** Approved? */
  approved: boolean;
  /** Summary */
  summary: string;
  /** Review timestamp */
  timestamp: Date;
}

// ============================================
// CODE REVIEW CAPABILITY
// ============================================

export class CodeReviewCapability implements PhoenixCapability {
  readonly id: CapabilityId = {
    namespace: 'phoenix.code-assistant',
    name: 'code-review',
    version: '1.0.0',
  };

  readonly domain: CapabilityDomain = 'verification';

  readonly metadata: CapabilityMetadata = {
    displayName: 'Code Review',
    description: 'Reviews code for quality, best practices, security, and improvements',
    keywords: ['review', 'check', 'audit', 'approve', 'feedback', 'critique', 'assess'],
    author: 'Phoenix Team',
    examples: [
      {
        input: { goal: 'Review this code for issues', context: { code: 'function foo() {...}' } },
        description: 'Review code quality',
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
        modelTypes: ['precise', 'reasoning'],
        allowFallback: true,
      },
      tools: {
        required: [],
        optional: ['file_read', 'memory_recall'],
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
    return { satisfied: true, missing: [], warnings: [] };
  }

  async evaluate(input: CapabilityInput): Promise<CapabilityEvaluation> {
    const goal = input.goal.toLowerCase();
    const context = input.context;

    // Check for review keywords
    const hasReviewKeywords = this.metadata.keywords.some(kw => goal.includes(kw));
    
    // Check if code is provided
    const hasCode = context.code || context.file || context.filePath;

    // Check for specific review types
    const reviewTypes = {
      general: goal.includes('review') || goal.includes('check'),
      security: goal.includes('security'),
      performance: goal.includes('performance'),
      style: goal.includes('style') || goal.includes('format'),
      pr: goal.includes('pr') || goal.includes('pull request'),
    };

    const isReviewTask = hasReviewKeywords || hasCode || Object.values(reviewTypes).some(Boolean);

    let confidence = isReviewTask ? 0.8 : 0.1;
    if (hasCode) confidence += 0.1;
    confidence = Math.min(confidence, 0.95);

    return {
      canHandle: isReviewTask,
      confidence,
      estimatedCost: {
        tokens: 1200,
        time: 2500,
        memory: 4,
      },
      rejectionReason: isReviewTask ? undefined : 'Not a code review task',
    };
  }

  async execute(input: CapabilityInput): Promise<CapabilityOutput> {
    const startTime = Date.now();

    try {
      const code = this.extractCode(input.context);
      const reviewType = this.determineReviewType(input.goal);

      const result = await this.performReview(code, reviewType, input.context);

      const executionTimeMs = Date.now() - startTime;
      const quality = result.overallScore / 100;
      const confidence = this.calculateConfidence(result);

      this.updateStats(true, executionTimeMs, quality, confidence, 1200);

      return {
        success: true,
        result,
        quality,
        confidence,
        executionTimeMs,
        resources: {
          tokens: 1200,
          toolCalls: 0,
          memoryUsed: 4,
        },
        warnings: result.comments
          .filter(c => c.severity === 'warning')
          .map(c => c.message),
        followups: this.generateFollowups(result),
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

  private extractCode(context: Record<string, unknown>): string {
    if (typeof context.code === 'string') return context.code;
    if (typeof context.file === 'string') return context.file;
    return '';
  }

  private determineReviewType(goal: string): string[] {
    const types: string[] = [];
    const lower = goal.toLowerCase();

    if (lower.includes('security')) types.push('security');
    if (lower.includes('performance')) types.push('performance');
    if (lower.includes('style')) types.push('style');
    if (lower.includes('pr') || lower.includes('pull request')) types.push('pr');

    return types.length > 0 ? types : ['general'];
  }

  private async performReview(
    code: string,
    reviewTypes: string[],
    context: Record<string, unknown>
  ): Promise<CodeReviewResult> {
    const result: CodeReviewResult = {
      target: 'provided code',
      overallScore: 75,
      scores: {
        readability: 80,
        maintainability: 75,
        performance: 70,
        security: 85,
        testing: 60,
        documentation: 70,
      },
      comments: [],
      approved: true,
      summary: '',
      timestamp: new Date(),
    };

    // Perform checks
    this.checkReadability(code, result);
    this.checkMaintainability(code, result);
    this.checkPerformance(code, result);
    this.checkSecurity(code, result);
    this.checkTesting(code, result);
    this.checkDocumentation(code, result);

    // Calculate overall score
    const scores = Object.values(result.scores);
    result.overallScore = Math.round(scores.reduce((a, b) => a + b, 0) / scores.length);

    // Determine approval
    result.approved = result.overallScore >= 60 && 
      !result.comments.some(c => c.severity === 'error');

    // Generate summary
    result.summary = this.generateSummary(result);

    return result;
  }

  private checkReadability(code: string, result: CodeReviewResult): void {
    const lines = code.split('\n');

    // Check line length
    lines.forEach((line, i) => {
      if (line.length > 100) {
        result.comments.push({
          line: i + 1,
          category: 'readability',
          severity: 'warning',
          message: 'Line exceeds 100 characters',
          suggestion: 'Break into multiple lines for better readability',
        });
      }
    });

    // Check for meaningful names
    if (code.match(/\b(x|y|z|tmp|temp|data)\b/g)) {
      result.comments.push({
        category: 'readability',
        severity: 'info',
        message: 'Generic variable names detected',
        suggestion: 'Use more descriptive variable names',
      });
      result.scores.readability -= 5;
    }

    // Check for consistent indentation
    const inconsistentIndent = lines.some((line, i) => {
      if (i === 0 || line.trim() === '') return false;
      const prevIndent = lines[i - 1].match(/^\s*/)?.[0].length || 0;
      const currIndent = line.match(/^\s*/)?.[0].length || 0;
      return Math.abs(currIndent - prevIndent) % 2 !== 0 && line.trim().length > 0;
    });

    if (inconsistentIndent) {
      result.comments.push({
        category: 'readability',
        severity: 'info',
        message: 'Inconsistent indentation detected',
        suggestion: 'Use consistent indentation (2 or 4 spaces)',
      });
      result.scores.readability -= 5;
    }
  }

  private checkMaintainability(code: string, result: CodeReviewResult): void {
    // Check function length
    const functions = code.match(/function\s+\w+[^}]+\}/g) || [];
    functions.forEach(fn => {
      const lines = fn.split('\n').length;
      if (lines > 50) {
        result.comments.push({
          category: 'maintainability',
          severity: 'warning',
          message: `Long function detected (${lines} lines)`,
          suggestion: 'Consider breaking into smaller functions',
        });
        result.scores.maintainability -= 10;
      }
    });

    // Check for magic numbers
    if (code.match(/[^a-zA-Z_]\d{2,}[^a-zA-Z_0-9]/g)) {
      result.comments.push({
        category: 'maintainability',
        severity: 'info',
        message: 'Magic numbers detected',
        suggestion: 'Extract to named constants',
      });
      result.scores.maintainability -= 5;
    }

    // Check for nested complexity
    const maxNesting = this.calculateMaxNesting(code);
    if (maxNesting > 4) {
      result.comments.push({
        category: 'maintainability',
        severity: 'warning',
        message: `Deep nesting detected (level ${maxNesting})`,
        suggestion: 'Extract nested logic to separate functions',
      });
      result.scores.maintainability -= 10;
    }
  }

  private checkPerformance(code: string, result: CodeReviewResult): void {
    // Check for O(n²) patterns
    if (code.match(/for\s*\([^)]+\)\s*{[^}]*for\s*\([^)]+\)/g)) {
      result.comments.push({
        category: 'performance',
        severity: 'warning',
        message: 'Nested loops detected - potential O(n²) complexity',
        suggestion: 'Consider using a Map or Set for O(1) lookups',
      });
      result.scores.performance -= 15;
    }

    // Check for async in loop
    if (code.match(/for[^{]+{[^}]*await/g)) {
      result.comments.push({
        category: 'performance',
        severity: 'warning',
        message: 'Await inside loop detected',
        suggestion: 'Use Promise.all for parallel execution',
      });
      result.scores.performance -= 10;
    }

    // Check for console.log in production code
    if (code.includes('console.log')) {
      result.comments.push({
        category: 'performance',
        severity: 'info',
        message: 'console.log statements found',
        suggestion: 'Remove or use proper logging library',
      });
      result.scores.performance -= 5;
    }
  }

  private checkSecurity(code: string, result: CodeReviewResult): void {
    // Check for eval
    if (code.includes('eval(')) {
      result.comments.push({
        category: 'security',
        severity: 'error',
        message: 'eval() usage detected - major security risk',
        suggestion: 'Never use eval() - use JSON.parse for data',
      });
      result.scores.security -= 30;
    }

    // Check for innerHTML
    if (code.includes('innerHTML')) {
      result.comments.push({
        category: 'security',
        severity: 'warning',
        message: 'innerHTML usage - potential XSS vulnerability',
        suggestion: 'Use textContent or sanitize input',
      });
      result.scores.security -= 15;
    }

    // Check for SQL injection patterns
    if (code.match(/\+\s*['"].*(SELECT|INSERT|UPDATE|DELETE)/i)) {
      result.comments.push({
        category: 'security',
        severity: 'error',
        message: 'Potential SQL injection vulnerability',
        suggestion: 'Use parameterized queries',
      });
      result.scores.security -= 25;
    }

    // Check for hardcoded secrets
    if (code.match(/(password|secret|api_key|token)\s*[=:]\s*['"][^'"]+['"]/i)) {
      result.comments.push({
        category: 'security',
        severity: 'error',
        message: 'Hardcoded secret detected',
        suggestion: 'Use environment variables',
      });
      result.scores.security -= 20;
    }
  }

  private checkTesting(code: string, result: CodeReviewResult): void {
    // Check for test file
    const isTestFile = code.includes('describe(') || code.includes('test(');

    if (!isTestFile) {
      // Check if tests are needed
      const hasFunctions = code.includes('function') || code.includes('=>');
      const hasTests = code.includes('test') || code.includes('spec');

      if (hasFunctions && !hasTests) {
        result.comments.push({
          category: 'testing',
          severity: 'info',
          message: 'No tests found for this code',
          suggestion: 'Add unit tests to ensure reliability',
        });
        result.scores.testing = 40;
      }
    }
  }

  private checkDocumentation(code: string, result: CodeReviewResult): void {
    const lines = code.split('\n');
    const commentLines = lines.filter(l => l.trim().startsWith('//') || l.trim().startsWith('*')).length;
    const totalLines = lines.filter(l => l.trim().length > 0).length;

    const commentRatio = commentLines / totalLines;

    if (commentRatio < 0.1) {
      result.comments.push({
        category: 'documentation',
        severity: 'info',
        message: 'Low documentation coverage',
        suggestion: 'Add comments to explain complex logic',
      });
      result.scores.documentation -= 20;
    } else if (commentRatio > 0.4) {
      result.comments.push({
        category: 'documentation',
        severity: 'success',
        message: 'Good documentation coverage',
      });
    }

    // Check for JSDoc
    if (code.includes('/**')) {
      result.comments.push({
        category: 'documentation',
        severity: 'success',
        message: 'JSDoc comments found',
      });
      result.scores.documentation += 10;
    }
  }

  private calculateMaxNesting(code: string): number {
    let maxNesting = 0;
    let currentNesting = 0;

    for (const char of code) {
      if (char === '{') {
        currentNesting++;
        maxNesting = Math.max(maxNesting, currentNesting);
      } else if (char === '}') {
        currentNesting--;
      }
    }

    return maxNesting;
  }

  private generateSummary(result: CodeReviewResult): string {
    const score = result.overallScore;
    const issues = result.comments.filter(c => c.severity === 'error').length;
    const warnings = result.comments.filter(c => c.severity === 'warning').length;

    let summary = `Overall score: ${score}/100. `;

    if (result.approved) {
      summary += '✅ Approved. ';
    } else {
      summary += '❌ Changes requested. ';
    }

    if (issues > 0) {
      summary += `${issues} error(s) must be fixed. `;
    }
    if (warnings > 0) {
      summary += `${warnings} warning(s) should be addressed. `;
    }

    return summary;
  }

  private generateFollowups(result: CodeReviewResult): string[] {
    const followups: string[] = [];

    if (!result.approved) {
      followups.push('Fix critical issues and request re-review');
    }

    const lowScores = Object.entries(result.scores)
      .filter(([_, score]) => score < 70)
      .map(([category]) => category);

    if (lowScores.length > 0) {
      followups.push(`Improve ${lowScores.join(', ')}`);
    }

    return followups;
  }

  private calculateConfidence(result: CodeReviewResult): number {
    // Higher confidence if more checks performed
    let confidence = 0.7;
    if (result.comments.length > 5) confidence += 0.1;
    if (result.comments.some(c => c.severity === 'success')) confidence += 0.1;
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

let instance: CodeReviewCapability | null = null;

export function getCodeReviewCapability(): CodeReviewCapability {
  if (!instance) {
    instance = new CodeReviewCapability();
  }
  return instance;
}

export function createCodeReviewCapability(): CodeReviewCapability {
  return new CodeReviewCapability();
}

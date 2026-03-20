/**
 * Phoenix Automation Agent - Capabilities
 * 
 * RC-2.5: Execution Cognition Test
 * 
 * This agent tests:
 * 1. State evolution (workflow changes state)
 * 2. Failure recovery (automation implies errors)
 * 3. Execution loops (retry logic)
 * 4. Autonomy pressure (decision vs execution tradeoff)
 * 
 * Cognitive Type: Action Cognition
 * Pattern: Goal → Plan → Execute → Observe → Adapt
 */

import { createCapability } from '@/lib/phoenix/capabilities';
import type { CapabilityOutput } from '@/lib/phoenix/capabilities';

// ============================================
// TYPES
// ============================================

export interface TaskPlan {
  goal: string;
  tasks: Task[];
  executionOrder: string[];
  estimatedCost: number;
  riskFactors: string[];
}

export interface Task {
  id: string;
  action: string;
  dependencies: string[];
  estimatedCost: number;
  priority: 'critical' | 'high' | 'medium' | 'low';
}

export interface ExecutionResult {
  taskId: string;
  action: string;
  status: 'success' | 'partial' | 'failed' | 'skipped';
  output?: Record<string, unknown>;
  error?: string;
  duration: number;
  attempt: number;
  sideEffects: string[];
}

export interface ValidationResult {
  taskId: string;
  isValid: boolean;
  quality: number;
  issues: string[];
  recommendations: string[];
  requiresRecovery: boolean;
}

export interface RecoveryStrategy {
  taskId: string;
  attemptNumber: number;
  maxAttempts: number;
  backoffMs: number;
  strategy: 'retry' | 'alternative' | 'skip' | 'abort';
  reason: string;
  shouldContinue: boolean;
}

export interface WorkflowOptimization {
  patterns: PatternObservation[];
  improvements: string[];
  estimatedGain: number;
  appliedChanges: string[];
}

export interface PatternObservation {
  pattern: string;
  frequency: number;
  impact: 'positive' | 'negative' | 'neutral';
}

export interface ExecutionState {
  phase: 'planning' | 'executing' | 'validating' | 'recovering' | 'optimizing' | 'complete' | 'failed';
  currentTask?: string;
  completedTasks: string[];
  failedTasks: string[];
  skippedTasks: string[];
  totalRetries: number;
  totalDuration: number;
  checkpoint: Record<string, unknown>;
}

// ============================================
// TASK PLANNING CAPABILITY
// ============================================

export const TaskPlanningCapability = createCapability({
  id: 'task-planning',
  domain: 'planning',
  description: 'Decomposes goals into executable task plans with dependencies',
  keywords: ['plan', 'decompose', 'organize', 'schedule', 'workflow'],
  
  async execute({ goal, context }): Promise<CapabilityOutput> {
    const maxTasks = (context.maxTasks as number) || 5;
    
    const tasks: Task[] = [];
    const phases = ['initialize', 'validate-inputs', 'execute-core', 'verify-output', 'finalize'];
    
    for (let i = 0; i < Math.min(phases.length, maxTasks); i++) {
      tasks.push({
        id: `task-${i + 1}`,
        action: `${phases[i]}: ${goal}`,
        dependencies: i > 0 ? [`task-${i}`] : [],
        estimatedCost: 100 * (i + 1),
        priority: i < 2 ? 'critical' : i < 4 ? 'high' : 'medium',
      });
    }
    
    return {
      result: {
        goal,
        tasks,
        executionOrder: tasks.map(t => t.id),
        estimatedCost: tasks.reduce((sum, t) => sum + t.estimatedCost, 0),
        riskFactors: ['Dependency cascade risk', 'Resource contention possible'],
      } as TaskPlan,
      quality: tasks.length > 0 ? 0.85 : 0.3,
      confidence: tasks.length >= 3 ? 0.8 : 0.5,
    };
  },
});

// ============================================
// TASK EXECUTION CAPABILITY
// ============================================

export const TaskExecutionCapability = createCapability({
  id: 'task-execution',
  domain: 'execution',
  description: 'Executes individual tasks with state tracking',
  keywords: ['execute', 'run', 'perform', 'action', 'task'],
  
  async execute({ goal, context }): Promise<CapabilityOutput> {
    const taskId = (context.currentTaskId as string) || 'task-1';
    const attempt = (context.attemptNumber as number) || 1;
    const failureRate = (context.simulatedFailureRate as number) || 0.3;
    
    // Simulate execution with configurable failure rate
    const success = Math.random() > failureRate;
    const status: ExecutionResult['status'] = 
      success ? 'success' : (Math.random() > 0.5 ? 'partial' : 'failed');
    
    const result: ExecutionResult = {
      taskId,
      action: goal,
      status,
      output: status === 'success' ? { completed: true, data: `Result of: ${goal}` } : undefined,
      error: status === 'failed' ? 'Simulated execution failure' : undefined,
      duration: 50 + Math.floor(Math.random() * 150),
      attempt,
      sideEffects: status === 'success' ? ['state-updated', 'checkpoint-created'] : [],
    };
    
    return {
      result,
      quality: status === 'success' ? 0.9 : status === 'partial' ? 0.6 : 0.2,
      confidence: status === 'success' ? 0.9 : 0.4,
      warnings: status === 'partial' ? ['Execution completed with warnings'] : undefined,
      followups: status === 'failed' ? ['recovery-strategy'] : ['result-validation'],
    };
  },
});

// ============================================
// RESULT VALIDATION CAPABILITY
// ============================================

export const ResultValidationCapability = createCapability({
  id: 'result-validation',
  domain: 'verification',
  description: 'Validates execution results and determines quality',
  keywords: ['validate', 'verify', 'check', 'quality', 'assert'],
  
  async execute({ goal, context }): Promise<CapabilityOutput> {
    const execResult = context.executionResult as ExecutionResult | undefined;
    const qualityThreshold = (context.qualityThreshold as number) || 0.7;
    
    if (!execResult) {
      return {
        result: { error: 'No execution result to validate' },
        quality: 0,
        confidence: 0,
      };
    }
    
    const isValid = execResult.status === 'success';
    const quality = isValid ? 0.9 : execResult.status === 'partial' ? 0.6 : 0.2;
    
    const issues: string[] = [];
    const recommendations: string[] = [];
    
    if (!isValid) {
      issues.push(`Task ${execResult.taskId} did not complete successfully`);
      recommendations.push('Consider recovery strategy');
    }
    
    if (quality < qualityThreshold) {
      issues.push(`Quality ${quality.toFixed(2)} below threshold ${qualityThreshold}`);
    }
    
    const result: ValidationResult = {
      taskId: execResult.taskId,
      isValid,
      quality,
      issues,
      recommendations,
      requiresRecovery: !isValid,
    };
    
    return {
      result,
      quality: isValid ? 0.9 : 0.5,
      confidence: 0.85,
      warnings: issues.length > 0 ? issues : undefined,
      followups: isValid ? ['task-execution', 'workflow-optimization'] : ['recovery-strategy'],
    };
  },
});

// ============================================
// RECOVERY STRATEGY CAPABILITY
// ============================================

export const RecoveryStrategyCapability = createCapability({
  id: 'recovery-strategy',
  domain: 'execution',
  description: 'Determines intelligent recovery strategy based on failure analysis',
  keywords: ['retry', 'recover', 'resilience', 'failure', 'adapt'],
  
  async execute({ goal, context }): Promise<CapabilityOutput> {
    const execResult = context.executionResult as ExecutionResult | undefined;
    const validationResult = context.validationResult as ValidationResult | undefined;
    const attempt = (context.attemptNumber as number) || 1;
    const maxAttempts = (context.maxRetries as number) || 3;
    
    if (!execResult) {
      return {
        result: { error: 'No execution result for recovery analysis' },
        quality: 0,
        confidence: 0,
      };
    }
    
    // Analyze failure and determine recovery strategy
    const failureCount = attempt;
    const strategy: RecoveryStrategy['strategy'] = 
      failureCount < maxAttempts ? 'retry' : 
      failureCount === maxAttempts ? 'alternative' : 'skip';
    
    const shouldContinue = strategy !== 'abort';
    const backoffMs = Math.min(1000 * Math.pow(2, attempt - 1), 5000);
    
    const result: RecoveryStrategy = {
      taskId: execResult.taskId,
      attemptNumber: attempt,
      maxAttempts,
      backoffMs,
      strategy,
      reason: `Attempt ${attempt}/${maxAttempts}, strategy: ${strategy}`,
      shouldContinue,
    };
    
    return {
      result,
      quality: shouldContinue ? 0.7 : 0.4,
      confidence: 0.8,
      warnings: !shouldContinue ? ['Max recovery attempts reached'] : undefined,
      followups: shouldContinue ? ['task-execution'] : ['workflow-optimization'],
    };
  },
});

// ============================================
// WORKFLOW OPTIMIZATION CAPABILITY
// ============================================

export const WorkflowOptimizationCapability = createCapability({
  id: 'workflow-optimization',
  domain: 'analysis',
  description: 'Analyzes execution patterns and recommends improvements',
  keywords: ['optimize', 'improve', 'analyze', 'learn', 'pattern'],
  
  async execute({ goal, context }): Promise<CapabilityOutput> {
    const executionHistory = context.executionHistory as ExecutionResult[] | undefined;
    
    const patterns: PatternObservation[] = [];
    
    if (executionHistory && executionHistory.length > 0) {
      // Success rate pattern
      const successRate = executionHistory.filter(e => e.status === 'success').length / executionHistory.length;
      patterns.push({
        pattern: `Success rate: ${(successRate * 100).toFixed(0)}%`,
        frequency: executionHistory.length,
        impact: successRate > 0.7 ? 'positive' : successRate > 0.4 ? 'neutral' : 'negative',
      });
      
      // Retry pattern
      const avgAttempts = executionHistory.reduce((sum, e) => sum + e.attempt, 0) / executionHistory.length;
      patterns.push({
        pattern: `Avg attempts: ${avgAttempts.toFixed(1)}`,
        frequency: executionHistory.length,
        impact: avgAttempts < 1.5 ? 'positive' : avgAttempts < 2.5 ? 'neutral' : 'negative',
      });
      
      // Duration pattern
      const avgDuration = executionHistory.reduce((sum, e) => sum + e.duration, 0) / executionHistory.length;
      patterns.push({
        pattern: `Avg duration: ${avgDuration.toFixed(0)}ms`,
        frequency: executionHistory.length,
        impact: avgDuration < 100 ? 'positive' : avgDuration < 200 ? 'neutral' : 'negative',
      });
    }
    
    const improvements: string[] = [];
    const negativePatterns = patterns.filter(p => p.impact === 'negative');
    
    if (negativePatterns.length > 0) {
      improvements.push('Review high-failure tasks');
      improvements.push('Consider parallel execution');
    }
    
    if (patterns.some(p => p.pattern.includes('attempts') && p.impact === 'negative')) {
      improvements.push('Implement circuit breaker');
    }
    
    const estimatedGain = negativePatterns.length > 0 ? 0.1 + negativePatterns.length * 0.05 : 0.02;
    
    const result: WorkflowOptimization = {
      patterns,
      improvements,
      estimatedGain: Math.min(estimatedGain, 0.25),
      appliedChanges: improvements.slice(0, 2),
    };
    
    return {
      result,
      quality: patterns.length > 0 ? 0.8 : 0.5,
      confidence: patterns.length > 2 ? 0.85 : 0.6,
    };
  },
});

// ============================================
// EXPORT ALL CAPABILITIES
// ============================================

export const AutomationCapabilities = {
  taskPlanning: TaskPlanningCapability,
  taskExecution: TaskExecutionCapability,
  resultValidation: ResultValidationCapability,
  recoveryStrategy: RecoveryStrategyCapability,
  workflowOptimization: WorkflowOptimizationCapability,
};

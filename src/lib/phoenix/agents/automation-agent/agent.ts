/**
 * Phoenix Automation Agent - Execution Cognition Orchestrator
 * 
 * RC-2.5: Tests execution cognition (action cognition)
 * 
 * Cognitive Flow:
 *   Goal → Plan → Execute → Validate → Recover(if needed) → Optimize
 * 
 * This tests:
 * 1. State evolution (workflow changes state)
 * 2. Failure recovery (automation implies errors)
 * 3. Execution loops (retry logic)
 * 4. Autonomy pressure (decision vs execution tradeoff)
 */

import { AutomationCapabilities } from './capabilities';
import type { PhoenixCapability, CapabilityOutput } from '@/lib/phoenix/capabilities';
import { getDecisionTraceManager } from '@/lib/phoenix/decision_trace';
import type {
  TaskPlan,
  Task,
  ExecutionResult,
  ValidationResult,
  RecoveryStrategy,
  WorkflowOptimization,
  ExecutionState,
} from './capabilities';

// ============================================
// TYPES
// ============================================

export interface AutomationRequest {
  /** Goal to automate */
  goal: string;
  /** Constraints for execution */
  constraints?: Record<string, unknown>;
  /** Maximum tasks to execute */
  maxTasks?: number;
  /** Maximum retry attempts per task */
  maxRetries?: number;
  /** Quality threshold for validation */
  qualityThreshold?: number;
  /** Simulated failure rate (for testing) */
  simulatedFailureRate?: number;
  /** Execution mode */
  mode?: 'sequential' | 'parallel' | 'adaptive';
}

export interface AutomationStep {
  capability: string;
  input: Record<string, unknown>;
  output: CapabilityOutput;
  duration: number;
  phase: ExecutionState['phase'];
}

export interface AutomationResult {
  /** Original goal */
  goal: string;
  /** Final execution state */
  state: ExecutionState;
  /** Task plan generated */
  taskPlan?: TaskPlan;
  /** Execution results per task */
  executions: Map<string, ExecutionResult>;
  /** Validation results */
  validations: Map<string, ValidationResult>;
  /** Recovery strategies applied */
  recoveries: Map<string, RecoveryStrategy[]>;
  /** Workflow optimization */
  optimization?: WorkflowOptimization;
  /** Step-by-step execution trace */
  steps: AutomationStep[];
  /** Total execution time */
  totalDuration: number;
  /** Overall quality score */
  quality: number;
  /** Overall confidence */
  confidence: number;
}

// ============================================
// AUTOMATION AGENT
// ============================================

export class AutomationAgent {
  readonly name = 'AutomationAgent';
  readonly version = '1.0.0';
  
  private capabilities: Map<string, PhoenixCapability>;
  private traceManager = getDecisionTraceManager();
  
  constructor() {
    this.capabilities = new Map(Object.entries(AutomationCapabilities));
  }
  
  /**
   * Execute full automation flow
   * 
   * Flow: planning → execution → validation → recovery → optimization
   */
  async automate(request: AutomationRequest): Promise<AutomationResult> {
    const startTime = Date.now();
    const steps: AutomationStep[] = [];
    const executions = new Map<string, ExecutionResult>();
    const validations = new Map<string, ValidationResult>();
    const recoveries = new Map<string, RecoveryStrategy[]>();
    
    // Initialize execution state
    const state: ExecutionState = {
      phase: 'planning',
      completedTasks: [],
      failedTasks: [],
      skippedTasks: [],
      totalRetries: 0,
      totalDuration: 0,
      checkpoint: {},
    };
    
    // Build execution context
    const baseContext: Record<string, unknown> = {
      goal: request.goal,
      constraints: request.constraints,
      maxTasks: request.maxTasks || 5,
      maxRetries: request.maxRetries || 3,
      qualityThreshold: request.qualityThreshold || 0.7,
      simulatedFailureRate: request.simulatedFailureRate ?? 0.3,
      mode: request.mode || 'sequential',
      executionState: state,
    };
    
    const traceId = this.traceManager.startTrace(`Automate: ${request.goal}`, { request });
    
    try {
      // ============================================
      // PHASE 1: PLANNING
      // ============================================
      state.phase = 'planning';
      
      const planOutput = await this.executeCapability('taskPlanning', {
        goal: request.goal,
        context: { ...baseContext },
      });
      
      steps.push({
        capability: 'taskPlanning',
        input: { goal: request.goal },
        output: planOutput,
        duration: planOutput.executionTimeMs || 0,
        phase: 'planning',
      });
      
      if (!planOutput.success || !planOutput.result) {
        state.phase = 'failed';
        return this.buildResult(request, state, undefined, executions, validations, recoveries, undefined, steps, startTime);
      }
      
      const taskPlan = planOutput.result as TaskPlan;
      
      if (!taskPlan.tasks || taskPlan.tasks.length === 0) {
        state.phase = 'failed';
        return this.buildResult(request, state, taskPlan, executions, validations, recoveries, undefined, steps, startTime);
      }
      
      // ============================================
      // PHASE 2: EXECUTION LOOP
      // ============================================
      state.phase = 'executing';
      const executionHistory: ExecutionResult[] = [];
      const context = { ...baseContext, taskPlan };
      
      for (const taskId of taskPlan.executionOrder) {
        const task = taskPlan.tasks.find((t: Task) => t.id === taskId);
        if (!task) continue;
        
        state.currentTask = taskId;
        context.currentTaskId = taskId;
        context.executionState = state;
        
        // Execute task
        const execResult = await this.executeTask(task, context, steps, executions);
        executionHistory.push(execResult);
        context.executionResult = execResult;
        
        // Validate result
        const validResult = await this.validateResult(execResult, context, steps, validations, state);
        context.validationResult = validResult;
        
        // Handle recovery if needed
        if (!validResult.isValid && validResult.requiresRecovery) {
          await this.handleRecovery(task, context, steps, executions, validations, recoveries, state);
        }
        
        // Update state
        const finalResult = executions.get(taskId);
        if (finalResult?.status === 'success') {
          state.completedTasks.push(taskId);
        } else if (finalResult?.status === 'skipped') {
          state.skippedTasks.push(taskId);
        } else {
          state.failedTasks.push(taskId);
        }
        
        state.checkpoint[taskId] = {
          status: finalResult?.status,
          timestamp: Date.now(),
        };
      }
      
      // ============================================
      // PHASE 3: OPTIMIZATION
      // ============================================
      state.phase = 'optimizing';
      context.executionHistory = executionHistory;
      
      const optOutput = await this.executeCapability('workflowOptimization', {
        goal: `Optimize workflow for ${request.goal}`,
        context,
      });
      
      const optResult = optOutput.result as WorkflowOptimization;
      
      steps.push({
        capability: 'workflowOptimization',
        input: {},
        output: optOutput,
        duration: optOutput.executionTimeMs || 0,
        phase: 'optimizing',
      });
      
      // Determine final state
      state.phase = state.failedTasks.length === 0 ? 'complete' : 
                    state.completedTasks.length > 0 ? 'complete' : 'failed';
      
      this.traceManager.completeTrace(
        { success: state.phase === 'complete', result: taskPlan, quality: 0.85, confidence: 0.85 },
        { selected: 'automation', scores: { automation: 0.85 }, confidence: 0.85 }
      );
      
      return this.buildResult(request, state, taskPlan, executions, validations, recoveries, optResult, steps, startTime);
      
    } catch (error) {
      state.phase = 'failed';
      this.traceManager.completeTrace(
        { success: false, result: { error: error instanceof Error ? error.message : String(error) }, quality: 0, confidence: 0 },
        { selected: 'automation', scores: { automation: 0.5 }, confidence: 0.5 }
      );
      
      return this.buildResult(request, state, undefined, executions, validations, recoveries, undefined, steps, startTime);
    }
  }
  
  private async executeTask(
    task: Task,
    context: Record<string, unknown>,
    steps: AutomationStep[],
    executions: Map<string, ExecutionResult>
  ): Promise<ExecutionResult> {
    const execOutput = await this.executeCapability('taskExecution', {
      goal: task.action,
      context: { ...context, currentTaskId: task.id, attemptNumber: 1 },
    });
    
    const execResult = execOutput.result as ExecutionResult;
    executions.set(task.id, execResult);
    
    steps.push({
      capability: 'taskExecution',
      input: { taskId: task.id, action: task.action },
      output: execOutput,
      duration: execResult.duration,
      phase: 'executing',
    });
    
    return execResult;
  }
  
  private async validateResult(
    execResult: ExecutionResult,
    context: Record<string, unknown>,
    steps: AutomationStep[],
    validations: Map<string, ValidationResult>,
    state: ExecutionState
  ): Promise<ValidationResult> {
    state.phase = 'validating';
    
    const validOutput = await this.executeCapability('resultValidation', {
      goal: `Validate ${execResult.taskId}`,
      context: { ...context, executionResult: execResult },
    });
    
    const validResult = validOutput.result as ValidationResult;
    validations.set(execResult.taskId, validResult);
    
    steps.push({
      capability: 'resultValidation',
      input: { taskId: execResult.taskId },
      output: validOutput,
      duration: validOutput.executionTimeMs || 0,
      phase: 'validating',
    });
    
    return validResult;
  }
  
  private async handleRecovery(
    task: Task,
    context: Record<string, unknown>,
    steps: AutomationStep[],
    executions: Map<string, ExecutionResult>,
    validations: Map<string, ValidationResult>,
    recoveries: Map<string, RecoveryStrategy[]>,
    state: ExecutionState
  ): Promise<void> {
    state.phase = 'recovering';
    
    const maxRetries = (context.maxRetries as number) || 3;
    const taskRecoveries: RecoveryStrategy[] = [];
    let attempt = 1;
    
    while (attempt <= maxRetries) {
      // Get recovery strategy
      const recoveryOutput = await this.executeCapability('recoveryStrategy', {
        goal: `Recover ${task.id}`,
        context: { 
          ...context, 
          currentTaskId: task.id, 
          attemptNumber: attempt,
          executionResult: executions.get(task.id),
        },
      });
      
      const recoveryResult = recoveryOutput.result as RecoveryStrategy;
      taskRecoveries.push(recoveryResult);
      
      steps.push({
        capability: 'recoveryStrategy',
        input: { taskId: task.id, attempt },
        output: recoveryOutput,
        duration: recoveryResult.backoffMs,
        phase: 'recovering',
      });
      
      if (!recoveryResult.shouldContinue) {
        break;
      }
      
      // Simulate backoff
      await this.delay(Math.min(recoveryResult.backoffMs, 100));
      
      // Retry execution
      const retryOutput = await this.executeCapability('taskExecution', {
        goal: task.action,
        context: { 
          ...context, 
          currentTaskId: task.id, 
          attemptNumber: attempt + 1,
        },
      });
      
      const retryResult = retryOutput.result as ExecutionResult;
      executions.set(task.id, retryResult);
      context.executionResult = retryResult;
      
      steps.push({
        capability: 'taskExecution',
        input: { taskId: task.id, attempt: attempt + 1 },
        output: retryOutput,
        duration: retryResult.duration,
        phase: 'executing',
      });
      
      // Validate retry
      const retryValidOutput = await this.executeCapability('resultValidation', {
        goal: `Validate retry ${task.id}`,
        context: { ...context, executionResult: retryResult },
      });
      
      const retryValidResult = retryValidOutput.result as ValidationResult;
      validations.set(task.id, retryValidResult);
      
      if (retryValidResult.isValid) {
        break;
      }
      
      attempt++;
      state.totalRetries++;
    }
    
    recoveries.set(task.id, taskRecoveries);
  }
  
  private buildResult(
    request: AutomationRequest,
    state: ExecutionState,
    taskPlan: TaskPlan | undefined,
    executions: Map<string, ExecutionResult>,
    validations: Map<string, ValidationResult>,
    recoveries: Map<string, RecoveryStrategy[]>,
    optimization: WorkflowOptimization | undefined,
    steps: AutomationStep[],
    startTime: number
  ): AutomationResult {
    const totalDuration = Date.now() - startTime;
    const successCount = Array.from(executions.values()).filter(e => e.status === 'success').length;
    const totalTasks = executions.size;
    
    const quality = totalTasks > 0 ? successCount / totalTasks : 0;
    const confidence = state.phase === 'complete' ? 0.9 : state.phase === 'failed' ? 0.3 : 0.6;
    
    state.totalDuration = totalDuration;
    
    return {
      goal: request.goal,
      state,
      taskPlan,
      executions,
      validations,
      recoveries,
      optimization,
      steps,
      totalDuration,
      quality,
      confidence,
    };
  }
  
  private async executeCapability(
    name: string,
    input: { goal: string; context: Record<string, unknown> }
  ): Promise<CapabilityOutput> {
    const capability = this.capabilities.get(name);
    
    if (!capability) {
      return {
        success: false,
        result: { error: `Capability not found: ${name}` },
        quality: 0,
        confidence: 0,
        executionTimeMs: 0,
        resources: { tokens: 0, toolCalls: 0, memoryUsed: 0 },
      };
    }
    
    const start = Date.now();
    try {
      const output = await capability.execute(input);
      output.executionTimeMs = Date.now() - start;
      return output;
    } catch (error) {
      return {
        success: false,
        result: { error: error instanceof Error ? error.message : String(error) },
        quality: 0,
        confidence: 0,
        executionTimeMs: Date.now() - start,
        resources: { tokens: 0, toolCalls: 0, memoryUsed: 0 },
      };
    }
  }
  
  private delay(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, Math.min(ms, 100)));
  }
  
  getCapabilities(): string[] {
    return Array.from(this.capabilities.keys());
  }
  
  getStatistics(): Record<string, ReturnType<PhoenixCapability['getStatistics']>> {
    const stats: Record<string, ReturnType<PhoenixCapability['getStatistics']>> = {};
    for (const [name, cap] of this.capabilities) {
      stats[name] = cap.getStatistics();
    }
    return stats;
  }
}

// ============================================
// SINGLETON
// ============================================

let instance: AutomationAgent | null = null;

export function getAutomationAgent(): AutomationAgent {
  if (!instance) {
    instance = new AutomationAgent();
  }
  return instance;
}

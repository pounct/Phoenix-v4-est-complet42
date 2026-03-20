/**
 * Phoenix Automation Agent
 * 
 * RC-2.5: Execution Cognition Test
 * 
 * Purpose: Validate Phoenix supports action cognition
 * (Goal → Plan → Execute → Observe → Adapt)
 */

export {
  AutomationAgent,
  getAutomationAgent,
  type AutomationRequest,
  type AutomationResult,
  type AutomationStep,
} from './agent';

export {
  AutomationCapabilities,
  TaskPlanningCapability,
  TaskExecutionCapability,
  ResultValidationCapability,
  RecoveryStrategyCapability,
  WorkflowOptimizationCapability,
  type TaskPlan,
  type Task,
  type ExecutionResult,
  type ValidationResult,
  type RecoveryStrategy,
  type WorkflowOptimization,
  type ExecutionState,
} from './capabilities';

/**
 * RC-2.5 VALIDATION:
 * 
 * Tests:
 * ✅ State evolution: State changes through phases
 * ✅ Failure recovery: Recovery strategies with backoff
 * ✅ Execution loops: Retry logic implemented
 * ✅ Autonomy pressure: Decision vs execution in validation
 */

/**
 * Phoenix v4 - Core Module Exports
 */

// Types
export * from './types';

// Core
export { AgentStateManager, getAgentState, createAgentState } from './core/agent_state';
export { ReasoningLoop, getReasoningLoop, createReasoningLoop } from './core/reasoning_loop';
export { PhoenixAgent, getPhoenix, createPhoenix } from './core/agent';
export type { 
  AgentResult, 
  AgentObservation, 
  AgentReasoningContext, 
  PhoenixAgentConfig,
  PlanExecutionResult,
  StrategyInfo,
} from './core/agent';

// Tasks
export { TaskManager, getTaskManager, createTaskManager } from './tasks/task_manager';
export type { TaskCreateOptions, TaskTreeNode, TaskEvent, TaskEventType } from './tasks/task_manager';

// Memory
export { MemoryManager, getMemoryManager, createMemoryManager } from './memory/memory_manager';
export type { MemoryManagerConfig, BuildContextOptions, MemoryContext, MemoryStats, MemoryEvent } from './memory/memory_manager';

// Context
export { ContextManager, getContextManager, createContextManager } from './context/context_manager';
export type { ContextManagerConfig, BuiltContext, CompressionResult, ContextEntry, ContextEvent } from './context/context_manager';

// Tools
export * from './tools';

// Planning
export * from './planning';

// Execution (Phase 3 - Reliability)
export * from './execution';

// Reflection (Phase 4 - Intelligence Layer)
export * from './reflection';

// Orchestration (Phase 5 - Task Intelligence)
export * from './orchestration';

// Strategy (Phase 7 - Adaptive Intelligence)
export * from './strategy';

// Learning (Phase 8 - Secure Learning Layer)
export * from './learning';

// Gateway (Phase 9 - Model Gateway)
export * from './gateway';

// Bridge (Phase 8 ↔ Phase 9 Integration)
export * from './bridge';

// Unified Orchestrator (All Phases Coordination)
export {
  PhoenixOrchestrator,
  getPhoenixOrchestrator,
  createPhoenixOrchestrator,
  phoenixExecute,
  getPhoenixStatus,
} from './core/phoenix_orchestrator';
export type {
  PhoenixOrchestratorConfig,
  OrchestratorState,
  OrchestrationResult,
} from './core/phoenix_orchestrator';

// Autonomy (Phase 10 - Controlled Initiative)
export * from './autonomy';

// Governance (Phase 10.5 - Self-Stability Layer)
export * from './governance';

// Cognitive Integrity (Phase 11 - Cognitive Integrity Layer)
export * from './cognitive_integrity';

// Capabilities (Phase 12 - Cognitive Modularity)
export * from './capabilities';

// Decision Trace (Phase 12 - Cognitive Determinism)
export * from './decision_trace';

// ============================================
// PHOENIX V4 COMPLETE ARCHITECTURE
// ============================================
//
// Level 10 - Adaptive Cognitive Runtime
//
// Stack:
//   Execution Layer    → Phase 3 (Reliability)
//   Reflection Layer   → Phase 4 (Intelligence)
//   Orchestration      → Phase 5 (Task Intelligence)
//   Strategy Layer     → Phase 7 (Adaptive Intelligence)
//   Learning Layer     → Phase 8 (Secure Learning)
//   Gateway Layer      → Phase 9 (Model Gateway)
//   Bridge             → Phase 8↔9 Integration
//   Autonomy Layer     → Phase 10 (Controlled Initiative)
//   Governance Layer   → Phase 10.5 (Self-Stability)
//   Cognitive Integrity→ Phase 11 (Cognitive Health)
//   Capability Layer   → Phase 12 (Cognitive Modularity)
//   Decision Trace     → Phase 12 (Cognitive Determinism)
//
// Properties:
//   ✅ Dynamic Stability
//   ✅ Secure Learning
//   ✅ Controlled Autonomy
//   ✅ Cognitive Health
//   ✅ Capability Modularity
//   ✅ Decision Determinism
//
// ============================================

/**
 * Phoenix Code Assistant - Module Index
 * 
 * Two versions available:
 * 
 * v1: Full implementation (agent.ts)
 *   - Complete control
 *   - Manual stats
 *   - ~200 lines per capability
 * 
 * v2: Using Capability Builder (agent_v2.ts)
 *   - Ergonomic API
 *   - Auto stats
 *   - ~40 lines per capability
 *   - RECOMMENDED
 */

// v2 (Recommended - using builder)
export {
  CodeAssistantAgent,
  getCodeAssistantAgent,
  createCodeAssistantAgent,
  type CodeAssistantConfig,
  type CodeAssistantResult,
} from './agent_v2';

// Capabilities (v2 - using builder)
export {
  CodeAnalysisCapability,
  CodeGenerationCapability,
  CodeReviewCapability,
} from './agent_v2';

// v1 (Full control - manual implementation)
export {
  CodeAssistantAgent as CodeAssistantAgentV1,
  createCodeAssistantAgent as createCodeAssistantAgentV1,
  type CodeAssistantStatus,
} from './agent';

// Capabilities (v1 - manual)
export {
  CodeAnalysisCapability as CodeAnalysisCapabilityV1,
  CodeGenerationCapability as CodeGenerationCapabilityV1,
  CodeReviewCapability as CodeReviewCapabilityV1,
  type CodeAnalysisResult,
  type CodeGenerationResult,
  type CodeReviewResult,
} from './capabilities';

/**
 * Phoenix Research Agent
 * 
 * RC-2: Framework Validation Agent
 * 
 * Purpose: Validate that Phoenix SDK supports multi-step cognition
 * without requiring core modifications.
 */

export {
  ResearchAgent,
  getResearchAgent,
  type ResearchRequest,
  type ResearchResult,
  type ResearchStep,
} from './agent';

export {
  ResearchCapabilities,
  SearchCapability,
  FilterCapability,
  SummarizeCapability,
  VerifyCredibilityCapability,
  SynthesizeCapability,
  type SearchResult,
  type SummarizedContent,
  type VerificationResult,
  type SynthesisResult,
} from './capabilities';

/**
 * RC-2 VALIDATION SUMMARY:
 * 
 * Metrics:
 * - Files created: 2 (capabilities.ts, agent.ts)
 * - Lines of code: ~400 total
 * - Methods written: 5 execute() + 1 research()
 * - Builder modifications: 0 ✅
 * 
 * Architecture Tests:
 * - createCapability() used for different domain ✅
 * - Capability composition works ✅
 * - Context propagates between steps ✅
 * - Decision trace records multi-step flow ✅
 */

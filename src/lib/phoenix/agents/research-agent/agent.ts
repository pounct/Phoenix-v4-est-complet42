/**
 * Phoenix Research Agent - Multi-Step Cognitive Flow
 * 
 * RC-2 Test: Does Phoenix support multi-step cognition?
 * 
 * Cognitive Flow:
 *   search → filter → summarize → verify → synthesize
 * 
 * This tests:
 * 1. Capability composition (can capabilities chain?)
 * 2. Context propagation (does context flow between steps?)
 * 3. Strategy granularity (can one task use multiple capabilities?)
 */

import { ResearchCapabilities } from './capabilities';
import type { PhoenixCapability, CapabilityOutput } from '@/lib/phoenix/capabilities';
import { getDecisionTraceManager } from '@/lib/phoenix/decision_trace';

// ============================================
// TYPES
// ============================================

export interface ResearchRequest {
  /** Research query/topic */
  query: string;
  /** Sources to search */
  sources?: string[];
  /** Maximum results per source */
  maxResults?: number;
  /** Minimum credibility threshold */
  minCredibility?: 'high' | 'medium' | 'low';
  /** Include conflict detection */
  detectConflicts?: boolean;
}

export interface ResearchStep {
  capability: string;
  input: Record<string, unknown>;
  output: CapabilityOutput;
  duration: number;
}

export interface ResearchResult {
  /** Original query */
  query: string;
  /** Final synthesis */
  synthesis: {
    topic: string;
    findings: string[];
    conflicts: Array<{ claim: string; sources: string[] }>;
    consensus: string[];
    gaps: string[];
    conclusion: string;
  };
  /** Step-by-step execution trace */
  steps: ResearchStep[];
  /** Total execution time */
  totalDuration: number;
  /** Overall quality score */
  quality: number;
  /** Overall confidence */
  confidence: number;
}

// ============================================
// RESEARCH AGENT
// ============================================

export class ResearchAgent {
  readonly name = 'ResearchAgent';
  readonly version = '1.0.0';
  
  private capabilities: Map<string, PhoenixCapability>;
  private traceManager = getDecisionTraceManager();
  
  constructor() {
    this.capabilities = new Map(Object.entries(ResearchCapabilities));
  }
  
  /**
   * Execute full research flow
   * 
   * Flow: search → filter → summarize → verify → synthesize
   */
  async research(request: ResearchRequest): Promise<ResearchResult> {
    const startTime = Date.now();
    const steps: ResearchStep[] = [];
    let context: Record<string, unknown> = {
      query: request.query,
      sources: request.sources || ['web', 'docs', 'knowledge'],
      maxResults: request.maxResults || 10,
      minCredibility: request.minCredibility || 'medium',
    };
    
    // Start decision trace
    const traceId = this.traceManager.startTrace(
      `Research: ${request.query}`,
      { request }
    );
    
    try {
      // ============================================
      // STEP 1: SEARCH
      // ============================================
      const searchStart = Date.now();
      const searchOutput = await this.executeCapability('search', {
        goal: request.query,
        context,
      });
      steps.push({
        capability: 'search',
        input: { query: request.query },
        output: searchOutput,
        duration: Date.now() - searchStart,
      });
      
      // Propagate context
      if (searchOutput.success) {
        context.results = (searchOutput.result as { results: unknown[] }).results;
        context.query = (searchOutput.result as { query: string }).query;
      }
      
      // ============================================
      // STEP 2: FILTER (optional but recommended)
      // ============================================
      const filterStart = Date.now();
      const filterOutput = await this.executeCapability('filter', {
        goal: `Filter results for ${request.query}`,
        context,
      });
      steps.push({
        capability: 'filter',
        input: { minCredibility: context.minCredibility },
        output: filterOutput,
        duration: Date.now() - filterStart,
      });
      
      // Update context with filtered results
      if (filterOutput.success) {
        context.results = (filterOutput.result as { filtered: unknown[] }).filtered;
      }
      
      // ============================================
      // STEP 3: SUMMARIZE
      // ============================================
      const summarizeStart = Date.now();
      const summarizeOutput = await this.executeCapability('summarize', {
        goal: `Summarize findings for ${request.query}`,
        context,
      });
      steps.push({
        capability: 'summarize',
        input: { resultsCount: Array.isArray(context.results) ? context.results.length : 0 },
        output: summarizeOutput,
        duration: Date.now() - summarizeStart,
      });
      
      // Propagate summaries
      if (summarizeOutput.success) {
        context.summaries = (summarizeOutput.result as { summaries: unknown[] }).summaries;
      }
      
      // ============================================
      // STEP 4: VERIFY CREDIBILITY
      // ============================================
      const verifyStart = Date.now();
      const verifyOutput = await this.executeCapability('verify-credibility', {
        goal: `Verify credibility for ${request.query}`,
        context,
      });
      steps.push({
        capability: 'verify-credibility',
        input: {},
        output: verifyOutput,
        duration: Date.now() - verifyStart,
      });
      
      // Propagate verifications and conflicts
      if (verifyOutput.success) {
        const verifyResult = verifyOutput.result as {
          verifications: unknown[];
          conflicts: unknown[];
          overallCredibility: number;
        };
        context.verifications = verifyResult.verifications;
        context.conflicts = verifyResult.conflicts;
        context.overallCredibility = verifyResult.overallCredibility;
      }
      
      // ============================================
      // STEP 5: SYNTHESIZE
      // ============================================
      const synthesizeStart = Date.now();
      const synthesizeOutput = await this.executeCapability('synthesize', {
        goal: `Synthesize findings for ${request.query}`,
        context,
      });
      steps.push({
        capability: 'synthesize',
        input: {},
        output: synthesizeOutput,
        duration: Date.now() - synthesizeStart,
      });
      
      // End decision trace
      this.traceManager.endTrace(traceId, Date.now() - startTime);
      
      // Calculate overall metrics
      const totalDuration = Date.now() - startTime;
      const quality = steps.reduce((acc, s) => acc + s.output.quality, 0) / steps.length;
      const confidence = steps.reduce((acc, s) => acc + s.output.confidence, 0) / steps.length;
      
      return {
        query: request.query,
        synthesis: synthesizeOutput.success 
          ? synthesizeOutput.result as ResearchResult['synthesis']
          : {
              topic: request.query,
              findings: [],
              conflicts: [],
              consensus: [],
              gaps: [],
              conclusion: 'Synthesis failed',
            },
        steps,
        totalDuration,
        quality,
        confidence,
      };
      
    } catch (error) {
      this.traceManager.endTrace(traceId, Date.now() - startTime);
      
      return {
        query: request.query,
        synthesis: {
          topic: request.query,
          findings: [],
          conflicts: [],
          consensus: [],
          gaps: [],
          conclusion: `Research failed: ${error instanceof Error ? error.message : String(error)}`,
        },
        steps,
        totalDuration: Date.now() - startTime,
        quality: 0,
        confidence: 0,
      };
    }
  }
  
  /**
   * Execute a single capability
   */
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
    
    return capability.execute(input);
  }
  
  /**
   * Get available capabilities
   */
  getCapabilities(): string[] {
    return Array.from(this.capabilities.keys());
  }
  
  /**
   * Get capability statistics
   */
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

let instance: ResearchAgent | null = null;

export function getResearchAgent(): ResearchAgent {
  if (!instance) {
    instance = new ResearchAgent();
  }
  return instance;
}

/**
 * RC-2 VALIDATION:
 * 
 * ✅ Multi-step cognition: 5 capabilities chained
 * ✅ Context propagation: Each step receives previous outputs
 * ✅ Decision trace: Full execution trace recorded
 * ✅ Quality tracking: Per-step and overall metrics
 */

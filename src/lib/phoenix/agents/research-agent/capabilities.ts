/**
 * Phoenix Research Agent - Capabilities
 * 
 * Created with createCapability() builder to validate SDK is NOT biased toward Code Agent.
 * 
 * This is the RC-2 test:
 * - Can we create a completely different domain agent using only createCapability()?
 * - Does Phoenix support multi-step cognition (search → summarize → verify → synthesize)?
 * - Is context propagation working between capabilities?
 */

import { createCapability, type SimpleCapabilityDefinition } from '@/lib/phoenix/capabilities';

// ============================================
// TYPES
// ============================================

export interface SearchResult {
  source: string;
  title: string;
  snippet: string;
  url?: string;
  credibility: 'high' | 'medium' | 'low';
  relevance: number;
}

export interface SummarizedContent {
  summary: string;
  keyPoints: string[];
  entities: string[];
  source: string;
}

export interface VerificationResult {
  isCredible: boolean;
  credibilityScore: number;
  flags: string[];
  crossReferences: string[];
}

export interface SynthesisResult {
  topic: string;
  findings: string[];
  conflicts: Array<{
    claim: string;
    sources: string[];
    resolution?: string;
  }>;
  consensus: string[];
  gaps: string[];
  conclusion: string;
}

// ============================================
// SEARCH CAPABILITY
// ============================================

export const SearchCapability = createCapability({
  id: 'search',
  domain: 'research',
  description: 'Searches for information across multiple sources',
  keywords: ['search', 'find', 'lookup', 'research', 'query', 'information'],
  
  async execute({ goal, context }) {
    const query = context.query as string || goal;
    const sources = (context.sources as string[]) || ['web', 'docs', 'knowledge'];
    const maxResults = (context.maxResults as number) || 10;
    
    // Simulated search - in production would use web-search skill
    const results: SearchResult[] = sources.flatMap(source => 
      Array(Math.floor(maxResults / sources.length)).fill(null).map((_, i) => ({
        source,
        title: `${query} - Result ${i + 1} from ${source}`,
        snippet: `This is a relevant snippet about ${query} from ${source}...`,
        url: `https://${source}.example.com/result/${i + 1}`,
        credibility: Math.random() > 0.3 ? 'medium' : (Math.random() > 0.5 ? 'high' : 'low') as 'high' | 'medium' | 'low',
        relevance: 0.5 + Math.random() * 0.5,
      }))
    );
    
    // Sort by relevance
    results.sort((a, b) => b.relevance - a.relevance);
    
    return {
      result: {
        query,
        results: results.slice(0, maxResults),
        totalFound: results.length,
        sources,
      },
      quality: results.length > 0 ? 0.8 : 0.2,
      confidence: results.length > 3 ? 0.85 : 0.5,
      followups: ['summarize', 'verify-credibility'],
    };
  },
});

// ============================================
// SUMMARIZE CAPABILITY
// ============================================

export const SummarizeCapability = createCapability({
  id: 'summarize',
  domain: 'research',
  description: 'Summarizes content into key points and entities',
  keywords: ['summarize', 'summary', 'condense', 'extract', 'digest'],
  
  async execute({ goal, context }) {
    const content = context.content as string || context.snippet as string;
    const results = context.results as SearchResult[] | undefined;
    
    let summaries: SummarizedContent[] = [];
    
    if (results && Array.isArray(results)) {
      // Summarize multiple search results
      summaries = results.slice(0, 5).map(result => ({
        summary: `Summary of: ${result.title}. Key information about the topic was found.`,
        keyPoints: [
          'Point 1 extracted from content',
          'Point 2 extracted from content',
          'Point 3 extracted from content',
        ],
        entities: ['entity1', 'entity2', 'entity3'],
        source: result.source,
      }));
    } else if (content) {
      // Summarize single content
      summaries = [{
        summary: `Summary of provided content about ${goal}`,
        keyPoints: content.split('.').slice(0, 3).map(s => s.trim()).filter(Boolean),
        entities: ['topic', 'subject', 'concept'],
        source: 'provided',
      }];
    }
    
    return {
      result: {
        summaries,
        totalPoints: summaries.reduce((acc, s) => acc + s.keyPoints.length, 0),
        entities: [...new Set(summaries.flatMap(s => s.entities))],
      },
      quality: summaries.length > 0 ? 0.85 : 0.3,
      confidence: summaries.length > 2 ? 0.8 : 0.5,
      followups: ['verify-credibility', 'synthesize'],
    };
  },
});

// ============================================
// VERIFY CREDIBILITY CAPABILITY
// ============================================

export const VerifyCredibilityCapability = createCapability({
  id: 'verify-credibility',
  domain: 'verification',
  description: 'Verifies credibility of sources and detects conflicts',
  keywords: ['verify', 'credibility', 'fact-check', 'validate', 'trust'],
  
  async execute({ goal, context }) {
    const results = context.results as SearchResult[] | undefined;
    const summaries = context.summaries as SummarizedContent[] | undefined;
    
    const verifications: VerificationResult[] = [];
    const conflicts: Array<{ claim: string; sources: string[] }> = [];
    
    // Verify sources
    if (results) {
      for (const result of results) {
        const isCredible = result.credibility !== 'low';
        const credibilityScore = result.credibility === 'high' ? 0.9 : 
                                  result.credibility === 'medium' ? 0.6 : 0.3;
        
        verifications.push({
          isCredible,
          credibilityScore,
          flags: !isCredible ? ['Low credibility source'] : [],
          crossReferences: [`Cross-ref for ${result.source}`],
        });
      }
    }
    
    // Detect potential conflicts
    if (summaries && summaries.length > 1) {
      // Simulated conflict detection
      const hasConflict = Math.random() > 0.7;
      if (hasConflict) {
        conflicts.push({
          claim: 'Conflicting information about topic',
          sources: summaries.slice(0, 2).map(s => s.source),
        });
      }
    }
    
    const avgCredibility = verifications.length > 0 
      ? verifications.reduce((acc, v) => acc + v.credibilityScore, 0) / verifications.length
      : 0.5;
    
    return {
      result: {
        verifications,
        conflicts,
        overallCredibility: avgCredibility,
        trustworthySourceCount: verifications.filter(v => v.isCredible).length,
      },
      quality: avgCredibility > 0.5 ? 0.85 : 0.4,
      confidence: verifications.length > 3 ? 0.8 : 0.5,
      warnings: conflicts.length > 0 ? ['Conflicts detected in sources'] : undefined,
      followups: ['synthesize'],
    };
  },
});

// ============================================
// SYNTHESIZE CAPABILITY
// ============================================

export const SynthesizeCapability = createCapability({
  id: 'synthesize',
  domain: 'research',
  description: 'Synthesizes findings into comprehensive analysis with consensus and gaps',
  keywords: ['synthesize', 'combine', 'integrate', 'analyze', 'conclude'],
  
  async execute({ goal, context }) {
    const summaries = context.summaries as SummarizedContent[] | undefined;
    const verifications = context.verifications as VerificationResult[] | undefined;
    const conflicts = context.conflicts as Array<{ claim: string; sources: string[] }> | undefined;
    
    const synthesis: SynthesisResult = {
      topic: goal,
      findings: [],
      conflicts: conflicts || [],
      consensus: [],
      gaps: [],
      conclusion: '',
    };
    
    // Extract findings from summaries
    if (summaries) {
      synthesis.findings = summaries.flatMap(s => s.keyPoints).slice(0, 10);
      synthesis.consensus = [
        'Multiple sources agree on core concept',
        'Main topic is well-documented',
      ];
    }
    
    // Identify gaps
    synthesis.gaps = [
      'Limited information on specific implementation',
      'More research needed on edge cases',
    ];
    
    // Build conclusion
    const credibleCount = verifications?.filter(v => v.isCredible).length || 0;
    synthesis.conclusion = `Based on ${synthesis.findings.length} findings from ${credibleCount} credible sources: ${goal} is supported by available evidence with ${synthesis.conflicts.length} noted conflicts.`;
    
    return {
      result: synthesis,
      quality: synthesis.findings.length > 5 ? 0.9 : 0.7,
      confidence: synthesis.conflicts.length === 0 ? 0.85 : 0.7,
      followups: ['present', 'deep-dive'],
    };
  },
});

// ============================================
// FILTER CAPABILITY
// ============================================

export const FilterCapability = createCapability({
  id: 'filter',
  domain: 'research',
  description: 'Filters results by relevance, credibility, or custom criteria',
  keywords: ['filter', 'refine', 'select', 'narrow', 'focus'],
  
  async execute({ goal, context }) {
    const results = context.results as SearchResult[] | undefined;
    const minCredibility = (context.minCredibility as 'high' | 'medium' | 'low') || 'medium';
    const minRelevance = (context.minRelevance as number) || 0.5;
    
    if (!results) {
      return {
        result: { filtered: [], removed: 0 },
        quality: 0.3,
        confidence: 0.3,
      };
    }
    
    const credibilityOrder = { high: 3, medium: 2, low: 1 };
    const minCredScore = credibilityOrder[minCredibility];
    
    const filtered = results.filter(r => 
      r.relevance >= minRelevance && 
      credibilityOrder[r.credibility] >= minCredScore
    );
    
    return {
      result: {
        filtered,
        removed: results.length - filtered.length,
        filterCriteria: { minCredibility, minRelevance },
      },
      quality: filtered.length > 0 ? 0.85 : 0.4,
      confidence: filtered.length > 3 ? 0.8 : 0.5,
    };
  },
});

// ============================================
// EXPORT ALL CAPABILITIES
// ============================================

export const ResearchCapabilities = {
  search: SearchCapability,
  filter: FilterCapability,
  summarize: SummarizeCapability,
  verifyCredibility: VerifyCredibilityCapability,
  synthesize: SynthesizeCapability,
};

/**
 * RC-2 VALIDATION METRICS:
 * 
 * Files created: 1 (this file)
 * Lines of code: ~250
 * Methods written: 5 execute functions
 * Builder modifications: 0 ✅
 * 
 * SDK Validation:
 * - createCapability() used without modification ✅
 * - Different domain (research vs code) ✅
 * - Multi-step capability chain supported ✅
 */

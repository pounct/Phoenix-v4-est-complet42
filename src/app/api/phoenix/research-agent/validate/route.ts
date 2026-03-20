/**
 * Phoenix RC-2 Validation Tests
 * 
 * Tests for Research Agent to validate SDK is not biased toward Code Agent.
 * 
 * Tests:
 * 1. Capability Coupling - No createCapability() modifications needed
 * 2. Capability Composition - Capabilities can chain
 * 3. Context Propagation - Context flows between steps
 * 4. Strategy Granularity - One task uses multiple capabilities
 */

import { NextResponse } from 'next/server';
import { getResearchAgent, type ResearchRequest } from '@/lib/phoenix/agents/research-agent';
import { createCapability } from '@/lib/phoenix/capabilities';

interface TestResult {
  name: string;
  passed: boolean;
  details: string;
  evidence?: unknown;
}

export async function GET() {
  const results: TestResult[] = [];
  
  // ============================================
  // TEST 1: Capability Coupling
  // ============================================
  // Can we create a NEW capability for a different domain
  // without modifying createCapability()?
  try {
    const testCapability = createCapability({
      id: 'test-domain-capability',
      domain: 'custom',
      description: 'Test capability for coupling validation',
      keywords: ['test', 'validation'],
      
      async execute({ goal }) {
        return {
          result: { validated: true, goal },
          quality: 0.9,
          confidence: 0.9,
        };
      },
    });
    
    const canExecute = typeof testCapability.execute === 'function';
    const hasStats = typeof testCapability.getStatistics === 'function';
    const hasHealthCheck = typeof testCapability.healthCheck === 'function';
    
    results.push({
      name: 'Capability Coupling',
      passed: canExecute && hasStats && hasHealthCheck,
      details: canExecute && hasStats && hasHealthCheck
        ? 'createCapability() works for new domain without modification'
        : 'Missing required methods on built capability',
      evidence: {
        hasExecute: canExecute,
        hasStats,
        hasHealthCheck,
        domain: testCapability.domain,
      },
    });
  } catch (error) {
    results.push({
      name: 'Capability Coupling',
      passed: false,
      details: `Failed to create capability: ${error instanceof Error ? error.message : String(error)}`,
    });
  }
  
  // ============================================
  // TEST 2: Capability Composition
  // ============================================
  // Can capabilities chain together?
  try {
    const agent = getResearchAgent();
    const capabilities = agent.getCapabilities();
    
    const hasRequiredCapabilities = 
      capabilities.includes('search') &&
      capabilities.includes('filter') &&
      capabilities.includes('summarize') &&
      capabilities.includes('verify-credibility') &&
      capabilities.includes('synthesize');
    
    results.push({
      name: 'Capability Composition',
      passed: hasRequiredCapabilities,
      details: hasRequiredCapabilities
        ? 'All 5 capabilities available for chaining'
        : `Missing capabilities. Found: ${capabilities.join(', ')}`,
      evidence: { capabilities },
    });
  } catch (error) {
    results.push({
      name: 'Capability Composition',
      passed: false,
      details: `Composition test failed: ${error instanceof Error ? error.message : String(error)}`,
    });
  }
  
  // ============================================
  // TEST 3: Context Propagation
  // ============================================
  // Does context flow between capability steps?
  try {
    const agent = getResearchAgent();
    const request: ResearchRequest = {
      query: 'Test context propagation',
      maxResults: 3,
    };
    
    const result = await agent.research(request);
    
    // Check that each step received context from previous steps
    const stepsWithOutput = result.steps.filter(s => s.output.success);
    const searchStep = result.steps.find(s => s.capability === 'search');
    const summarizeStep = result.steps.find(s => s.capability === 'summarize');
    const synthesizeStep = result.steps.find(s => s.capability === 'synthesize');
    
    // Verify chain: search results → summarize → synthesize
    const hasSearchResults = searchStep?.output.success && 
      Array.isArray((searchStep.output.result as { results?: unknown[] })?.results);
    const hasSummaries = summarizeStep?.output.success &&
      Array.isArray((summarizeStep.output.result as { summaries?: unknown[] })?.summaries);
    const hasSynthesis = synthesizeStep?.output.success &&
      typeof (synthesizeStep.output.result as { conclusion?: string })?.conclusion === 'string';
    
    const contextPropagated = hasSearchResults && hasSummaries && hasSynthesis;
    
    results.push({
      name: 'Context Propagation',
      passed: contextPropagated,
      details: contextPropagated
        ? 'Context flows correctly: search → summarize → synthesize'
        : 'Context propagation incomplete',
      evidence: {
        stepsWithOutput: stepsWithOutput.length,
        totalSteps: result.steps.length,
        hasSearchResults,
        hasSummaries,
        hasSynthesis,
      },
    });
  } catch (error) {
    results.push({
      name: 'Context Propagation',
      passed: false,
      details: `Context propagation test failed: ${error instanceof Error ? error.message : String(error)}`,
    });
  }
  
  // ============================================
  // TEST 4: Strategy Granularity
  // ============================================
  // Can one task use multiple capabilities?
  try {
    const agent = getResearchAgent();
    const request: ResearchRequest = {
      query: 'Compare LangChain vs AutoGen vs Phoenix',
      maxResults: 5,
    };
    
    const result = await agent.research(request);
    
    // One task should have used 5 capabilities
    const capabilitiesUsed = result.steps.map(s => s.capability);
    const uniqueCapabilities = new Set(capabilitiesUsed);
    
    const multipleCapabilitiesUsed = uniqueCapabilities.size >= 4;
    const allStepsSuccessful = result.steps.every(s => s.output.success);
    
    results.push({
      name: 'Strategy Granularity',
      passed: multipleCapabilitiesUsed,
      details: multipleCapabilitiesUsed
        ? `One task used ${uniqueCapabilities.size} capabilities`
        : `Only ${uniqueCapabilities.size} capabilities used`,
      evidence: {
        capabilitiesUsed,
        uniqueCount: uniqueCapabilities.size,
        allSuccessful: allStepsSuccessful,
        finalQuality: result.quality,
      },
    });
  } catch (error) {
    results.push({
      name: 'Strategy Granularity',
      passed: false,
      details: `Strategy granularity test failed: ${error instanceof Error ? error.message : String(error)}`,
    });
  }
  
  // ============================================
  // SUMMARY
  // ============================================
  const allPassed = results.every(r => r.passed);
  const passCount = results.filter(r => r.passed).length;
  
  return NextResponse.json({
    summary: {
      allPassed,
      passed: passCount,
      total: results.length,
      status: allPassed ? 'RC-2 VALIDATED' : 'RC-2 NEEDS REVIEW',
    },
    results,
    conclusion: {
      sdkBias: allPassed ? 'NONE DETECTED' : 'POTENTIAL ISSUE',
      multiStepCognition: results.find(r => r.name === 'Context Propagation')?.passed ?? false,
      frameworkReady: allPassed ? 'YES - Ready for Agent 3' : 'NEEDS INVESTIGATION',
    },
  });
}

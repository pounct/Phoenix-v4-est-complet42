/**
 * Phoenix v4 - Cognitive Integrity API Test Endpoint
 * 
 * Tests the Phase 11 Cognitive Integrity Layer
 */

import { NextRequest, NextResponse } from 'next/server';
import {
  getCognitiveIntegrityController,
  getFailureAnalyzer,
  getDecisionReviewer,
  getCognitiveHealthCalculator,
  runArchitectureTests,
  runGuardTests,
  getCompleteIntegrityStatus,
  isCognitivelyHealthy,
  quickCognitiveCheck,
} from '@/lib/phoenix/cognitive_integrity';

export async function GET(request: NextRequest) {
  const action = request.nextUrl.searchParams.get('action') ?? 'status';
  
  try {
    switch (action) {
      case 'status':
        return handleStatus();
      
      case 'health':
        return handleHealth();
      
      case 'quick-check':
        return handleQuickCheck();
      
      case 'failures':
        return handleFailures(request);
      
      case 'patterns':
        return handlePatterns();
      
      case 'decisions':
        return handleDecisions(request);
      
      case 'test-architecture':
        return handleTestArchitecture(request);
      
      case 'test-guards':
        return handleTestGuards();
      
      case 'demo-failure':
        return handleDemoFailure();
      
      case 'demo-decision':
        return handleDemoDecision();
      
      case 'demo-stress':
        return handleDemoStress();
      
      default:
        return NextResponse.json({ error: 'Unknown action' }, { status: 400 });
    }
  } catch (error) {
    return NextResponse.json({
      error: error instanceof Error ? error.message : 'Unknown error',
    }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { action } = body;
    
    switch (action) {
      case 'record-failure':
        return handleRecordFailure(body);
      
      case 'record-decision':
        return handleRecordDecision(body);
      
      case 'record-recovery':
        return handleRecordRecovery(body);
      
      default:
        return NextResponse.json({ error: 'Unknown action' }, { status: 400 });
    }
  } catch (error) {
    return NextResponse.json({
      error: error instanceof Error ? error.message : 'Unknown error',
    }, { status: 500 });
  }
}

// ============================================
// HANDLERS
// ============================================

function handleStatus() {
  const status = getCompleteIntegrityStatus();
  
  return NextResponse.json({
    success: true,
    status,
    timestamp: new Date(),
  });
}

function handleHealth() {
  const health = isCognitivelyHealthy();
  const detailedHealth = getCognitiveHealthCalculator().calculateHealth();
  
  return NextResponse.json({
    success: true,
    summary: health,
    detailed: {
      overallScore: detailedHealth.overallScore,
      status: detailedHealth.status,
      alertLevel: detailedHealth.alertLevel,
      shouldSlowDown: detailedHealth.shouldSlowDown,
      slowDownReason: detailedHealth.slowDownReason,
      components: detailedHealth.components,
      pressure: detailedHealth.pressure,
      recoveryAbility: {
        overallRecoveryRate: detailedHealth.recoveryAbility.overallRecoveryRate,
        avgRecoveryTimeMs: detailedHealth.recoveryAbility.avgRecoveryTimeMs,
        resilienceScore: detailedHealth.recoveryAbility.resilienceScore,
      },
      recommendations: detailedHealth.recommendations,
    },
    timestamp: new Date(),
  });
}

function handleQuickCheck() {
  const check = quickCognitiveCheck();
  
  return NextResponse.json({
    success: true,
    check,
    timestamp: new Date(),
  });
}

function handleFailures(request: NextRequest) {
  const limit = parseInt(request.nextUrl.searchParams.get('limit') ?? '20');
  const analyzer = getFailureAnalyzer();
  
  const failures = analyzer.getFailures(limit);
  const metrics = analyzer.getMetrics();
  
  return NextResponse.json({
    success: true,
    failures,
    metrics,
    timestamp: new Date(),
  });
}

function handlePatterns() {
  const analyzer = getFailureAnalyzer();
  const patterns = analyzer.getPatterns();
  
  return NextResponse.json({
    success: true,
    patterns,
    timestamp: new Date(),
  });
}

function handleDecisions(request: NextRequest) {
  const limit = parseInt(request.nextUrl.searchParams.get('limit') ?? '20');
  const reviewer = getDecisionReviewer();
  
  const reviews = reviewer.getReviews(limit);
  const stats = reviewer.getStatistics();
  const suggestions = reviewer.getImprovementSuggestions();
  
  return NextResponse.json({
    success: true,
    reviews,
    statistics: stats,
    suggestions,
    timestamp: new Date(),
  });
}

function handleTestArchitecture(request: NextRequest) {
  const failureCount = parseInt(request.nextUrl.searchParams.get('failures') ?? '50');
  
  const results = runArchitectureTests({
    errorAccumulation: { failureCount },
    strategyCorruption: { badSignalCount: 30 },
    cognitiveStress: { stressIterations: 50 },
  });
  
  return NextResponse.json({
    success: true,
    passed: results.passed,
    passedCount: results.passedCount,
    failedCount: results.failedCount,
    overallScore: results.overallScore,
    results: results.results.map(r => ({
      name: r.name,
      passed: r.passed,
      duration: r.duration,
      details: r.details,
      metrics: r.metrics,
      errors: r.errors,
    })),
    timestamp: results.timestamp,
  });
}

function handleTestGuards() {
  const results = runGuardTests();
  
  return NextResponse.json({
    success: true,
    passed: results.passed,
    passedCount: results.passedCount,
    failedCount: results.failedCount,
    overallScore: results.overallScore,
    results: results.results.map(r => ({
      name: r.name,
      passed: r.passed,
      duration: r.duration,
      details: r.details,
      metrics: r.metrics,
      errors: r.errors,
    })),
    timestamp: results.timestamp,
  });
}

function handleDemoFailure() {
  const controller = getCognitiveIntegrityController();
  
  // Simulate various failure types
  const failureTypes = [
    { category: 'timeout', error: 'Request timed out after 30 seconds' },
    { category: 'hallucination', error: 'Generated incorrect information about dates' },
    { category: 'planning_failure', error: 'Task decomposition failed - subtasks too complex' },
    { category: 'strategy_mismatch', error: 'Fast strategy used for complex analytical task' },
  ];
  
  const type = failureTypes[Math.floor(Math.random() * failureTypes.length)];
  
  const failure = controller.recordFailure({
    goal: 'Demo goal: Analyze user data and generate report',
    strategy: 'deep',
    model: 'reasoning',
    executionId: `demo-${Date.now()}`,
    error: type.error,
    costIncurred: Math.random() * 0.05,
    timeLostMs: 1000 + Math.random() * 5000,
    downstreamImpact: ['Report generation delayed', 'User notification pending'],
  });
  
  // Get recovery suggestion
  const suggestion = controller.getRecoverySuggestion(failure.id);
  
  return NextResponse.json({
    success: true,
    message: 'Demo failure recorded',
    failure: {
      id: failure.id,
      category: failure.category,
      severity: failure.severity,
      error: failure.error,
    },
    recoverySuggestion: suggestion,
    timestamp: new Date(),
  });
}

function handleDemoDecision() {
  const controller = getCognitiveIntegrityController();
  
  // Simulate a decision review
  const review = controller.recordDecision({
    decision: 'Choose strategy for complex analytical task',
    context: { taskComplexity: 'high', timeConstraint: 'moderate' },
    options: ['fast', 'deep', 'react', 'verification'],
    chosenOption: 'fast',  // Suboptimal choice
    reasoning: 'Selected fast strategy due to time pressure, but task complexity suggests deep analysis needed',
    outcome: 'partial',
    outcomeQuality: 0.45,
    strategy: 'fast',
    model: 'fast',
  });
  
  return NextResponse.json({
    success: true,
    message: 'Demo decision recorded',
    review: {
      id: review.id,
      decision: review.decision,
      wasOptimal: review.wasOptimal,
      betterOptions: review.betterOptions,
      reasoningGaps: review.reasoningGaps,
      biasesDetected: review.biasesDetected,
      lessonLearned: review.lessonLearned,
    },
    timestamp: new Date(),
  });
}

function handleDemoStress() {
  const controller = getCognitiveIntegrityController();
  const healthCalculator = getCognitiveHealthCalculator();
  
  // Simulate stress conditions
  for (let i = 0; i < 30; i++) {
    controller.recordExecution({
      goal: `Stress test ${i}`,
      strategy: ['fast', 'deep', 'react'][i % 3] as 'fast' | 'deep' | 'react',
      model: 'reasoning',
      executionId: `stress-${i}`,
      success: Math.random() > 0.6,  // 40% success rate
      quality: 0.3 + Math.random() * 0.4,
      wasAutonomous: Math.random() > 0.5,
      wasExploration: Math.random() > 0.7,
    });
    
    controller.recordAdjustment({
      type: 'strategy',
      magnitude: 0.1 + Math.random() * 0.15,
    });
  }
  
  const health = healthCalculator.calculateHealth();
  
  return NextResponse.json({
    success: true,
    message: 'Stress simulation completed',
    health: {
      overallScore: health.overallScore,
      status: health.status,
      shouldSlowDown: health.shouldSlowDown,
      slowDownReason: health.slowDownReason,
      pressure: health.pressure,
    },
    timestamp: new Date(),
  });
}

function handleRecordFailure(body: Record<string, unknown>) {
  const controller = getCognitiveIntegrityController();
  
  const failure = controller.recordFailure({
    goal: body.goal as string,
    strategy: body.strategy as 'fast' | 'deep' | 'react' | 'research' | 'verification',
    model: body.model as 'fast' | 'reasoning' | 'long_context' | 'precise' | 'cheap',
    executionId: body.executionId as string,
    error: body.error as string,
    context: body.context as Record<string, unknown>,
    costIncurred: body.costIncurred as number,
    timeLostMs: body.timeLostMs as number,
    downstreamImpact: body.downstreamImpact as string[],
  });
  
  return NextResponse.json({
    success: true,
    failureId: failure.id,
    category: failure.category,
    severity: failure.severity,
    timestamp: new Date(),
  });
}

function handleRecordDecision(body: Record<string, unknown>) {
  const controller = getCognitiveIntegrityController();
  
  const review = controller.recordDecision({
    decision: body.decision as string,
    context: body.context as Record<string, unknown>,
    options: body.options as string[],
    chosenOption: body.chosenOption as string,
    reasoning: body.reasoning as string,
    outcome: body.outcome as 'success' | 'partial' | 'failure',
    outcomeQuality: body.outcomeQuality as number,
    strategy: body.strategy as 'fast' | 'deep' | 'react' | 'research' | 'verification',
    model: body.model as 'fast' | 'reasoning' | 'long_context' | 'precise' | 'cheap',
  });
  
  return NextResponse.json({
    success: true,
    reviewId: review.id,
    wasOptimal: review.wasOptimal,
    biasesDetected: review.biasesDetected,
    lessonLearned: review.lessonLearned,
    timestamp: new Date(),
  });
}

function handleRecordRecovery(body: Record<string, unknown>) {
  const controller = getCognitiveIntegrityController();
  
  const result = controller.recordRecovery(body.failureId as string, {
    method: body.method as string,
    recoveryTimeMs: body.recoveryTimeMs as number,
    recoveryCost: body.recoveryCost as number,
  });
  
  return NextResponse.json({
    success: result,
    failureId: body.failureId,
    timestamp: new Date(),
  });
}

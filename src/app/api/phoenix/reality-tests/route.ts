/**
 * Phoenix v4 - RC-4 Runtime Reality Tests API
 * 
 * THE 4 TESTS THAT DETECT FAKE PRODUCTION READINESS
 * 
 * These tests validate Phoenix against REAL runtime challenges:
 *   - Concurrency stress (race conditions, state corruption)
 *   - Long running behavior (memory leaks, state drift)
 *   - Tool degradation (tools don't crash, they become "bad")
 *   - Emergent behavior (evolution vs static replay)
 * 
 * Endpoints:
 *   GET  /api/phoenix/reality-tests              - Run all reality tests
 *   GET  /api/phoenix/reality-tests?test=A       - Run specific test (A, B, C, D)
 *   GET  /api/phoenix/reality-tests?action=quick - Quick reality test
 *   POST /api/phoenix/reality-tests              - Run with options
 */

import { NextRequest, NextResponse } from 'next/server';
import {
  runRuntimeRealityTests,
  runConcurrencyStressTest,
  runLongRunningTest,
  runToolFailureRealityTest,
  runEmergentBehaviorTest,
  quickRealityTest,
  classifyRuntimeReality,
} from '@/lib/phoenix/__tests__/runtime_reality_tests';

export async function GET(request: NextRequest) {
  const searchParams = request.nextUrl.searchParams;
  const action = searchParams.get('action') || 'run';
  const testId = searchParams.get('test')?.toUpperCase();
  const concurrencyAgents = searchParams.get('agents') ? 
    parseInt(searchParams.get('agents')!, 10) : 50;
  const longRunCycles = searchParams.get('cycles') ? 
    parseInt(searchParams.get('cycles')!, 10) : 1000;

  try {
    // Quick test mode
    if (action === 'quick') {
      const result = await quickRealityTest();
      return NextResponse.json({
        success: result.success,
        summary: result.summary,
        maturity: result.maturity,
        details: result.details,
      });
    }

    // Run specific test
    if (testId) {
      let result;
      
      switch (testId) {
        case 'A':
          result = await runConcurrencyStressTest(concurrencyAgents);
          break;
        case 'B':
          result = await runLongRunningTest(longRunCycles);
          break;
        case 'C':
          result = await runToolFailureRealityTest();
          break;
        case 'D':
          result = await runEmergentBehaviorTest();
          break;
        default:
          return NextResponse.json(
            { error: 'Invalid test ID. Use A, B, C, or D.' },
            { status: 400 }
          );
      }

      return NextResponse.json({
        success: result.passed,
        test: {
          name: result.name,
          passed: result.passed,
          duration: result.duration,
          metrics: result.metrics,
          warnings: result.warnings,
          invariantViolations: result.invariantViolations,
          error: result.error,
          detailsPreview: result.details.slice(0, 15).join('\n'),
        },
        fullDetails: result.details,
      });
    }

    // Run all tests
    if (action === 'run' || action === 'all') {
      const suite = await runRuntimeRealityTests({
        concurrencyAgents,
        longRunCycles,
      });
      const classification = classifyRuntimeReality(suite);

      return NextResponse.json({
        success: suite.passed,
        summary: {
          totalTests: suite.totalTests,
          passedTests: suite.passedTests,
          failedTests: suite.failedTests,
          duration: suite.results.reduce((sum, r) => sum + r.duration, 0),
          assessment: suite.overallAssessment,
        },
        runtimeMaturity: suite.runtimeMaturity,
        invariantStatus: suite.invariantStatus,
        classification,
        results: suite.results.map(r => ({
          name: r.name,
          passed: r.passed,
          duration: r.duration,
          metrics: r.metrics,
          warnings: r.warnings,
          invariantViolations: r.invariantViolations,
          error: r.error,
        })),
        timestamp: suite.timestamp,
      });
    }

    // Status/info
    if (action === 'status' || action === 'info') {
      return NextResponse.json({
        name: 'Phoenix v4 Runtime Reality Tests',
        description: 'The 4 tests that detect fake production readiness',
        philosophy: {
          principle: 'Architecture tests passed ≠ Production ready',
          progression: [
            'Architecture validity',
            'Runtime stability',
            'Runtime resilience',
            'Runtime scalability',
            'Production readiness',
          ],
          currentStatus: 'Between Architecture validity and early runtime stability',
        },
        tests: [
          {
            id: 'A',
            name: 'Concurrency Stress Test',
            purpose: 'Can 50 agents run in parallel without corruption?',
            detects: ['Race conditions', 'State corruption', 'Memory leaks', 'Deadlocks'],
          },
          {
            id: 'B',
            name: 'Long Running Agent Test',
            purpose: 'Can agent run 1000 cycles without degradation?',
            detects: ['Memory growth', 'State drift', 'Decision degradation', 'Performance decay'],
          },
          {
            id: 'C',
            name: 'Tool Failure Reality Test',
            purpose: 'How does runtime handle degraded tools?',
            detects: ['Tool timeout handling', 'Garbage response handling', 'Partial failure recovery'],
          },
          {
            id: 'D',
            name: 'Emergent Behavior Test',
            purpose: 'Does behavior evolve or static replay?',
            detects: ['Adaptation capability', 'Strategy evolution', 'Learning behavior'],
          },
        ],
        missingInvariants: [
          {
            id: 6,
            name: 'Temporal Stability',
            description: 'Runtime must guarantee behavior stability over time, not just correct behavior once',
          },
          {
            id: 7,
            name: 'Resource Boundaries',
            description: 'Runtime must control memory, execution time, retry explosion, trace growth',
          },
        ],
        maturityLevels: {
          'PRODUCTION READY': 'score >= 0.9, ready for SDK',
          'ADVANCED RUNTIME PROTOTYPE': 'score >= 0.75, pre-SDK',
          'BASIC RUNTIME': 'score >= 0.5, experimental',
          'NOT A RUNTIME': 'score < 0.5, prototype',
        },
        endpoints: {
          'GET /api/phoenix/reality-tests': 'Run all reality tests',
          'GET /api/phoenix/reality-tests?test=A': 'Run concurrency test',
          'GET /api/phoenix/reality-tests?test=B': 'Run long running test',
          'GET /api/phoenix/reality-tests?test=C': 'Run tool failure test',
          'GET /api/phoenix/reality-tests?test=D': 'Run emergent behavior test',
          'GET /api/phoenix/reality-tests?action=quick': 'Quick test (faster)',
          'POST /api/phoenix/reality-tests': 'Run with options',
        },
      });
    }

    return NextResponse.json({ error: 'Unknown action' }, { status: 400 });

  } catch (error) {
    return NextResponse.json(
      {
        error: 'Reality test execution failed',
        message: error instanceof Error ? error.message : String(error),
        stack: error instanceof Error ? error.stack : undefined,
      },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}));
    const { 
      mode = 'full', 
      verbose = false,
      concurrencyAgents = 50,
      longRunCycles = 1000,
    } = body;

    if (mode === 'quick') {
      const result = await quickRealityTest();
      return NextResponse.json({
        success: result.success,
        ...result,
      });
    }

    // Full test suite
    const suite = await runRuntimeRealityTests({
      concurrencyAgents,
      longRunCycles,
    });
    const classification = classifyRuntimeReality(suite);

    const response: Record<string, unknown> = {
      success: suite.passed,
      summary: {
        totalTests: suite.totalTests,
        passedTests: suite.passedTests,
        failedTests: suite.failedTests,
        duration: suite.results.reduce((sum, r) => sum + r.duration, 0),
        assessment: suite.overallAssessment,
      },
      runtimeMaturity: suite.runtimeMaturity,
      invariantStatus: suite.invariantStatus,
      classification,
      results: suite.results.map(r => ({
        name: r.name,
        passed: r.passed,
        duration: r.duration,
        metrics: r.metrics,
        warnings: r.warnings,
        invariantViolations: r.invariantViolations,
        error: r.error,
        details: verbose ? r.details : r.details.slice(0, 10),
      })),
      timestamp: suite.timestamp,
    };

    // Add SDK readiness assessment
    response.sdkReadiness = {
      ready: classification.sdkReady,
      score: classification.maturity,
      blockers: suite.results
        .filter(r => !r.passed)
        .map(r => r.name),
      invariantBlockers: [
        ...(!suite.invariantStatus.temporalStability ? ['Temporal Stability'] : []),
        ...(!suite.invariantStatus.resourceBoundaries ? ['Resource Boundaries'] : []),
      ],
      recommendations: classification.recommendations,
    };

    return NextResponse.json(response);

  } catch (error) {
    return NextResponse.json(
      {
        error: 'Reality test execution failed',
        message: error instanceof Error ? error.message : String(error),
      },
      { status: 500 }
    );
  }
}

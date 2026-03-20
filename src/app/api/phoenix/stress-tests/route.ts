/**
 * Phoenix v4 - RC-3 Runtime Stress Tests API
 * 
 * THE 3 CRITICAL TESTS THAT DETECT FAKE RUNTIMES
 * 
 * Endpoints:
 *   GET  /api/phoenix/stress-tests           - Run all stress tests
 *   GET  /api/phoenix/stress-tests?test=1    - Run specific test (1, 2, or 3)
 *   POST /api/phoenix/stress-tests           - Run tests with options
 */

import { NextRequest, NextResponse } from 'next/server';
import {
  runRuntimeStressTests,
  runCapabilitySwapTest,
  runCognitiveLoopTest,
  runCrossCapabilityMemoryTest,
  quickStressTest,
  classifyRuntime,
} from '@/lib/phoenix/__tests__/runtime_stress_tests';

export async function GET(request: NextRequest) {
  const searchParams = request.nextUrl.searchParams;
  const action = searchParams.get('action') || 'run';
  const testId = searchParams.get('test');

  try {
    // Quick test mode
    if (action === 'quick') {
      const result = await quickStressTest();
      return NextResponse.json({
        success: true,
        ...result,
      });
    }

    // Run specific test
    if (testId) {
      const testNum = parseInt(testId, 10);
      let result;

      switch (testNum) {
        case 1:
          result = await runCapabilitySwapTest();
          break;
        case 2:
          result = await runCognitiveLoopTest();
          break;
        case 3:
          result = await runCrossCapabilityMemoryTest();
          break;
        default:
          return NextResponse.json(
            { error: 'Invalid test ID. Use 1, 2, or 3.' },
            { status: 400 }
          );
      }

      return NextResponse.json({
        success: result.passed,
        test: result,
        classification: classifyRuntime({
          suiteName: 'Single Test',
          passed: result.passed,
          totalTests: 1,
          passedTests: result.passed ? 1 : 0,
          failedTests: result.passed ? 0 : 1,
          results: [result],
          overallAssessment: result.passed ? 'Test passed' : 'Test failed',
          timestamp: new Date(),
        }),
      });
    }

    // Run all tests
    if (action === 'run' || action === 'all') {
      const suite = await runRuntimeStressTests();
      const classification = classifyRuntime(suite);

      return NextResponse.json({
        success: suite.passed,
        summary: {
          totalTests: suite.totalTests,
          passedTests: suite.passedTests,
          failedTests: suite.failedTests,
          duration: suite.results.reduce((sum, r) => sum + r.duration, 0),
          assessment: suite.overallAssessment,
        },
        classification,
        results: suite.results.map(r => ({
          name: r.name,
          passed: r.passed,
          duration: r.duration,
          metrics: r.metrics,
          error: r.error,
          detailsPreview: r.details.slice(0, 10).join('\n'),
        })),
        fullResults: suite.results,
        timestamp: suite.timestamp,
      });
    }

    // Status/info
    if (action === 'status' || action === 'info') {
      return NextResponse.json({
        name: 'Phoenix v4 Runtime Stress Tests',
        description: 'The 3 critical tests that detect fake runtimes',
        tests: [
          {
            id: 1,
            name: 'Capability Swap Test',
            purpose: 'Can I remove a capability without breaking the agent?',
            tests: 'Modular runtime vs disguised workflow engine',
          },
          {
            id: 2,
            name: 'Cognitive Loop Test',
            purpose: 'Can agent modify its own plan during execution?',
            tests: 'Dynamic cognition vs pipeline cognition',
            note: 'THE MOST IMPORTANT TEST - 90% of DIY frameworks fail this',
          },
          {
            id: 3,
            name: 'Cross Capability Memory Test',
            purpose: 'Can capabilities share evolving cognition state?',
            tests: 'Shared state vs isolated capabilities',
          },
        ],
        endpoints: {
          'GET /api/phoenix/stress-tests': 'Run all stress tests',
          'GET /api/phoenix/stress-tests?test=1': 'Run test 1 only',
          'GET /api/phoenix/stress-tests?test=2': 'Run test 2 only',
          'GET /api/phoenix/stress-tests?test=3': 'Run test 3 only',
          'GET /api/phoenix/stress-tests?action=quick': 'Quick summary',
          'POST /api/phoenix/stress-tests': 'Run with options',
        },
      });
    }

    return NextResponse.json({ error: 'Unknown action' }, { status: 400 });

  } catch (error) {
    return NextResponse.json(
      {
        error: 'Stress test execution failed',
        message: error instanceof Error ? error.message : String(error),
      },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}));
    const { mode = 'full', verbose = false } = body;

    if (mode === 'quick') {
      const result = await quickStressTest();
      return NextResponse.json({
        success: result.success,
        ...result,
      });
    }

    // Full test suite
    const suite = await runRuntimeStressTests();
    const classification = classifyRuntime(suite);

    const response: Record<string, unknown> = {
      success: suite.passed,
      summary: {
        totalTests: suite.totalTests,
        passedTests: suite.passedTests,
        failedTests: suite.failedTests,
        duration: suite.results.reduce((sum, r) => sum + r.duration, 0),
        assessment: suite.overallAssessment,
      },
      classification,
      results: suite.results.map(r => ({
        name: r.name,
        passed: r.passed,
        duration: r.duration,
        metrics: r.metrics,
        error: r.error,
        details: verbose ? r.details : r.details.slice(0, 15),
      })),
      timestamp: suite.timestamp,
    };

    // Add runtime maturity assessment
    response.maturityAssessment = {
      level: classification.maturity >= 0.9 ? 'PRODUCTION READY' :
             classification.maturity >= 0.7 ? 'ADVANCED EXPERIMENTAL' :
             classification.maturity >= 0.5 ? 'BASIC PROTOTYPE' :
             'NEEDS WORK',
      score: classification.maturity,
      nextSteps: classification.recommendations,
    };

    return NextResponse.json(response);

  } catch (error) {
    return NextResponse.json(
      {
        error: 'Stress test execution failed',
        message: error instanceof Error ? error.message : String(error),
      },
      { status: 500 }
    );
  }
}

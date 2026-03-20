/**
 * Phoenix v4 - RC-5: Runtime Safeguard Tests API
 * 
 * THE TESTS THAT DETECT RUNTIME VULNERABILITY
 * 
 * SDK Ready = Runtime defends itself against:
 *   - Bad capabilities
 *   - Bad agents
 *   - Bad strategies
 *   - Bad configs
 * 
 * Not just: Bad execution
 * 
 * Endpoints:
 *   GET  /api/phoenix/safeguard-tests              - Run all safeguard tests
 *   GET  /api/phoenix/safeguard-tests?test=1       - Run specific test (1-5)
 *   GET  /api/phoenix/safeguard-tests?action=quick - Quick test
 *   POST /api/phoenix/safeguard-tests              - Run with options
 */

import { NextRequest, NextResponse } from 'next/server';
import {
  runSafeguardTests,
  runStateCorruptionTest,
  runMisuseTest,
  runExecutionBudgetTest,
  runTraceLimitTest,
  runIntegratedSafeguardTest,
  quickSafeguardTest,
  classifySafeguards,
} from '@/lib/phoenix/__tests__/runtime_safeguard_tests';

export async function GET(request: NextRequest) {
  const searchParams = request.nextUrl.searchParams;
  const action = searchParams.get('action') || 'run';
  const testId = searchParams.get('test');

  try {
    // Quick test mode
    if (action === 'quick') {
      const result = await quickSafeguardTest();
      return NextResponse.json({
        success: result.success,
        summary: result.summary,
        sdkReady: result.sdkReady,
        details: result.details,
      });
    }

    // Run specific test
    if (testId) {
      const testNum = parseInt(testId, 10);
      let result;

      switch (testNum) {
        case 1:
          result = await runStateCorruptionTest();
          break;
        case 2:
          result = await runMisuseTest();
          break;
        case 3:
          result = await runExecutionBudgetTest();
          break;
        case 4:
          result = await runTraceLimitTest();
          break;
        case 5:
          result = await runIntegratedSafeguardTest();
          break;
        default:
          return NextResponse.json(
            { error: 'Invalid test ID. Use 1-5.' },
            { status: 400 }
          );
      }

      return NextResponse.json({
        success: result.passed,
        test: {
          name: result.name,
          passed: result.passed,
          duration: result.duration,
          runtimeDefended: result.runtimeDefended,
          violations: result.violations,
          metrics: result.metrics,
          error: result.error,
        },
        fullDetails: result.details,
      });
    }

    // Run all tests
    if (action === 'run' || action === 'all') {
      const suite = await runSafeguardTests();
      const classification = classifySafeguards(suite);

      return NextResponse.json({
        success: suite.passed,
        summary: {
          totalTests: suite.totalTests,
          passedTests: suite.passedTests,
          failedTests: suite.failedTests,
          duration: suite.results.reduce((sum, r) => sum + r.duration, 0),
          assessment: suite.overallAssessment,
        },
        sdkReadiness: suite.sdkReadiness,
        classification,
        results: suite.results.map(r => ({
          name: r.name,
          passed: r.passed,
          duration: r.duration,
          runtimeDefended: r.runtimeDefended,
          violations: r.violations,
          metrics: r.metrics,
        })),
        timestamp: suite.timestamp,
      });
    }

    // Status/info
    if (action === 'status' || action === 'info') {
      return NextResponse.json({
        name: 'Phoenix v4 Runtime Safeguard Tests',
        description: 'Tests that detect runtime vulnerability',
        philosophy: {
          principle: 'SDK Ready = Runtime defends itself',
          defendsAgainst: [
            'Bad capabilities (null execute, infinite loops)',
            'Bad configs (excessive retries, negative values)',
            'Bad state mutations (nullification, deletion)',
            'Resource exhaustion (memory, trace, time)',
          ],
          runtimeAuthority: 'Runtime authority > Developer input',
        },
        tests: [
          {
            id: 1,
            name: 'State Corruption Test',
            purpose: 'Can Phoenix detect and contain state corruption?',
            scenarios: [
              'Capability nullifies protected key',
              'Capability deletes protected key',
              'Capability overwrites protected key',
            ],
          },
          {
            id: 2,
            name: 'Misuse Test',
            purpose: 'Can Phoenix defend against developer misuse?',
            scenarios: [
              'createCapability({ execute: null })',
              'execute() { return undefined }',
              'execute() { while(true){} }',
              'maxRetries: 10000',
            ],
          },
          {
            id: 3,
            name: 'Execution Budget Test',
            purpose: 'Does runtime enforce limits over developer input?',
            scenarios: [
              'Retry budget enforcement',
              'Capability execution budget',
              'Execution time limit',
            ],
          },
          {
            id: 4,
            name: 'Trace Limit Test',
            purpose: 'Does runtime prevent trace explosion?',
            scenarios: [
              'Entry count limit',
              'Size limit enforcement',
            ],
          },
          {
            id: 5,
            name: 'Integrated Safeguard Test',
            purpose: 'Full safeguard manager integration',
            scenarios: [
              'Config validation',
              'Protected context',
              'Comprehensive reporting',
            ],
          },
        ],
        sixProtections: [
          {
            id: 1,
            name: 'Execution Time Limits',
            description: 'Prevent infinite execution',
            default: '30 seconds',
          },
          {
            id: 2,
            name: 'Retry Caps',
            description: 'Prevent retry explosion',
            default: '10 total, 3 per task',
          },
          {
            id: 3,
            name: 'Memory Budgets',
            description: 'Prevent memory leaks',
            default: '100MB growth limit',
          },
          {
            id: 4,
            name: 'Trace Size Limits',
            description: 'Prevent trace explosion',
            default: '1000 entries, 500KB',
          },
          {
            id: 5,
            name: 'Capability Timeouts',
            description: 'Prevent hanging capabilities',
            default: '5 seconds',
          },
          {
            id: 6,
            name: 'State Guards',
            description: 'Prevent state corruption',
            default: 'Proxy-based protection',
          },
        ],
        maturityLevels: {
          'PRODUCTION READY': 'All 5 tests pass, strong authority',
          'ADVANCED SAFEGUARD': '4+ tests pass, moderate authority',
          'BASIC SAFEGUARD': '3+ tests pass',
          'UNSAFE': '<3 tests pass',
        },
        endpoints: {
          'GET /api/phoenix/safeguard-tests': 'Run all safeguard tests',
          'GET /api/phoenix/safeguard-tests?test=1': 'Run state corruption test',
          'GET /api/phoenix/safeguard-tests?test=2': 'Run misuse test',
          'GET /api/phoenix/safeguard-tests?action=quick': 'Quick test',
          'POST /api/phoenix/safeguard-tests': 'Run with options',
        },
      });
    }

    return NextResponse.json({ error: 'Unknown action' }, { status: 400 });

  } catch (error) {
    return NextResponse.json(
      {
        error: 'Safeguard test execution failed',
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
      const result = await quickSafeguardTest();
      return NextResponse.json({
        success: result.success,
        ...result,
      });
    }

    // Full test suite
    const suite = await runSafeguardTests();
    const classification = classifySafeguards(suite);

    const response: Record<string, unknown> = {
      success: suite.passed,
      summary: {
        totalTests: suite.totalTests,
        passedTests: suite.passedTests,
        failedTests: suite.failedTests,
        duration: suite.results.reduce((sum, r) => sum + r.duration, 0),
        assessment: suite.overallAssessment,
      },
      sdkReadiness: suite.sdkReadiness,
      classification,
      results: suite.results.map(r => ({
        name: r.name,
        passed: r.passed,
        duration: r.duration,
        runtimeDefended: r.runtimeDefended,
        violations: r.violations,
        metrics: r.metrics,
        details: verbose ? r.details : r.details.slice(0, 10),
      })),
      timestamp: suite.timestamp,
    };

    // Add authority assessment
    response.authorityAssessment = {
      level: classification.runtimeAuthority,
      defendedCount: suite.results.filter(r => r.runtimeDefended).length,
      totalTests: suite.totalTests,
      principle: 'Runtime authority > Developer input',
      meaning: classification.runtimeAuthority === 'strong' ?
        'Phoenix enforces limits regardless of developer input' :
        classification.runtimeAuthority === 'moderate' ?
        'Phoenix enforces most limits with some gaps' :
        'Phoenix allows developer input to override runtime safety',
    };

    return NextResponse.json(response);

  } catch (error) {
    return NextResponse.json(
      {
        error: 'Safeguard test execution failed',
        message: error instanceof Error ? error.message : String(error),
      },
      { status: 500 }
    );
  }
}

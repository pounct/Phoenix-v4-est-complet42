/**
 * Phoenix v4 - Phase 12 Ultimate Tests API
 * 
 * Test endpoint for Level 10 Adaptive Cognitive Runtime
 */

import { NextRequest, NextResponse } from 'next/server';
import {
  runUltimateTests,
  runCapabilitySwapTest,
  runDecisionReplayTest,
  runCognitiveIsolationTest,
  quickTest,
} from '@/lib/phoenix/__tests__/ultimate_tests';

export async function GET(request: NextRequest) {
  const searchParams = request.nextUrl.searchParams;
  const test = searchParams.get('test');
  const quick = searchParams.get('quick') === 'true';

  try {
    // Quick test mode
    if (quick) {
      const result = await quickTest();
      return NextResponse.json({
        success: true,
        ...result,
      });
    }

    // Run specific test
    if (test) {
      let result;
      switch (test) {
        case 'capability':
          result = await runCapabilitySwapTest();
          break;
        case 'replay':
          result = await runDecisionReplayTest();
          break;
        case 'isolation':
          result = await runCognitiveIsolationTest();
          break;
        default:
          return NextResponse.json(
            { success: false, error: `Unknown test: ${test}` },
            { status: 400 }
          );
      }
      return NextResponse.json({ success: true, result });
    }

    // Run all tests
    const suite = await runUltimateTests();
    
    return NextResponse.json({
      success: true,
      suite: {
        name: suite.suiteName,
        passed: suite.passed,
        totalTests: suite.totalTests,
        passedTests: suite.passedTests,
        failedTests: suite.failedTests,
        timestamp: suite.timestamp,
      },
      results: suite.results.map(r => ({
        name: r.name,
        passed: r.passed,
        duration: r.duration,
        details: r.details.slice(0, 500), // Truncate for display
        error: r.error,
      })),
      level: {
        current: 10,
        name: 'Adaptive Cognitive Runtime',
        properties: [
          'Dynamic Stability',
          'Secure Learning',
          'Controlled Autonomy',
          'Cognitive Health',
          'Capability Modularity',
          'Decision Determinism',
        ],
      },
    });

  } catch (error) {
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : String(error),
      },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { action } = body;

    if (action === 'run-all') {
      const suite = await runUltimateTests();
      return NextResponse.json({
        success: true,
        suite,
      });
    }

    if (action === 'quick') {
      const result = await quickTest();
      return NextResponse.json({
        success: true,
        ...result,
      });
    }

    return NextResponse.json(
      { success: false, error: `Unknown action: ${action}` },
      { status: 400 }
    );

  } catch (error) {
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : String(error),
      },
      { status: 500 }
    );
  }
}

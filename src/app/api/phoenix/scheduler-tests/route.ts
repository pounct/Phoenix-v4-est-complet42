/**
 * Phoenix v4 - RC-7: Scheduler Test API Endpoint
 */

import { NextRequest, NextResponse } from 'next/server';
import { runSchedulerValidationTests } from '../../../../lib/phoenix/__tests__/scheduler_validation_tests';

export async function GET(request: NextRequest) {
  try {
    const result = await runSchedulerValidationTests();
    
    return NextResponse.json({
      success: result.passed,
      summary: {
        total: result.totalTests,
        passed: result.passedTests,
        failed: result.failedTests,
      },
      results: result.results.map(r => ({
        name: r.name,
        passed: r.passed,
        duration: r.duration,
        error: r.error,
        details: r.details.slice(0, 5), // Limit details
      })),
    });
  } catch (error) {
    return NextResponse.json({
      success: false,
      error: error instanceof Error ? error.message : String(error),
    }, { status: 500 });
  }
}

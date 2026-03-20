/**
 * Phoenix v4 - RC-6.6: Recovery Hardening API
 * 
 * Endpoint to run recovery hardening tests
 */

import { NextRequest, NextResponse } from 'next/server';
import { runRecoveryHardeningTests } from '@/lib/phoenix/__tests__/recovery_hardening_tests';

export async function GET(request: NextRequest) {
  const searchParams = request.nextUrl.searchParams;
  const multiExecutionCount = parseInt(searchParams.get('count') || '100', 10);

  try {
    const result = await runRecoveryHardeningTests({ multiExecutionCount });

    return NextResponse.json({
      success: true,
      ...result,
    });
  } catch (error) {
    return NextResponse.json({
      success: false,
      error: error instanceof Error ? error.message : String(error),
    }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}));
    const multiExecutionCount = body.multiExecutionCount || 100;

    const result = await runRecoveryHardeningTests({ multiExecutionCount });

    return NextResponse.json({
      success: true,
      ...result,
    });
  } catch (error) {
    return NextResponse.json({
      success: false,
      error: error instanceof Error ? error.message : String(error),
    }, { status: 500 });
  }
}

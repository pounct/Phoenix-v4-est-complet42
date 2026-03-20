/**
 * Run All Phoenix RC-3 Tests Including Extended Tests
 * 
 * Run with: bun run scripts/run-all-tests.ts
 */

import {
  runRuntimeStressTests,
  classifyRuntime,
} from '../src/lib/phoenix/__tests__/runtime_stress_tests';

import {
  runChaosGoalTest,
  runContradictionTest,
} from '../src/lib/phoenix/__tests__/chaos_tests';

async function main() {
  console.log('\n' + '='.repeat(70));
  console.log('PHOENIX v4 - COMPLETE RUNTIME VALIDATION');
  console.log('All Tests: 3 Critical + 2 Extended');
  console.log('='.repeat(70) + '\n');

  const startTime = Date.now();

  try {
    // ============================================
    // PHASE 1: CRITICAL TESTS (3)
    // ============================================
    console.log('PHASE 1: CRITICAL TESTS (3)\n');
    
    const criticalSuite = await runRuntimeStressTests();
    
    for (const result of criticalSuite.results) {
      console.log(`${result.passed ? '✓' : '✗'} ${result.name} (${result.duration}ms)`);
    }
    
    console.log(`\nCritical Tests: ${criticalSuite.passedTests}/${criticalSuite.totalTests}`);

    // ============================================
    // PHASE 2: EXTENDED TESTS (2)
    // ============================================
    console.log('\n' + '-'.repeat(70));
    console.log('PHASE 2: EXTENDED TESTS (2)\n');
    
    const chaosTest = await runChaosGoalTest();
    console.log(`${chaosTest.passed ? '✓' : '✗'} ${chaosTest.name} (${chaosTest.duration}ms)`);
    
    const contradictionTest = await runContradictionTest();
    console.log(`${contradictionTest.passed ? '✓' : '✗'} ${contradictionTest.name} (${contradictionTest.duration}ms)`);

    // ============================================
    // FINAL SUMMARY
    // ============================================
    console.log('\n' + '='.repeat(70));
    console.log('FINAL SUMMARY');
    console.log('='.repeat(70) + '\n');

    const totalPassed = criticalSuite.passedTests + 
                        (chaosTest.passed ? 1 : 0) + 
                        (contradictionTest.passed ? 1 : 0);
    const totalTests = 5;

    console.log(`Critical Tests: ${criticalSuite.passedTests}/${criticalSuite.totalTests}`);
    console.log(`Extended Tests: ${(chaosTest.passed ? 1 : 0) + (contradictionTest.passed ? 1 : 0)}/2`);
    console.log(`Total: ${totalPassed}/${totalTests} tests passed`);
    console.log(`Total Duration: ${Date.now() - startTime}ms`);

    // ============================================
    // RUNTIME CLASSIFICATION
    // ============================================
    console.log('\n' + '-'.repeat(70));
    console.log('RUNTIME CLASSIFICATION');
    console.log('-'.repeat(70) + '\n');

    const criticalClassification = classifyRuntime(criticalSuite);
    
    let finalMaturity: number;
    let finalClassification: string;
    let finalRecommendations: string[];

    if (totalPassed === 5) {
      finalMaturity = 0.98;
      finalClassification = 'PRODUCTION-READY COGNITIVE RUNTIME';
      finalRecommendations = [
        'Phoenix has achieved full cognitive runtime status',
        'All critical and extended tests passed',
        'Ready for SDK extraction and production deployment',
      ];
    } else if (totalPassed >= 4) {
      finalMaturity = 0.90;
      finalClassification = 'ADVANCED COGNITIVE RUNTIME';
      finalRecommendations = [
        'Minor issues detected in extended scenarios',
        'Review failing test for edge case improvements',
        'Near production-ready status',
      ];
    } else if (totalPassed >= 3) {
      finalMaturity = criticalClassification.maturity;
      finalClassification = criticalClassification.classification;
      finalRecommendations = criticalClassification.recommendations;
    } else {
      finalMaturity = 0.45;
      finalClassification = 'EXPERIMENTAL RUNTIME';
      finalRecommendations = [
        'Multiple test failures detected',
        'Architecture review recommended',
        'Focus on critical test failures first',
      ];
    }

    console.log(`Classification: ${finalClassification}`);
    console.log(`Maturity Score: ${(finalMaturity * 100).toFixed(0)}%`);
    console.log('\nRecommendations:');
    for (const rec of finalRecommendations) {
      console.log(`  → ${rec}`);
    }

    // ============================================
    // VERDICT
    // ============================================
    console.log('\n' + '='.repeat(70));
    console.log('FINAL VERDICT');
    console.log('='.repeat(70) + '\n');

    if (totalPassed === 5) {
      console.log('✓✓✓ Phoenix is a PRODUCTION-READY COGNITIVE RUNTIME');
      console.log('    All 5 tests passed.');
      console.log('    Handles: modular capability swap, cognitive loops,');
      console.log('             shared memory, chaos goals, contradictions.');
      console.log('');
      console.log('    Next: Pattern Extraction → SDK v1.0');
    } else if (totalPassed >= 4) {
      console.log('✓✓ Phoenix is an ADVANCED COGNITIVE RUNTIME');
      console.log(`   ${totalPassed}/5 tests passed.`);
      console.log('   Minor edge cases need attention.');
    } else if (totalPassed >= 3) {
      console.log('✓ Phoenix is a COGNITIVE RUNTIME');
      console.log(`  ${totalPassed}/5 tests passed.`);
      console.log('  Core runtime validated, edge cases need work.');
    } else {
      console.log('✗ Phoenix needs architecture improvements');
      console.log(`  Only ${totalPassed}/5 tests passed.`);
    }

    console.log('\n');

  } catch (error) {
    console.error('\n✗ ERROR: Test execution failed');
    console.error(error);
    process.exit(1);
  }
}

main();

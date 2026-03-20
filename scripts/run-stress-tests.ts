/**
 * Direct execution of RC-3 Runtime Stress Tests
 * 
 * Run with: bun run scripts/run-stress-tests.ts
 */

import {
  runRuntimeStressTests,
  classifyRuntime,
} from '../src/lib/phoenix/__tests__/runtime_stress_tests';

async function main() {
  console.log('\n' + '='.repeat(70));
  console.log('PHOENIX v4 - RC-3 RUNTIME STRESS TESTS');
  console.log('The 3 Critical Tests That Detect Fake Runtimes');
  console.log('='.repeat(70) + '\n');

  const startTime = Date.now();

  try {
    // Run all stress tests
    console.log('Running stress tests...\n');
    const suite = await runRuntimeStressTests();
    const classification = classifyRuntime(suite);
    
    // Print detailed results
    console.log('\n' + '='.repeat(70));
    console.log('DETAILED RESULTS');
    console.log('='.repeat(70) + '\n');

    for (const result of suite.results) {
      console.log(`\n${'─'.repeat(50)}`);
      console.log(`${result.passed ? '✓ PASSED' : '✗ FAILED'}: ${result.name}`);
      console.log(`Duration: ${result.duration}ms`);
      
      if (result.metrics) {
        console.log('\nMetrics:');
        for (const [key, value] of Object.entries(result.metrics)) {
          console.log(`  ${key}: ${typeof value === 'number' ? value.toFixed(2) : value}`);
        }
      }
      
      if (result.error) {
        console.log(`\nError: ${result.error}`);
      }
      
      console.log('\nDetails:');
      const details = result.details.slice(0, 25);
      for (const line of details) {
        console.log(`  ${line}`);
      }
      if (result.details.length > 25) {
        console.log(`  ... (${result.details.length - 25} more lines)`);
      }
    }

    // Print summary
    console.log('\n' + '='.repeat(70));
    console.log('SUMMARY');
    console.log('='.repeat(70) + '\n');
    
    console.log(`Total Tests: ${suite.totalTests}`);
    console.log(`Passed: ${suite.passedTests}`);
    console.log(`Failed: ${suite.failedTests}`);
    console.log(`Total Duration: ${Date.now() - startTime}ms`);
    console.log(`\nAssessment: ${suite.overallAssessment}`);

    // Print classification
    console.log('\n' + '='.repeat(70));
    console.log('RUNTIME CLASSIFICATION');
    console.log('='.repeat(70) + '\n');
    
    console.log(`Classification: ${classification.classification}`);
    console.log(`Maturity Score: ${(classification.maturity * 100).toFixed(0)}%`);
    console.log('\nRecommendations:');
    for (const rec of classification.recommendations) {
      console.log(`  → ${rec}`);
    }

    // Final verdict
    console.log('\n' + '='.repeat(70));
    console.log('FINAL VERDICT');
    console.log('='.repeat(70) + '\n');
    
    if (suite.passed) {
      console.log('✓ Phoenix is a TRUE COGNITIVE RUNTIME');
      console.log('  All stress tests passed.');
      console.log('  Ready for pattern extraction and SDK development.');
    } else if (suite.passedTests >= 2) {
      console.log('⚠ Phoenix is a PARTIAL RUNTIME');
      console.log('  Some edge cases need improvement.');
      console.log('  Review failing tests before proceeding.');
    } else if (suite.passedTests === 1) {
      console.log('⚠ Phoenix is a FRAGILE SYSTEM');
      console.log('  Multiple stress failures detected.');
      console.log('  Architecture review recommended.');
    } else {
      console.log('✗ Phoenix is NOT A RUNTIME');
      console.log('  All stress tests failed.');
      console.log('  Fundamental architecture changes needed.');
    }

    console.log('\n');

  } catch (error) {
    console.error('\n✗ ERROR: Stress test execution failed');
    console.error(error);
    process.exit(1);
  }
}

main();

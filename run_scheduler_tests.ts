import { runSchedulerValidationTests } from './src/lib/phoenix/__tests__/scheduler_validation_tests';

async function main() {
  console.log('=== RC-7 Scheduler Validation Tests ===\n');
  
  const result = await runSchedulerValidationTests();
  
  console.log(`Total: ${result.totalTests}`);
  console.log(`Passed: ${result.passedTests}`);
  console.log(`Failed: ${result.failedTests}`);
  console.log(`\nOverall: ${result.passed ? '✓ PASSED' : '✗ FAILED'}\n`);
  
  for (const test of result.results) {
    const status = test.passed ? '✓' : '✗';
    console.log(`${status} ${test.name} (${test.duration}ms)`);
    if (test.error) {
      console.log(`  Error: ${test.error}`);
    }
  }
}

main().catch(console.error);

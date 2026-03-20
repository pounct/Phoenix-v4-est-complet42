import { createPhoenixRuntime } from './src/lib/phoenix/core/runtime_control_layer';
import { DestructionScenarioRunner, getAllDestructionScenarios } from './src/lib/phoenix/certification/destruction_scenarios';

async function main() {
  console.log('=================================================================');
  console.log('PHOENIX v4 RC-6.8 - DESTRUCTION TEST SUITE');
  console.log('=================================================================\n');

  const kernel = createPhoenixRuntime();
  const runner = new DestructionScenarioRunner(kernel);

  const scenarios = getAllDestructionScenarios();
  console.log(`Running ${scenarios.length} destruction scenarios...\n`);

  for (const scenario of scenarios) {
    console.log(`Scenario ${scenario.id}: ${scenario.name}...`);
    const result = await runner.runScenario(scenario);
    console.log(`  → ${result.verdict} (${result.duration}ms)`);
    if (result.invariantsViolated.length > 0) {
      console.log(`  ⚠ Violated: ${result.invariantsViolated.join(', ')}`);
    }
  }

  const summary = runner.getSummary();
  
  console.log('\n=================================================================');
  console.log('DESTRUCTION TEST RESULTS');
  console.log('=================================================================');
  console.log(`Total:   ${summary.total}`);
  console.log(`PASSED:  ${summary.passed}`);
  console.log(`WEAK:    ${summary.weak}`);
  console.log(`FAILED:  ${summary.failed}`);
  console.log(`\nDestruction Score: ${summary.passed}/${summary.total} (${(summary.passed/summary.total*100).toFixed(0)}%)`);

  // Calculate certification score
  const destructionScore = (summary.passed / summary.total) * 25;
  const weakScore = (summary.weak / summary.total) * 12.5;
  const totalScore = destructionScore + weakScore;

  console.log(`\nCertification Points: ${totalScore.toFixed(1)}/25`);
  
  if (totalScore >= 20) {
    console.log('\n✓ KERNEL CERTIFIED FOR RC-7 (Scheduler Ready)');
  } else if (totalScore >= 15) {
    console.log('\n⚠ KERNEL CONDITIONAL - Minor issues remain');
  } else {
    console.log('\n✗ KERNEL NEEDS MORE WORK');
  }

  kernel.shutdown();
}

main().catch(console.error);

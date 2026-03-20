import { createPhoenixRuntime } from './src/lib/phoenix/core/runtime_control_layer';
import { RuntimeProbe, RuntimeInvariantChecker } from './src/lib/phoenix/certification/kernel_certification';

// Simulate Scenario 5: Execution Explosion
const kernel = createPhoenixRuntime();
const probe = new RuntimeProbe(kernel);
const checker = new RuntimeInvariantChecker(kernel as any);

console.log('=== BEFORE ===');
const before = probe.snapshotRuntime();
console.log(`Total: ${before.totalExecutions}, Active: ${before.activeExecutions}`);
console.log(`Completed: ${before.completedExecutions}, Failed: ${before.failedExecutions}, Terminated: ${before.terminatedExecutions}`);

console.log('\n=== CREATING 500 EXECUTIONS ===');
const executionCount = 500;
for (let i = 0; i < executionCount; i++) {
  kernel.submit({
    id: `explosion-${i}`,
    type: 'test',
    goal: `Task ${i}`,
    capabilities: [],
    config: {},
  });
}

console.log('\n=== STATS FROM KERNEL ===');
const stats = kernel.getStats();
console.log(`Total: ${stats.totalExecutions}, Active: ${stats.activeExecutions}`);
console.log(`Completed: ${stats.completedExecutions}, Failed: ${stats.failedExecutions}, Terminated: ${stats.terminatedExecutions}`);
console.log(`Archives: ${kernel.getArchives().length}`);

console.log('\n=== AFTER SNAPSHOT ===');
const after = probe.snapshotRuntime();
console.log(`Total: ${after.totalExecutions}, Active: ${after.activeExecutions}`);
console.log(`Completed: ${after.completedExecutions}, Failed: ${after.failedExecutions}, Terminated: ${after.terminatedExecutions}`);

console.log('\n=== LEAK CHECK ===');
const report = checker.checkAll(after);
const leakCheck = report.results.find(r => r.name === 'No Execution Leak');
console.log(`Passed: ${leakCheck?.passed}`);
console.log(`Message: ${leakCheck?.message}`);
console.log(`Context: ${JSON.stringify(leakCheck?.context, null, 2)}`);

kernel.shutdown();

// Simple test to check archive counting
import { createPhoenixRuntime } from './src/lib/phoenix/core/runtime_control_layer';

const kernel = createPhoenixRuntime();

console.log("Creating 5 test executions...");

// Submit 5 executions
for (let i = 0; i < 5; i++) {
  const exec = kernel.submit({
    id: `test-${i}`,
    type: 'test',
    goal: `Test ${i}`,
    capabilities: [],
    config: {},
  });
  kernel.getController().startExecution(exec.id);
}

console.log("\nAfter submitting 5 executions:");
const statsBefore = kernel.getStats();
console.log(`  totalExecutions: ${statsBefore.totalExecutions}`);
console.log(`  activeExecutions: ${statsBefore.activeExecutions}`);
console.log(`  completedExecutions: ${statsBefore.completedExecutions}`);
console.log(`  failedExecutions: ${statsBefore.failedExecutions}`);
console.log(`  terminatedExecutions: ${statsBefore.terminatedExecutions}`);

// Check archives
const archives = kernel.getController().getExecutionArchives();
console.log(`\nArchives count: ${archives.length}`);
if (archives.length > 0) {
  console.log("Archive states:", archives.map(a => ({ id: a.id, state: a.lifecycleState, success: a.success })));
}

kernel.shutdown();
console.log("\nDone!");

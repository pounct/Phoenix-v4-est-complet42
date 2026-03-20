// Debug execution states
import { createPhoenixRuntime } from './src/lib/phoenix/core/runtime_control_layer';

const kernel = createPhoenixRuntime();
const controller = kernel.getController();

console.log("Creating 5 test executions...");

// Submit 5 executions and check their states
for (let i = 0; i < 5; i++) {
  const exec = kernel.submit({
    id: `test-${i}`,
    type: 'test',
    goal: `Test ${i}`,
    capabilities: [],
    config: {},
  });
  console.log(`Execution ${i} after submit: ${exec.lifecycleState}`);
  
  const result = controller.startExecution(exec.id);
  console.log(`Execution ${i} after start: ${exec.lifecycleState}, success: ${result.success}`);
}

// Get all executions and check their states
const allExecs = controller.getAllExecutions();
console.log(`\nTotal executions in controller: ${allExecs.length}`);
allExecs.forEach((e, i) => {
  console.log(`  Execution ${i}: ${e.id}, state: ${e.lifecycleState}`);
});

// Now check stats
console.log("\nCalling getStats()...");
const stats = kernel.getStats();
console.log(`  totalExecutions: ${stats.totalExecutions}`);
console.log(`  activeExecutions: ${stats.activeExecutions}`);
console.log(`  terminatedExecutions: ${stats.terminatedExecutions}`);

// Check archives
const archives = controller.getExecutionArchives();
console.log(`\nArchives count: ${archives.length}`);

kernel.shutdown();

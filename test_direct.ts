// Direct test to check lifecycle and archives
import { createPhoenixRuntime } from './src/lib/phoenix/core/runtime_control_layer';

const kernel = createPhoenixRuntime();
const controller = kernel.getController();

console.log("=== Test 1: Submit execution ===");
const exec = kernel.submit({
  id: 'test-1',
  type: 'test',
  goal: 'Test goal',
  capabilities: [],
  config: {},
});

console.log(`Execution state after submit: ${exec.lifecycleState}`);

console.log("\n=== Test 2: Start execution ===");
const startResult = controller.startExecution(exec.id);
console.log(`Start result: ${JSON.stringify(startResult)}`);

console.log("\n=== Test 3: Get stats ===");
const stats = kernel.getStats();
console.log(`Stats: ${JSON.stringify(stats, null, 2)}`);

console.log("\n=== Test 4: Check archives ===");
const archives = controller.getExecutionArchives();
console.log(`Archives count: ${archives.length}`);

console.log("\n=== Test 5: Force cleanup ===");
const cleaned = kernel.getEnforcerStats();
console.log(`Enforcer stats: ${JSON.stringify(cleaned)}`);

kernel.shutdown();
console.log("\nDone!");

// Direct test of archive creation
import { createPhoenixRuntime } from './src/lib/phoenix/core/runtime_control_layer';
import { getExecutionFinalizer, archiveStore } from './src/lib/phoenix/core/execution_finalizer';

const kernel = createPhoenixRuntime();
const controller = kernel.getController();

console.log("=== Step 1: Submit execution ===");
const exec = kernel.submit({
  id: 'test-1',
  type: 'test',
  goal: 'Test goal',
  capabilities: [],
  config: {},
});

console.log(`Execution state: ${exec.lifecycleState}`);
console.log(`Execution ID: ${exec.id}`);

console.log("\n=== Step 2: Check archive store BEFORE cleanup ===");
console.log(`Archive store size: ${archiveStore.getAll().length}`);

console.log("\n=== Step 3: Check execution in controller map ===");
const fromMap = controller.getAllExecutions();
console.log(`Executions in map: ${fromMap.length}`);
fromMap.forEach(e => console.log(`  - ${e.id}: ${e.lifecycleState}`));

console.log("\n=== Step 4: Call cancelExecution ===");
const cancelResult = controller.cancelExecution(exec.id, 'Test cancellation');
console.log(`Cancel result: ${JSON.stringify({
  success: cancelResult.success,
  error: cancelResult.error,
  state: cancelResult.execution?.lifecycleState,
})}`);

console.log("\n=== Step 5: Check archive store AFTER cleanup ===");
const archives = archiveStore.getAll();
console.log(`Archive store size: ${archives.length}`);
archives.forEach(a => console.log(`  - ${a.id}: ${a.lifecycleState}, success: ${a.success}`));

console.log("\n=== Step 6: Check finalizer state ===");
const finalizer = getExecutionFinalizer();
const status = finalizer.isRuntimeClean();
console.log(`Finalizer status: ${JSON.stringify(status)}`);

console.log("\n=== Step 7: Check controller archives ===");
const controllerArchives = controller.getExecutionArchives();
console.log(`Controller archives: ${controllerArchives.length}`);
controllerArchives.forEach(a => console.log(`  - ${a.id}: ${a.lifecycleState}`));

kernel.shutdown();
console.log("\nDone!");

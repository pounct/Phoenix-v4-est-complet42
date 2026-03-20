import { createPhoenixRuntime } from './src/lib/phoenix/core/runtime_control_layer';
import { RuntimeProbe, RuntimeInvariantChecker } from './src/lib/phoenix/certification/kernel_certification';

console.log("=== Step 1: Create kernel ===");
const kernel = createPhoenixRuntime();

console.log("\n=== Step 2: Create probe and checker ===");
const probe = new RuntimeProbe(kernel);
const checker = new RuntimeInvariantChecker(probe);

console.log("\n=== Step 3: Take pre-attack snapshot ===");
const before = probe.snapshotRuntime();
console.log(`  - Total: ${before.totalExecutions}, Active: ${before.activeExecutions}`);
console.log(`  - Archived: ${before.archivedExecutions}, Purged: ${before.purgedExecutions}`);

console.log("\n=== Step 4: Submit 5 executions ===");
for (let i = 0; i < 5; i++) {
  const exec = kernel.submit({
    id: `test-${i}`,
    type: 'test',
    goal: `Goal ${i}`,
    capabilities: [],
    config: {},
  });
  console.log(`  - Created ${exec.id}, state: ${exec.lifecycleState}`);
  kernel.getController().startExecution(exec.id);
  console.log(`  - Started ${exec.id}, state: ${exec.lifecycleState}`);
}

console.log("\n=== Step 5: Check stats directly ===");
const stats = kernel.getStats();
console.log(`  Stats: ${JSON.stringify({
  total: stats.totalExecutions,
  active: stats.activeExecutions,
  archived: stats.archivedExecutions,
  purged: stats.purgedExecutions,
  completed: stats.completedExecutions,
  terminated: stats.terminatedExecutions,
  failed: stats.failedExecutions,
})}`);

console.log("\n=== Step 6: Check archives directly ===");
const archives = kernel.getController().getExecutionArchives();
console.log(`  Archives: ${archives.length}`);
archives.forEach(a => console.log(`    - ${a.id}: ${a.lifecycleState}`));

console.log("\n=== Step 7: Take post-attack snapshot ===");
const after = probe.snapshotRuntime();
console.log(`  - Total: ${after.totalExecutions}, Active: ${after.activeExecutions}`);
console.log(`  - Archived: ${after.archivedExecutions}, Purged: ${after.purgedExecutions}`);

console.log("\n=== Step 8: Run invariant check ===");
const report = checker.checkAll(after);
console.log(`  All passed: ${report.allPassed}`);
console.log(`  Critical: ${report.criticalCount}, Warnings: ${report.warningCount}`);

const leakCheck = report.results.find(r => r.name === 'No Execution Leak');
if (leakCheck) {
  console.log(`\n=== Leak Check ===`);
  console.log(`  Passed: ${leakCheck.passed}`);
  console.log(`  Message: ${leakCheck.message}`);
  console.log(`  Context: ${JSON.stringify(leakCheck.context, null, 2)}`);
}

kernel.shutdown();
console.log("\nDone!");

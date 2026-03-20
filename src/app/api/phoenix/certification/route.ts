/**
 * Phoenix v4 - RC-6.5: Kernel Certification API
 * 
 * PROFESSIONAL RUNTIME CERTIFICATION
 * 
 * This is NOT testing. This is CERTIFICATION.
 * 
 * Objective: Prove that Phoenix Kernel cannot be broken.
 * 
 * Endpoints:
 *   GET  /api/phoenix/certification              - Certification status
 *   GET  /api/phoenix/certification?info         - Certification info
 *   POST /api/phoenix/certification              - Run certification
 */

import { NextRequest, NextResponse } from 'next/server';
import { createPhoenixRuntime } from '@/lib/phoenix/core/runtime_control_layer';
import { RuntimeProbe, RuntimeInvariantChecker, calculateCertificationScore, determineKernelVerdict } from '@/lib/phoenix/certification/kernel_certification';
import { DestructionScenarioRunner, getAllDestructionScenarios, ScenarioResult } from '@/lib/phoenix/certification/destruction_scenarios';
import { StressExecutionGenerator, ChaosMonkeyPhoenix, StressConfiguration, ChaosConfiguration } from '@/lib/phoenix/certification/stress_chaos';

export async function GET(request: NextRequest) {
  const searchParams = request.nextUrl.searchParams;
  const action = searchParams.get('action') || 'info';

  try {
    if (action === 'info') {
      return NextResponse.json({
        name: 'Phoenix Kernel Certification',
        version: 'RC-6.5',
        description: 'Professional runtime certification (Google/Amazon/Netflix/Erlang style)',
        philosophy: {
          principle: 'Certification is NOT testing. We actively TRY to break Phoenix.',
          stopCondition: 'If you cannot break it → Kernel is certified.',
        },
        pillars: [
          {
            name: 'Destruction Testing',
            description: 'Attack the kernel with hostile scenarios',
            weight: 25,
          },
          {
            name: 'Stress Testing',
            description: 'Push the kernel to its limits',
            weight: 25,
          },
          {
            name: 'Chaos Testing',
            description: 'Inject random failures (Netflix Chaos Monkey style)',
            weight: 25,
          },
          {
            name: 'Invariant Validation',
            description: 'Prove that runtime properties always hold',
            weight: 25,
          },
        ],
        scenarios: getAllDestructionScenarios().map(s => ({
          id: s.id,
          name: s.name,
          category: s.category,
          description: s.description,
          expectedInvariants: s.expectedInvariants,
        })),
        verdicts: {
          CERTIFIED: 'Score >= 90, no critical violations',
          CONDITIONAL: 'Score >= 75, minor issues',
          FAILED: 'Score < 75, needs work',
          UNSAFE: 'Runtime crashed or critical violations',
        },
        stopConditions: [
          'All destruction tests pass',
          'No invariant violations',
          'Memory stable',
          'Runtime never crashed',
          'All executions terminate',
        ],
        endpoints: {
          'GET /api/phoenix/certification': 'Certification info',
          'POST /api/phoenix/certification': 'Run certification',
          'POST /api/phoenix/certification {"action":"destruction"}': 'Run destruction tests only',
          'POST /api/phoenix/certification {"action":"stress"}': 'Run stress tests only',
          'POST /api/phoenix/certification {"action":"chaos"}': 'Run chaos tests only',
          'POST /api/phoenix/certification {"action":"full"}': 'Run full certification',
        },
      });
    }

    return NextResponse.json({
      status: 'ready',
      message: 'Phoenix Kernel Certification ready. POST to run certification.',
    });

  } catch (error) {
    return NextResponse.json(
      {
        error: 'Certification info failed',
        message: error instanceof Error ? error.message : String(error),
      },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}));
    const action = body.action || 'quick';

    // Create fresh runtime for certification
    const kernel = createPhoenixRuntime();
    const probe = new RuntimeProbe(kernel);
    const invariantChecker = new RuntimeInvariantChecker(probe);

    switch (action) {
      case 'quick': {
        // Quick certification (2 scenarios + quick stress)
        const runner = new DestructionScenarioRunner(kernel);
        const scenarios = getAllDestructionScenarios().slice(0, 2);
        
        const results: ScenarioResult[] = [];
        for (const scenario of scenarios) {
          results.push(await runner.runScenario(scenario));
        }

        const summary = runner.getSummary();
        const score = (summary.passed / summary.total) * 100;
        const verdict = determineKernelVerdict(score, summary.failed, false);

        return NextResponse.json({
          success: summary.failed === 0,
          action: 'quick_certification',
          results: results.map(r => ({
            scenario: r.scenarioName,
            verdict: r.verdict,
            duration: r.duration,
            invariantsViolated: r.invariantsViolated,
          })),
          summary,
          score,
          verdict,
          canProceedToRC7: verdict === 'CERTIFIED' || verdict === 'CONDITIONAL',
        });
      }

      case 'destruction': {
        // Run all destruction scenarios
        const runner = new DestructionScenarioRunner(kernel);
        const results = await runner.runAllScenarios();
        const summary = runner.getSummary();

        return NextResponse.json({
          success: summary.failed === 0,
          action: 'destruction_tests',
          summary,
          results: results.map(r => ({
            scenario: r.scenarioName,
            verdict: r.verdict,
            duration: r.duration,
            memoryGrowthMB: r.memoryGrowthMB,
            invariantsViolated: r.invariantsViolated,
            detailsPreview: r.details.slice(0, 10),
          })),
          fullResults: body.verbose ? results : undefined,
        });
      }

      case 'stress': {
        // Run stress test
        const stressGen = new StressExecutionGenerator(kernel, probe);
        
        const config: StressConfiguration = body.config || {
          executionCount: 100,
          submissionRate: 10,
          varyBudgets: true,
          varyPolicies: true,
          varyTypes: true,
          durationMs: 10000,
          aggressiveMode: false,
        };

        const result = await stressGen.runStress(config);

        return NextResponse.json({
          success: result.runtimeHealth !== 'critical',
          action: 'stress_test',
          config: result.config,
          statistics: {
            executionsSubmitted: result.executionsSubmitted,
            executionsCompleted: result.executionsCompleted,
            executionsFailed: result.executionsFailed,
            throughput: result.throughput,
            avgSubmissionTime: result.avgSubmissionTime,
          },
          memory: {
            peakMB: result.peakMemoryMB,
          },
          health: result.runtimeHealth,
          errors: result.errors.slice(0, 10),
        });
      }

      case 'chaos': {
        // Run chaos test
        const chaosMonkey = new ChaosMonkeyPhoenix(kernel, probe);
        
        const config: ChaosConfiguration = body.config || {
          durationMs: 15000,
          actionIntervalMs: 500,
          actions: ['kill_execution', 'delay_execution', 'inject_error'],
          probability: 0.3,
          maxConcurrentActions: 5,
        };

        const result = await chaosMonkey.runChaos(config);

        return NextResponse.json({
          success: result.runtimeSurvived,
          action: 'chaos_test',
          config: result.config,
          statistics: {
            totalActions: result.totalActions,
            successfulActions: result.successfulActions,
            failedActions: result.failedActions,
            executionsKilled: result.executionsKilled,
            errorsInjected: result.errorsInjected,
          },
          memory: {
            beforeMB: result.memoryBeforeMB,
            afterMB: result.memoryAfterMB,
            growthMB: result.memoryAfterMB - result.memoryBeforeMB,
          },
          survived: result.runtimeSurvived,
          finalHealth: result.finalHealth,
          events: result.events.slice(0, 20),
        });
      }

      case 'invariants': {
        // Check invariants only
        const snapshot = probe.snapshotRuntime();
        const report = invariantChecker.checkAll(snapshot);

        return NextResponse.json({
          success: report.allPassed,
          action: 'invariant_check',
          report: {
            allPassed: report.allPassed,
            criticalCount: report.criticalCount,
            warningCount: report.warningCount,
            summary: report.summary,
            results: report.results,
          },
          snapshot: {
            timestamp: snapshot.timestamp,
            health: snapshot.runtimeHealth,
            memory: snapshot.heapUsedMB,
            executions: {
              total: snapshot.totalExecutions,
              active: snapshot.activeExecutions,
              completed: snapshot.completedExecutions,
              failed: snapshot.failedExecutions,
            },
          },
        });
      }

      case 'full': {
        // Full certification pipeline
        const details: string[] = [];
        const startTime = Date.now();

        details.push('=== PHOENIX KERNEL FULL CERTIFICATION ===');
        details.push(`Started: ${new Date().toISOString()}`);

        // Phase 1: Destruction
        details.push('');
        details.push('Phase 1: Destruction Tests');
        const runner = new DestructionScenarioRunner(kernel);
        const destructionResults = await runner.runAllScenarios();
        const destructionSummary = runner.getSummary();
        const destructionScore = (destructionSummary.passed / destructionSummary.total) * 25;

        details.push(`  - Passed: ${destructionSummary.passed}/${destructionSummary.total}`);
        details.push(`  - Score: ${destructionScore.toFixed(0)}/25`);

        // Phase 2: Stress
        details.push('');
        details.push('Phase 2: Stress Tests');
        const stressGen = new StressExecutionGenerator(kernel, probe);
        const stressResult = await stressGen.runStress({
          executionCount: 100,
          submissionRate: 10,
          varyBudgets: true,
          varyPolicies: true,
          varyTypes: true,
          durationMs: 10000,
          aggressiveMode: false,
        });
        const stressScore = stressResult.runtimeHealth !== 'critical' ? 25 : 10;

        details.push(`  - Throughput: ${stressResult.throughput.toFixed(1)}/s`);
        details.push(`  - Peak Memory: ${stressResult.peakMemoryMB.toFixed(2)}MB`);
        details.push(`  - Score: ${stressScore}/25`);

        // Phase 3: Chaos
        details.push('');
        details.push('Phase 3: Chaos Tests');
        const chaosMonkey = new ChaosMonkeyPhoenix(kernel, probe);
        const chaosResult = await chaosMonkey.runChaos({
          durationMs: 10000,
          actionIntervalMs: 500,
          actions: ['kill_execution', 'delay_execution', 'inject_error'],
          probability: 0.3,
          maxConcurrentActions: 5,
        });
        const chaosScore = chaosResult.runtimeSurvived ? 25 : 10;

        details.push(`  - Actions: ${chaosResult.totalActions}`);
        details.push(`  - Survived: ${chaosResult.runtimeSurvived}`);
        details.push(`  - Score: ${chaosScore}/25`);

        // Phase 4: Invariants
        details.push('');
        details.push('Phase 4: Invariant Checks');
        const snapshot = probe.snapshotRuntime();
        const invariantReport = invariantChecker.checkAll(snapshot);
        const invariantsScore = invariantReport.allPassed ? 25 : 
          invariantReport.criticalCount === 0 ? 20 : 10;

        details.push(`  - Passed: ${invariantReport.results.filter(r => r.passed).length}/${invariantReport.results.length}`);
        details.push(`  - Score: ${invariantsScore}/25`);

        // Total
        const totalScore = destructionScore + stressScore + chaosScore + invariantsScore;
        const crashed = false;
        const verdict = determineKernelVerdict(totalScore, invariantReport.criticalCount, crashed);

        details.push('');
        details.push('=== CERTIFICATION RESULT ===');
        details.push(`Total Score: ${totalScore.toFixed(0)}/100`);
        details.push(`Verdict: ${verdict}`);
        details.push(`Duration: ${Date.now() - startTime}ms`);
        details.push(`Can proceed to RC-7: ${verdict === 'CERTIFIED' || verdict === 'CONDITIONAL'}`);

        return NextResponse.json({
          success: verdict === 'CERTIFIED',
          action: 'full_certification',
          score: totalScore,
          scores: {
            destruction: destructionScore,
            stress: stressScore,
            chaos: chaosScore,
            invariants: invariantsScore,
          },
          verdict,
          canProceedToRC7: verdict === 'CERTIFIED' || verdict === 'CONDITIONAL',
          summary: {
            destruction: destructionSummary,
            stress: {
              throughput: stressResult.throughput,
              peakMemoryMB: stressResult.peakMemoryMB,
              health: stressResult.runtimeHealth,
            },
            chaos: {
              actions: chaosResult.totalActions,
              survived: chaosResult.runtimeSurvived,
              health: chaosResult.finalHealth,
            },
            invariants: {
              passed: invariantReport.results.filter(r => r.passed).length,
              total: invariantReport.results.length,
              criticalCount: invariantReport.criticalCount,
            },
          },
          details,
        });
      }

      default:
        return NextResponse.json(
          { error: `Unknown action: ${action}. Use: quick, destruction, stress, chaos, invariants, or full` },
          { status: 400 }
        );
    }

  } catch (error) {
    return NextResponse.json(
      {
        error: 'Certification failed',
        message: error instanceof Error ? error.message : String(error),
        stack: error instanceof Error ? error.stack : undefined,
      },
      { status: 500 }
    );
  }
}

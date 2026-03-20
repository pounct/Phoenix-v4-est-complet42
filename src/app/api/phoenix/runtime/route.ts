/**
 * Phoenix v4 - RC-6: Runtime Core API
 * 
 * THE MINIMAL RUNTIME KERNEL
 * 
 * Exposes the Phoenix Runtime Core functionality:
 *   - Execution lifecycle management
 *   - Runtime control layer
 *   - Invariant checking
 *   - Health monitoring
 * 
 * Endpoints:
 *   GET  /api/phoenix/runtime              - Runtime status
 *   GET  /api/phoenix/runtime?info         - Runtime info
 *   POST /api/phoenix/runtime              - Submit execution
 */

import { NextRequest, NextResponse } from 'next/server';
import {
  createPhoenixRuntime,
  ExecutionKernel,
} from '@/lib/phoenix/core/runtime_control_layer';
import {
  PHOENIX_RUNTIME_LAWS,
  ExecutionLifecycleState,
  VALID_TRANSITIONS,
  createDefaultExecutionBudget,
  createDefaultExecutionPolicies,
} from '@/lib/phoenix/core/runtime_execution_model';

// Singleton runtime kernel
let runtimeInstance: ExecutionKernel | null = null;

function getRuntime(): ExecutionKernel {
  if (!runtimeInstance) {
    runtimeInstance = createPhoenixRuntime();
  }
  return runtimeInstance;
}

export async function GET(request: NextRequest) {
  const searchParams = request.nextUrl.searchParams;
  const action = searchParams.get('action') || 'status';

  try {
    const runtime = getRuntime();

    // Info mode - return runtime architecture info
    if (action === 'info') {
      return NextResponse.json({
        name: 'Phoenix Minimal Runtime Core',
        version: 'RC-6',
        philosophy: {
          principle: 'The smallest kernel impossible to break',
          coreInsight: 'Agents define WHAT, Runtime controls HOW',
        },
        runtimeLaws: Object.values(PHOENIX_RUNTIME_LAWS),
        executionLifecycle: {
          states: Object.keys(VALID_TRANSITIONS),
          transitions: VALID_TRANSITIONS,
        },
        coreObjects: [
          {
            name: 'Execution',
            description: 'The central runtime object - everything revolves around Execution, not Agent',
          },
          {
            name: 'ExecutionContext',
            description: 'Isolated state - never shared globally, always execution-scoped',
          },
          {
            name: 'ExecutionDomain',
            description: 'Isolation boundary - provides fault containment and state isolation',
          },
          {
            name: 'ExecutionBudget',
            description: 'Resource limits - time, memory, retries, steps, trace size',
          },
          {
            name: 'ExecutionPolicies',
            description: 'Configurable behavior - enables extensibility without modifying core',
          },
        ],
        controlLayer: [
          {
            name: 'ExecutionController',
            responsibility: 'Orchestrates execution lifecycle, enforces runtime authority',
            enforcesLaws: ['NO_SAFEGUARD_BYPASS', 'NO_INFINITE_LOOP'],
          },
          {
            name: 'ProgressTracker',
            responsibility: 'Detects cognitive stagnation and loops',
            enforcesLaws: ['NO_INFINITE_LOOP', 'NO_UNDEFINED_PROGRESS'],
          },
          {
            name: 'BudgetEnforcer',
            responsibility: 'Enforces resource limits',
            enforcesLaws: ['NO_UNBOUNDED_MEMORY', 'NO_RETRY_EXPLOSION'],
          },
          {
            name: 'CapabilitySandbox',
            responsibility: 'Contains capability execution safely',
            enforcesLaws: ['NO_CRASH_PROPAGATION'],
          },
        ],
        defaultBudget: createDefaultExecutionBudget(),
        defaultPolicies: createDefaultExecutionPolicies(),
      });
    }

    // Status mode - return runtime statistics
    const stats = runtime.getStats();

    return NextResponse.json({
      status: 'operational',
      runtime: 'Phoenix Minimal Runtime Core',
      version: 'RC-6',
      statistics: stats,
      health: {
        state: stats.activeExecutions > 100 ? 'under_pressure' : 'healthy',
        message: stats.activeExecutions > 100 
          ? `${stats.activeExecutions} active executions`
          : 'Runtime operating normally',
      },
    });

  } catch (error) {
    return NextResponse.json(
      {
        error: 'Runtime operation failed',
        message: error instanceof Error ? error.message : String(error),
      },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}));
    const { action = 'submit', execution } = body;
    const runtime = getRuntime();

    switch (action) {
      case 'submit': {
        if (!execution) {
          return NextResponse.json(
            { error: 'Execution definition required' },
            { status: 400 }
          );
        }

        const newExecution = runtime.submit({
          id: execution.id || `agent-${Date.now()}`,
          type: execution.type || 'generic',
          goal: execution.goal || 'Execute task',
          capabilities: execution.capabilities || [],
          config: execution.config || {},
        });

        return NextResponse.json({
          success: true,
          execution: {
            id: newExecution.id,
            lifecycleState: newExecution.lifecycleState,
            createdAt: newExecution.createdAt,
          },
        });
      }

      case 'start': {
        const { executionId } = body;
        if (!executionId) {
          return NextResponse.json(
            { error: 'executionId required' },
            { status: 400 }
          );
        }

        const result = runtime.getController().startExecution(executionId);
        return NextResponse.json({
          success: result.success,
          execution: result.execution ? {
            id: result.execution.id,
            lifecycleState: result.execution.lifecycleState,
          } : undefined,
          error: result.error,
        });
      }

      case 'cancel': {
        const { executionId, reason } = body;
        if (!executionId) {
          return NextResponse.json(
            { error: 'executionId required' },
            { status: 400 }
          );
        }

        const result = runtime.getController().cancelExecution(executionId, reason);
        return NextResponse.json({
          success: result.success,
          execution: result.execution ? {
            id: result.execution.id,
            lifecycleState: result.execution.lifecycleState,
          } : undefined,
          error: result.error,
        });
      }

      case 'health': {
        const { executionId } = body;
        if (!executionId) {
          return NextResponse.json(
            { error: 'executionId required' },
            { status: 400 }
          );
        }

        const health = runtime.getController().checkHealth(executionId);
        return NextResponse.json({
          executionId,
          health,
        });
      }

      case 'status': {
        const { executionId } = body;
        if (!executionId) {
          return NextResponse.json(
            { error: 'executionId required' },
            { status: 400 }
          );
        }

        const status = runtime.getStatus(executionId);
        if (!status) {
          return NextResponse.json(
            { error: 'Execution not found' },
            { status: 404 }
          );
        }

        return NextResponse.json(status);
      }

      default:
        return NextResponse.json(
          { error: `Unknown action: ${action}` },
          { status: 400 }
        );
    }

  } catch (error) {
    return NextResponse.json(
      {
        error: 'Runtime operation failed',
        message: error instanceof Error ? error.message : String(error),
      },
      { status: 500 }
    );
  }
}

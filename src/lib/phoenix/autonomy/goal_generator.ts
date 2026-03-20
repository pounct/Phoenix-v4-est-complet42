/**
 * Phoenix v4 - Goal Generator
 * 
 * OPPORTUNITY-BASED GOAL GENERATION
 * 
 * Critical Principles:
 *   - Autonomy creates GOAL PROPOSALS, not tasks
 *   - Goals must be JUSTIFIED by signals
 *   - Never generate random goals
 *   - Each goal has clear expected value
 * 
 * Sources:
 *   - Learning signals (strategy performance)
 *   - Cost anomalies (budget concerns)
 *   - Repeated failures (pattern detection)
 *   - Performance drops (quality issues)
 *   - Unused capabilities (optimization)
 */

import type { StrategyName } from '../strategy';
import type {
  PhoenixGoal,
  GoalType,
  GoalTrigger,
  GoalPriority,
  GoalRiskLevel,
  AutonomySignal,
} from './autonomy_types';
import { getGoalMemory, GoalMemory } from './goal_memory';
import type { AggregatedLearningMetrics } from '../learning';

// ============================================
// TYPES
// ============================================

export interface GenerationContext {
  // From Phase 7 Strategy
  strategyMetrics?: Map<StrategyName, AggregatedLearningMetrics>;
  
  // From Phase 8 Learning
  learningSignals?: AutonomySignal[];
  
  // From Phase 9 Gateway
  gatewayHealth?: {
    avgLatency: number;
    avgCost: number;
    successRate: number;
  };
  
  // Execution context
  executionCount: number;
  failureCount: number;
  recentErrors: string[];
}

export interface GoalTemplate {
  type: GoalType;
  title: string;
  descriptionTemplate: string;
  priority: GoalPriority;
  riskLevel: GoalRiskLevel;
  valueEstimate: number;
  successEstimate: number;
  costEstimate: number;
  durationEstimate: number;
  suggestedStrategy?: StrategyName;
}

export interface GenerationResult {
  goals: PhoenixGoal[];
  signalsProcessed: string[];
  reasons: string[];
}

// ============================================
// GOAL GENERATOR
// ============================================

export class GoalGenerator {
  private memory: GoalMemory;
  private goalCounter: number = 0;
  
  constructor(memory?: GoalMemory) {
    this.memory = memory || getGoalMemory();
  }
  
  // ============================================
  // MAIN API
  // ============================================
  
  /**
   * Generate goals from context
   */
  generateFromContext(context: GenerationContext): GenerationResult {
    const goals: PhoenixGoal[] = [];
    const signalsProcessed: string[] = [];
    const reasons: string[] = [];
    
    // 1. Check for optimization opportunities
    const optimizationGoals = this.generateOptimizationGoals(context);
    goals.push(...optimizationGoals.goals);
    reasons.push(...optimizationGoals.reasons);
    
    // 2. Check for maintenance needs
    const maintenanceGoals = this.generateMaintenanceGoals(context);
    goals.push(...maintenanceGoals.goals);
    reasons.push(...maintenanceGoals.reasons);
    
    // 3. Check for investigation needs
    const investigationGoals = this.generateInvestigationGoals(context);
    goals.push(...investigationGoals.goals);
    reasons.push(...investigationGoals.reasons);
    
    // 4. Check for recovery needs
    const recoveryGoals = this.generateRecoveryGoals(context);
    goals.push(...recoveryGoals.goals);
    reasons.push(...recoveryGoals.reasons);
    
    // 5. Check for learning opportunities
    const learningGoals = this.generateLearningGoals(context);
    goals.push(...learningGoals.goals);
    reasons.push(...learningGoals.reasons);
    
    // Filter out duplicates
    const uniqueGoals = this.filterDuplicates(goals);
    
    return {
      goals: uniqueGoals,
      signalsProcessed,
      reasons,
    };
  }
  
  // ============================================
  // GOAL TYPE GENERATORS
  // ============================================
  
  /**
   * Generate optimization goals
   * 
   * Triggers:
   *   - Performance below baseline
   *   - Cost above threshold
   *   - Strategy underperforming
   */
  generateOptimizationGoals(context: GenerationContext): { goals: PhoenixGoal[]; reasons: string[] } {
    const goals: PhoenixGoal[] = [];
    const reasons: string[] = [];
    
    // Check gateway health for optimization opportunities
    if (context.gatewayHealth) {
      const { avgLatency, avgCost, successRate } = context.gatewayHealth;
      
      // High latency optimization
      if (avgLatency > 2000) {
        const goal = this.createGoal({
          type: 'optimization',
          title: 'Reduce execution latency',
          description: `Average latency (${avgLatency}ms) exceeds optimal threshold. Investigate model routing and caching opportunities.`,
          rationale: 'High latency impacts user experience and system responsiveness',
          priority: 'high',
          riskLevel: 'low',
          expectedValue: 0.7,
          successProbability: 0.8,
          costEstimate: 0.01,
          suggestedStrategy: 'deep',
          trigger: 'optimization_signal',
        });
        goals.push(goal);
        reasons.push('High latency detected');
      }
      
      // High cost optimization
      if (avgCost > 0.03) {
        const goal = this.createGoal({
          type: 'optimization',
          title: 'Optimize cost efficiency',
          description: `Average cost per execution ($${avgCost.toFixed(3)}) is above optimal. Review model selection and prompt efficiency.`,
          rationale: 'Cost optimization ensures sustainable operation',
          priority: 'medium',
          riskLevel: 'low',
          expectedValue: 0.6,
          successProbability: 0.7,
          costEstimate: 0.02,
          suggestedStrategy: 'fast',
          trigger: 'cost_anomaly',
        });
        goals.push(goal);
        reasons.push('High cost detected');
      }
    }
    
    // Check strategy metrics for underperforming strategies
    if (context.strategyMetrics) {
      for (const [strategy, metrics] of context.strategyMetrics) {
        if (metrics.normalizedScore < 0.7 && metrics.sampleCount > 20) {
          const goal = this.createGoal({
            type: 'optimization',
            title: `Improve ${strategy} strategy performance`,
            description: `Strategy "${strategy}" is underperforming with score ${metrics.normalizedScore.toFixed(2)}. Investigate causes and tune parameters.`,
            rationale: 'Underperforming strategies reduce overall system quality',
            priority: 'medium',
            riskLevel: 'medium',
            expectedValue: 0.65,
            successProbability: 0.6,
            costEstimate: 0.02,
            suggestedStrategy: 'deep',
            trigger: 'performance_drop',
          });
          goals.push(goal);
          reasons.push(`Strategy ${strategy} underperforming`);
        }
      }
    }
    
    return { goals, reasons };
  }
  
  /**
   * Generate maintenance goals
   * 
   * Triggers:
   *   - High memory usage
   *   - Stale cache
   *   - Old observations
   */
  generateMaintenanceGoals(context: GenerationContext): { goals: PhoenixGoal[]; reasons: string[] } {
    const goals: PhoenixGoal[] = [];
    const reasons: string[] = [];
    
    // Check for high execution count (might need cleanup)
    if (context.executionCount > 1000) {
      const goal = this.createGoal({
        type: 'maintenance',
        title: 'Perform system maintenance',
        description: 'System has processed many executions. Consider clearing caches and optimizing memory.',
        rationale: 'Regular maintenance ensures optimal performance',
        priority: 'low',
        riskLevel: 'low',
        expectedValue: 0.4,
        successProbability: 0.95,
        costEstimate: 0.005,
        suggestedStrategy: 'fast',
        trigger: 'maintenance_due',
      });
      goals.push(goal);
      reasons.push('High execution count');
    }
    
    return { goals, reasons };
  }
  
  /**
   * Generate investigation goals
   * 
   * Triggers:
   *   - Repeated failures
   *   - Anomalies detected
   *   - Unknown patterns
   */
  generateInvestigationGoals(context: GenerationContext): { goals: PhoenixGoal[]; reasons: string[] } {
    const goals: PhoenixGoal[] = [];
    const reasons: string[] = [];
    
    // Check for repeated failures
    if (context.recentErrors.length >= 3) {
      const uniqueErrors = [...new Set(context.recentErrors)];
      
      if (uniqueErrors.length >= 2) {
        const goal = this.createGoal({
          type: 'investigation',
          title: 'Investigate failure patterns',
          description: `Multiple distinct errors detected: ${uniqueErrors.slice(0, 3).join(', ')}. Investigate root causes.`,
          rationale: 'Understanding failure patterns prevents future issues',
          priority: 'high',
          riskLevel: 'medium',
          expectedValue: 0.75,
          successProbability: 0.65,
          costEstimate: 0.02,
          suggestedStrategy: 'deep',
          trigger: 'repeated_failure',
        });
        goals.push(goal);
        reasons.push('Repeated failures detected');
      }
    }
    
    // Check for anomalies in gateway health
    if (context.gatewayHealth && context.gatewayHealth.successRate < 0.9) {
      const goal = this.createGoal({
        type: 'investigation',
        title: 'Investigate success rate drop',
        description: `Success rate has dropped to ${(context.gatewayHealth.successRate * 100).toFixed(1)}%. Investigate causes.`,
        rationale: 'Success rate drops indicate systemic issues',
        priority: 'high',
        riskLevel: 'medium',
        expectedValue: 0.8,
        successProbability: 0.7,
        costEstimate: 0.02,
        suggestedStrategy: 'react',
        trigger: 'performance_drop',
      });
      goals.push(goal);
      reasons.push('Success rate drop detected');
    }
    
    return { goals, reasons };
  }
  
  /**
   * Generate recovery goals
   * 
   * Triggers:
   *   - System in degraded state
   *   - Critical failures
   */
  generateRecoveryGoals(context: GenerationContext): { goals: PhoenixGoal[]; reasons: string[] } {
    const goals: PhoenixGoal[] = [];
    const reasons: string[] = [];
    
    // Check for critical failure rate
    const failureRate = context.executionCount > 0 
      ? context.failureCount / context.executionCount 
      : 0;
    
    if (failureRate > 0.1) {
      const goal = this.createGoal({
        type: 'recovery',
        title: 'Recover from degraded state',
        description: `Failure rate is ${(failureRate * 100).toFixed(1)}%. Initiate recovery procedures.`,
        rationale: 'High failure rate requires immediate attention',
        priority: 'critical',
        riskLevel: 'high',
        expectedValue: 0.9,
        successProbability: 0.8,
        costEstimate: 0.03,
        suggestedStrategy: 'react',
        trigger: 'repeated_failure',
      });
      goals.push(goal);
      reasons.push('High failure rate detected');
    }
    
    return { goals, reasons };
  }
  
  /**
   * Generate learning goals
   * 
   * Triggers:
   *   - Low learning samples
   *   - Unused capabilities
   *   - Knowledge gaps
   */
  generateLearningGoals(context: GenerationContext): { goals: PhoenixGoal[]; reasons: string[] } {
    const goals: PhoenixGoal[] = [];
    const reasons: string[] = [];
    
    // Check for unused strategies
    if (context.strategyMetrics) {
      const usedStrategies = new Set<StrategyName>();
      for (const [strategy, metrics] of context.strategyMetrics) {
        if (metrics.sampleCount > 5) {
          usedStrategies.add(strategy);
        }
      }
      
      const allStrategies: StrategyName[] = ['fast', 'deep', 'react', 'research', 'verification'];
      const unusedStrategies = allStrategies.filter(s => !usedStrategies.has(s));
      
      if (unusedStrategies.length > 0 && context.executionCount > 50) {
        const goal = this.createGoal({
          type: 'learning',
          title: 'Explore unused strategies',
          description: `Strategies ${unusedStrategies.join(', ')} have not been used. Consider exploration to expand capabilities.`,
          rationale: 'Exploring unused strategies improves adaptability',
          priority: 'low',
          riskLevel: 'low',
          expectedValue: 0.5,
          successProbability: 0.9,
          costEstimate: 0.01,
          suggestedStrategy: 'react',
          trigger: 'unused_capability',
        });
        goals.push(goal);
        reasons.push('Unused strategies detected');
      }
    }
    
    return { goals, reasons };
  }
  
  // ============================================
  // HELPERS
  // ============================================
  
  /**
   * Create a goal from template
   */
  private createGoal(params: {
    type: GoalType;
    title: string;
    description: string;
    rationale: string;
    priority: GoalPriority;
    riskLevel: GoalRiskLevel;
    expectedValue: number;
    successProbability: number;
    costEstimate: number;
    suggestedStrategy?: StrategyName;
    trigger: GoalTrigger;
  }): PhoenixGoal {
    this.goalCounter++;
    
    return {
      id: `goal-${Date.now()}-${this.goalCounter}`,
      type: params.type,
      createdAt: new Date(),
      title: params.title,
      description: params.description,
      rationale: params.rationale,
      priority: params.priority,
      riskLevel: params.riskLevel,
      expectedValue: params.expectedValue,
      successProbability: params.successProbability,
      costEstimate: params.costEstimate,
      confidence: 0.7, // Default confidence
      strategicAlignment: 0.7,
      urgencyScore: params.priority === 'critical' ? 1.0 : 
                    params.priority === 'high' ? 0.8 : 
                    params.priority === 'medium' ? 0.5 : 0.3,
      suggestedStrategy: params.suggestedStrategy,
      estimatedDuration: params.costEstimate > 0.02 ? 5000 : 2000,
      dependencies: [],
      constraints: {
        maxCost: params.costEstimate * 2,
        maxDuration: 10000,
        requiredCapabilities: [],
        forbiddenActions: [],
      },
      source: {
        trigger: params.trigger,
        signals: [],
        context: {},
      },
      status: 'pending',
    };
  }
  
  /**
   * Filter duplicate goals
   */
  private filterDuplicates(goals: PhoenixGoal[]): PhoenixGoal[] {
    const unique: PhoenixGoal[] = [];
    
    for (const goal of goals) {
      // Check if similar goal already exists
      if (!this.memory.hasSimilarGoal(goal.type, goal.description)) {
        unique.push(goal);
      }
    }
    
    return unique;
  }
}

// ============================================
// SINGLETON
// ============================================

let instance: GoalGenerator | null = null;

export function getGoalGenerator(): GoalGenerator {
  if (!instance) {
    instance = new GoalGenerator();
  }
  return instance;
}

export function createGoalGenerator(memory?: GoalMemory): GoalGenerator {
  return new GoalGenerator(memory);
}

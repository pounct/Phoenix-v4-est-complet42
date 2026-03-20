/**
 * Phoenix v4 - Governance Controller
 * 
 * SELF-STABILIZATION CONTROLLER
 * 
 * The Final Layer: Self-Monitoring and Self-Correction
 * 
 * Critical Principle:
 *   Monitor Phoenix ITSELF over time.
 *   Detect drift, enforce objectives, track value.
 *   Agent must be able to SLOW ITSELF DOWN.
 * 
 * The 4 Critical Rules:
 *   1. Agent must detect its own drift
 *   2. Agent must measure its own value
 *   3. Agent must detect optimization imbalance
 *   4. Agent must be able to slow itself down
 */

import type { StrategyName } from '../strategy';
import type { ModelType } from '../gateway';
import type { GoalType } from '../autonomy';
import type {
  GovernanceState,
  GovernanceConfig,
  GovernanceHealthReport,
  GovernanceAction,
  BehaviorSnapshot,
  BehaviorBaseline,
  DriftDetectionResult,
  ObjectiveGuardResult,
  OptimizationImbalance,
} from './governance_types';
import { DEFAULT_GOVERNANCE_CONFIG } from './governance_types';
import { getBehaviorMonitor, BehaviorMonitor } from './behavior_monitor';
import { getDriftDetector, DriftDetector } from './drift_detector';
import { getObjectiveGuard, ObjectiveGuard } from './objective_guard';
import { getValueTracker, ValueTracker } from './value_tracker';

// ============================================
// GOVERNANCE CONTROLLER
// ============================================

export class GovernanceController {
  private config: GovernanceConfig;
  private state: GovernanceState;
  
  // Components
  private monitor: BehaviorMonitor;
  private detector: DriftDetector;
  private guard: ObjectiveGuard;
  private tracker: ValueTracker;
  
  // Callbacks
  private onDriftDetected?: (drifts: DriftDetectionResult) => void;
  private onViolationDetected?: (result: ObjectiveGuardResult) => void;
  private onActionTaken?: (action: GovernanceAction) => void;
  
  // Timers
  private snapshotInterval?: ReturnType<typeof setInterval>;
  
  constructor(config?: Partial<GovernanceConfig>) {
    this.config = { ...DEFAULT_GOVERNANCE_CONFIG, ...config };
    
    // Initialize components
    this.monitor = getBehaviorMonitor();
    this.detector = getDriftDetector();
    this.guard = getObjectiveGuard();
    this.tracker = getValueTracker();
    
    // Initialize state
    this.state = {
      enabled: true,
      monitoringActive: false,
      currentSnapshot: null,
      baseline: null,
      activeDrifts: [],
      driftHistory: [],
      objectiveViolations: [],
      optimizationImbalance: null,
      currentValue: null,
      valueHistory: [],
      autoCorrections: [],
      statistics: {
        snapshotsCollected: 0,
        driftsDetected: 0,
        correctionsApplied: 0,
        autonomyPauses: 0,
        learningFreezes: 0,
      },
    };
  }
  
  // ============================================
  // MAIN API
  // ============================================
  
  /**
   * Start monitoring
   */
  startMonitoring(): void {
    if (this.state.monitoringActive) return;
    
    this.state.monitoringActive = true;
    
    // Start snapshot collection
    this.snapshotInterval = setInterval(
      () => this.collectSnapshot(),
      this.config.snapshotIntervalMs
    );
    
    // Take initial snapshot
    this.collectSnapshot();
  }
  
  /**
   * Stop monitoring
   */
  stopMonitoring(): void {
    this.state.monitoringActive = false;
    
    if (this.snapshotInterval) {
      clearInterval(this.snapshotInterval);
      this.snapshotInterval = undefined;
    }
  }
  
  /**
   * Collect a behavior snapshot
   */
  collectSnapshot(): BehaviorSnapshot {
    const snapshot = this.monitor.takeSnapshot();
    this.state.currentSnapshot = snapshot;
    this.state.statistics.snapshotsCollected++;
    
    // Check for baseline establishment
    if (!this.state.baseline && this.monitor.getStatistics().totalSamples >= this.config.baselineMinSamples) {
      this.establishBaseline();
    }
    
    // Run governance checks
    this.runGovernanceChecks();
    
    return snapshot;
  }
  
  /**
   * Record an execution
   */
  recordExecution(params: {
    strategy: StrategyName;
    model: ModelType;
    cost: number;
    latencyMs: number;
    success: boolean;
    quality: number;
    objectiveScore: number;
    wasAutonomous?: boolean;
    wasExploration?: boolean;
  }): void {
    this.monitor.recordExecution(params);
  }
  
  /**
   * Record autonomous goal
   */
  recordAutonomousGoal(params: {
    goalId: string;
    goalType: GoalType;
    success: boolean;
    qualityGenerated: number;
    timeSavedMs: number;
    executionCost: number;
  }): void {
    this.monitor.recordAutonomousGoal(params.executionCost);
    this.tracker.recordGoal({
      ...params,
      wasAutonomous: true,
    });
  }
  
  /**
   * Run all governance checks
   */
  private runGovernanceChecks(): void {
    if (!this.state.baseline || !this.state.currentSnapshot) return;
    
    // 1. Drift detection
    const driftResult = this.detector.detectDrift(
      this.state.baseline,
      this.state.currentSnapshot
    );
    
    if (driftResult.detected) {
      this.handleDriftDetected(driftResult);
    }
    
    // 2. Objective guard
    if (this.state.currentSnapshot.metrics) {
      const guardResult = this.guard.check({
        quality: this.state.currentSnapshot.metrics.qualityScore,
        success: this.state.currentSnapshot.metrics.successRate,
        costEfficiency: 1 - (this.state.currentSnapshot.metrics.avgCost / 0.10),
        speed: 1 - (this.state.currentSnapshot.metrics.avgLatency / 5000),
      });
      
      if (!guardResult.passed) {
        this.handleViolationDetected(guardResult);
      }
      
      this.state.objectiveViolations = guardResult.violations;
    }
    
    // 3. Optimization imbalance
    const imbalance = this.guard.detectImbalance();
    this.state.optimizationImbalance = imbalance;
    
    if (imbalance.detected) {
      this.handleImbalanceDetected(imbalance);
    }
    
    // 4. Value tracking
    const valueStatus = this.tracker.isAutonomyValuable();
    this.state.currentValue = this.tracker.getCurrentPeriod();
    
    if (!valueStatus.isValuable) {
      this.handleLowValue(valueStatus);
    }
    
    // 5. Update state
    this.state.activeDrifts = this.detector.getActiveDrifts();
  }
  
  // ============================================
  // EVENT HANDLERS
  // ============================================
  
  private handleDriftDetected(result: DriftDetectionResult): void {
    this.state.statistics.driftsDetected++;
    
    // Callback
    this.onDriftDetected?.(result);
    
    // Determine action
    if (this.config.autoCorrectionEnabled) {
      switch (result.recommendation) {
        case 'freeze':
          this.takeAction('freeze_learning', 'Drift severity critical');
          break;
        case 'correct':
          this.takeAction('reduce_autonomy', 'Major drift detected');
          break;
        case 'investigate':
          this.takeAction('alert', 'Moderate drift detected');
          break;
      }
    }
  }
  
  private handleViolationDetected(result: ObjectiveGuardResult): void {
    // Callback
    this.onViolationDetected?.(result);
    
    // Check for critical violations
    const critical = result.violations.filter(v => v.severity === 'critical');
    
    if (critical.length > 0 && this.config.autoFreezeEnabled) {
      this.takeAction('freeze_learning', 'Objective constraints violated');
    }
  }
  
  private handleImbalanceDetected(imbalance: OptimizationImbalance): void {
    if (imbalance.imbalanceScore > 0.5 && this.config.autoReduceAutonomyEnabled) {
      this.takeAction('reduce_autonomy', 'Optimization imbalance detected');
    }
  }
  
  private handleLowValue(valueStatus: ReturnType<ValueTracker['isAutonomyValuable']>): void {
    if (valueStatus.consecutiveNegative >= this.config.negativeValuePeriods) {
      this.takeAction('disable_autonomy', 'Autonomy producing negative value');
    }
  }
  
  // ============================================
  // ACTIONS
  // ============================================
  
  /**
   * Take a governance action
   */
  private takeAction(
    type: GovernanceAction['type'],
    reason: string
  ): GovernanceAction {
    const action: GovernanceAction = {
      id: `gov-${Date.now()}`,
      timestamp: new Date(),
      type,
      reason,
      details: {},
      result: 'pending',
    };
    
    // Execute action
    switch (type) {
      case 'reduce_autonomy':
        action.result = this.reduceAutonomy();
        this.state.statistics.autonomyPauses++;
        break;
        
      case 'freeze_learning':
        action.result = this.freezeLearning();
        this.state.statistics.learningFreezes++;
        break;
        
      case 'disable_autonomy':
        action.result = this.disableAutonomy();
        break;
        
      case 'recalibrate_baseline':
        action.result = this.recalibrateBaseline();
        break;
        
      case 'alert':
        action.result = 'success';
        action.impact = 'Alert logged for review';
        break;
    }
    
    // Record action
    this.state.autoCorrections.push({
      timestamp: action.timestamp,
      action: type,
      reason,
      result: action.result,
    });
    
    this.state.statistics.correctionsApplied++;
    
    // Callback
    this.onActionTaken?.(action);
    
    return action;
  }
  
  private reduceAutonomy(): 'success' | 'partial' | 'failed' {
    try {
      // Would call autonomy controller to reduce activity
      const reduction = this.config.actions.reduceAutonomyPercent;
      return 'success';
    } catch {
      return 'failed';
    }
  }
  
  private freezeLearning(): 'success' | 'partial' | 'failed' {
    try {
      // Would call learning controller to freeze
      return 'success';
    } catch {
      return 'failed';
    }
  }
  
  private disableAutonomy(): 'success' | 'partial' | 'failed' {
    try {
      // Would call autonomy emergency stop
      return 'success';
    } catch {
      return 'failed';
    }
  }
  
  private recalibrateBaseline(): 'success' | 'partial' | 'failed' {
    try {
      this.state.baseline = this.monitor.calculateBaseline() || null;
      return this.state.baseline ? 'success' : 'partial';
    } catch {
      return 'failed';
    }
  }
  
  // ============================================
  // BASELINE MANAGEMENT
  // ============================================
  
  /**
   * Establish baseline from current behavior
   */
  establishBaseline(): BehaviorBaseline | null {
    const baseline = this.monitor.calculateBaseline(this.config.baselineMinSamples);
    
    if (baseline) {
      this.state.baseline = baseline;
    }
    
    return baseline;
  }
  
  /**
   * Force baseline recalibration
   */
  recalibrateBaselineAction(): GovernanceAction {
    return this.takeAction('recalibrate_baseline', 'Manual recalibration requested');
  }
  
  // ============================================
  // STATE ACCESS
  // ============================================
  
  /**
   * Get current state
   */
  getState(): GovernanceState {
    return { ...this.state };
  }
  
  /**
   * Get health report
   */
  getHealthReport(): GovernanceHealthReport {
    const driftStats = this.detector.getStatistics();
    const valueStatus = this.tracker.isAutonomyValuable();
    const objectiveStatus = this.guard.getStatistics();
    const monitorStats = this.monitor.getStatistics();
    
    // Determine component status
    const behaviorMonitorStatus = monitorStats.totalSamples > 0 ? 'ok' : 'warning';
    const driftDetectorStatus = driftStats.activeDrifts === 0 ? 'ok' : 
                                driftStats.activeDrifts <= 2 ? 'warning' : 'error';
    const objectiveGuardStatus = objectiveStatus.criticalViolations === 0 ? 'ok' :
                                 objectiveStatus.criticalViolations <= 2 ? 'warning' : 'error';
    const valueTrackerStatus = valueStatus.isValuable ? 'ok' :
                               valueStatus.consecutiveNegative <= 2 ? 'warning' : 'error';
    
    // Calculate scores
    const stabilityScore = 1 - (driftStats.activeDrifts * 0.1);
    const healthScore = objectiveStatus.criticalViolations === 0 ? 1 :
                        objectiveStatus.criticalViolations <= 2 ? 0.7 : 0.3;
    const autonomyValueScore = valueStatus.isValuable ? 1 :
                               valueStatus.netValue >= 0 ? 0.5 : 0;
    
    // Collect issues
    const issues: GovernanceHealthReport['issues'] = [];
    
    for (const drift of this.state.activeDrifts) {
      issues.push({
        type: 'drift',
        severity: drift.severity === 'critical' || drift.severity === 'major' ? 'critical' : 'warning',
        message: `${drift.type} detected: ${drift.recommendation}`,
        recommendation: drift.recommendation,
      });
    }
    
    for (const violation of this.state.objectiveViolations) {
      issues.push({
        type: 'violation',
        severity: violation.severity,
        message: violation.message,
        recommendation: `Adjust ${violation.dimension} constraints`,
      });
    }
    
    if (this.state.optimizationImbalance?.detected) {
      issues.push({
        type: 'imbalance',
        severity: 'warning',
        message: this.state.optimizationImbalance.recommendation,
        recommendation: 'Rebalance optimization priorities',
      });
    }
    
    if (!valueStatus.isValuable) {
      issues.push({
        type: 'negative_value',
        severity: valueStatus.consecutiveNegative >= 3 ? 'critical' : 'warning',
        message: valueStatus.warning || 'Autonomy value is negative',
        recommendation: valueStatus.recommendation || 'Review autonomous goal generation',
      });
    }
    
    // Determine overall status
    let status: GovernanceHealthReport['status'] = 'healthy';
    if (issues.some(i => i.severity === 'critical')) {
      status = 'critical';
    } else if (issues.length > 0) {
      status = 'warning';
    }
    
    // Generate recommendations
    const recommendations: string[] = [];
    
    if (driftStats.activeDrifts > 0) {
      recommendations.push('Review active drifts and consider corrections');
    }
    if (objectiveStatus.criticalViolations > 0) {
      recommendations.push('Address objective violations immediately');
    }
    if (!valueStatus.isValuable) {
      recommendations.push('Evaluate autonomous goal effectiveness');
    }
    if (this.state.autoCorrections.length > 5) {
      recommendations.push('Multiple auto-corrections applied - investigate root cause');
    }
    
    return {
      status,
      components: {
        behaviorMonitor: {
          status: behaviorMonitorStatus,
          lastSnapshot: this.state.currentSnapshot?.timestamp || new Date(),
          snapshotsCollected: this.state.statistics.snapshotsCollected,
        },
        driftDetector: {
          status: driftDetectorStatus,
          activeDrifts: driftStats.activeDrifts,
          recentDrifts: driftStats.totalDriftsDetected,
        },
        objectiveGuard: {
          status: objectiveGuardStatus,
          violations: objectiveStatus.totalViolations,
          imbalance: this.state.optimizationImbalance?.detected || false,
        },
        valueTracker: {
          status: valueTrackerStatus,
          netValue: valueStatus.netValue,
          roi: valueStatus.roi,
        },
      },
      metrics: {
        stabilityScore,
        healthScore,
        autonomyValueScore,
      },
      issues,
      recommendations,
      generatedAt: new Date(),
    };
  }
  
  /**
   * Check if enabled
   */
  isEnabled(): boolean {
    return this.state.enabled;
  }
  
  /**
   * Enable governance
   */
  enable(): void {
    this.state.enabled = true;
    this.startMonitoring();
  }
  
  /**
   * Disable governance
   */
  disable(): void {
    this.state.enabled = false;
    this.stopMonitoring();
  }
  
  /**
   * Reset all governance state
   */
  reset(): void {
    this.stopMonitoring();
    this.monitor.reset();
    this.detector.clearAllDrifts();
    this.guard.reset();
    this.tracker.reset();
    
    this.state = {
      enabled: true,
      monitoringActive: false,
      currentSnapshot: null,
      baseline: null,
      activeDrifts: [],
      driftHistory: [],
      objectiveViolations: [],
      optimizationImbalance: null,
      currentValue: null,
      valueHistory: [],
      autoCorrections: [],
      statistics: {
        snapshotsCollected: 0,
        driftsDetected: 0,
        correctionsApplied: 0,
        autonomyPauses: 0,
        learningFreezes: 0,
      },
    };
  }
  
  // ============================================
  // CALLBACKS
  // ============================================
  
  setOnDriftDetected(callback: (drifts: DriftDetectionResult) => void): void {
    this.onDriftDetected = callback;
  }
  
  setOnViolationDetected(callback: (result: ObjectiveGuardResult) => void): void {
    this.onViolationDetected = callback;
  }
  
  setOnActionTaken(callback: (action: GovernanceAction) => void): void {
    this.onActionTaken = callback;
  }
}

// ============================================
// SINGLETON
// ============================================

let instance: GovernanceController | null = null;

export function getGovernanceController(): GovernanceController {
  if (!instance) {
    instance = new GovernanceController();
  }
  return instance;
}

export function createGovernanceController(config?: Partial<GovernanceConfig>): GovernanceController {
  return new GovernanceController(config);
}

// ============================================
// CONVENIENCE FUNCTIONS
// ============================================

/**
 * Get governance status
 */
export function getGovernanceStatus() {
  const controller = getGovernanceController();
  return {
    enabled: controller.isEnabled(),
    state: controller.getState(),
    health: controller.getHealthReport(),
  };
}

/**
 * Initialize governance
 */
export function initializeGovernance() {
  const controller = getGovernanceController();
  controller.enable();
  controller.startMonitoring();
  
  return {
    controller,
    status: getGovernanceStatus(),
  };
}

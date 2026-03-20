/**
 * Phoenix v4 - Initiative Limiter
 * 
 * RATE LIMITING FOR AUTONOMOUS INITIATIVES
 * 
 * Critical Principle:
 *   MAX 1 autonomous goal per N executions
 *   OR
 *   MAX 1 per time period
 * 
 * Without this:
 *   Agent starts creating goals, optimizations, analyses...
 *   = cognitive explosion
 */

import type { InitiativeLimits } from './autonomy_types';
import { DEFAULT_INITIATIVE_LIMITS } from './autonomy_types';

// ============================================
// RATE CHECK RESULT
// ============================================

export interface RateCheckResult {
  allowed: boolean;
  reason: string;
  
  // Details
  executionsSinceLast: number;
  executionsRequired: number;
  timeSinceLastMs: number;
  timeRequiredMs: number;
  
  // Quotas
  hourly: {
    used: number;
    limit: number;
  };
  daily: {
    used: number;
    limit: number;
  };
  weekly: {
    used: number;
    limit: number;
  };
  
  // Wait time if blocked
  waitTimeMs?: number;
  waitExecutions?: number;
}

// ============================================
// INITIATIVE LIMITER
// ============================================

export class InitiativeLimiter {
  private limits: InitiativeLimits;
  
  // Execution tracking
  private totalExecutions: number = 0;
  private executionsAtLastInitiative: number = 0;
  
  // Time tracking
  private lastInitiativeTime: Date | null = null;
  
  // Quota tracking
  private hourlyCount: number = 0;
  private dailyCount: number = 0;
  private weeklyCount: number = 0;
  
  // Period starts
  private hourStart: Date;
  private dayStart: Date;
  private weekStart: Date;
  
  // Burst tracking
  private burstCount: number = 0;
  private burstWindowStart: Date | null = null;
  
  constructor(limits?: Partial<InitiativeLimits>) {
    this.limits = { ...DEFAULT_INITIATIVE_LIMITS, ...limits };
    
    const now = new Date();
    this.hourStart = now;
    this.dayStart = now;
    this.weekStart = now;
  }
  
  // ============================================
  // MAIN API
  // ============================================
  
  /**
   * Check if initiative is allowed
   */
  canInitiate(): RateCheckResult {
    this.checkPeriodResets();
    
    let allowed = true;
    const reasons: string[] = [];
    
    // Check execution-based limit
    const executionsSince = this.totalExecutions - this.executionsAtLastInitiative;
    const executionCheck = executionsSince >= this.limits.minExecutionsBetweenInitiatives;
    if (!executionCheck) {
      allowed = false;
      reasons.push(`Need ${this.limits.minExecutionsBetweenInitiatives - executionsSince} more executions`);
    }
    
    // Check time-based limit
    const timeSinceMs = this.lastInitiativeTime
      ? Date.now() - this.lastInitiativeTime.getTime()
      : Infinity;
    const timeCheck = timeSinceMs >= this.limits.minTimeBetweenInitiatives;
    if (!timeCheck) {
      allowed = false;
      const waitMs = this.limits.minTimeBetweenInitiatives - timeSinceMs;
      reasons.push(`Wait ${Math.ceil(waitMs / 60000)} more minutes`);
    }
    
    // Check hourly quota
    if (this.hourlyCount >= this.limits.hourlyQuota) {
      allowed = false;
      reasons.push(`Hourly quota reached (${this.hourlyCount}/${this.limits.hourlyQuota})`);
    }
    
    // Check daily quota
    if (this.dailyCount >= this.limits.dailyQuota) {
      allowed = false;
      reasons.push(`Daily quota reached (${this.dailyCount}/${this.limits.dailyQuota})`);
    }
    
    // Check weekly quota
    if (this.weeklyCount >= this.limits.weeklyQuota) {
      allowed = false;
      reasons.push(`Weekly quota reached (${this.weeklyCount}/${this.limits.weeklyQuota})`);
    }
    
    // Check burst protection
    if (this.burstCount >= this.limits.maxBurstSize) {
      const burstTimeSince = this.burstWindowStart
        ? Date.now() - this.burstWindowStart.getTime()
        : Infinity;
      if (burstTimeSince < this.limits.burstCooldown) {
        allowed = false;
        reasons.push('Burst protection active');
      } else {
        // Reset burst
        this.burstCount = 0;
        this.burstWindowStart = null;
      }
    }
    
    // Calculate wait times
    let waitTimeMs: number | undefined;
    let waitExecutions: number | undefined;
    
    if (!timeCheck) {
      waitTimeMs = this.limits.minTimeBetweenInitiatives - timeSinceMs;
    }
    if (!executionCheck) {
      waitExecutions = this.limits.minExecutionsBetweenInitiatives - executionsSince;
    }
    
    return {
      allowed,
      reason: allowed ? 'All rate limits passed' : reasons.join('; '),
      executionsSinceLast: executionsSince,
      executionsRequired: this.limits.minExecutionsBetweenInitiatives,
      timeSinceLastMs: timeSinceMs === Infinity ? -1 : timeSinceMs,
      timeRequiredMs: this.limits.minTimeBetweenInitiatives,
      hourly: { used: this.hourlyCount, limit: this.limits.hourlyQuota },
      daily: { used: this.dailyCount, limit: this.limits.dailyQuota },
      weekly: { used: this.weeklyCount, limit: this.limits.weeklyQuota },
      waitTimeMs,
      waitExecutions,
    };
  }
  
  /**
   * Record an execution
   */
  recordExecution(): void {
    this.totalExecutions++;
  }
  
  /**
   * Record an initiative taken
   */
  recordInitiative(): void {
    const now = new Date();
    
    // Update execution tracking
    this.executionsAtLastInitiative = this.totalExecutions;
    
    // Update time tracking
    this.lastInitiativeTime = now;
    
    // Update quotas
    this.hourlyCount++;
    this.dailyCount++;
    this.weeklyCount++;
    
    // Update burst tracking
    if (this.burstWindowStart === null) {
      this.burstWindowStart = now;
    }
    this.burstCount++;
  }
  
  // ============================================
  // QUOTA MANAGEMENT
  // ============================================
  
  /**
   * Get remaining quotas
   */
  getRemainingQuotas(): {
    hourly: number;
    daily: number;
    weekly: number;
  } {
    return {
      hourly: Math.max(0, this.limits.hourlyQuota - this.hourlyCount),
      daily: Math.max(0, this.limits.dailyQuota - this.dailyCount),
      weekly: Math.max(0, this.limits.weeklyQuota - this.weeklyCount),
    };
  }
  
  /**
   * Reset hourly quota
   */
  resetHourly(): void {
    this.hourlyCount = 0;
    this.hourStart = new Date();
  }
  
  /**
   * Reset daily quota
   */
  resetDaily(): void {
    this.dailyCount = 0;
    this.hourlyCount = 0;
    this.dayStart = new Date();
    this.hourStart = new Date();
  }
  
  /**
   * Reset weekly quota
   */
  resetWeekly(): void {
    this.weeklyCount = 0;
    this.dailyCount = 0;
    this.hourlyCount = 0;
    this.weekStart = new Date();
    this.dayStart = new Date();
    this.hourStart = new Date();
  }
  
  // ============================================
  // LIMITS MANAGEMENT
  // ============================================
  
  /**
   * Update limits
   */
  updateLimits(updates: Partial<InitiativeLimits>): void {
    this.limits = { ...this.limits, ...updates };
  }
  
  /**
   * Get current limits
   */
  getLimits(): InitiativeLimits {
    return { ...this.limits };
  }
  
  // ============================================
  // STATISTICS
  // ============================================
  
  getStatistics(): {
    totalExecutions: number;
    totalInitiatives: number;
    initiativesPerExecution: number;
    lastInitiativeAgo: string;
    quotasUsed: {
      hourly: number;
      daily: number;
      weekly: number;
    };
    status: 'healthy' | 'limited' | 'exhausted';
  } {
    const totalInitiatives = this.dailyCount; // Simplified
    
    const lastAgo = this.lastInitiativeTime
      ? this.formatTimeAgo(Date.now() - this.lastInitiativeTime.getTime())
      : 'never';
    
    const quotasRemaining = this.getRemainingQuotas();
    
    let status: 'healthy' | 'limited' | 'exhausted';
    if (quotasRemaining.daily === 0) {
      status = 'exhausted';
    } else if (quotasRemaining.hourly === 0 || quotasRemaining.daily <= 2) {
      status = 'limited';
    } else {
      status = 'healthy';
    }
    
    return {
      totalExecutions: this.totalExecutions,
      totalInitiatives,
      initiativesPerExecution: this.totalExecutions > 0 
        ? totalInitiatives / this.totalExecutions 
        : 0,
      lastInitiativeAgo: lastAgo,
      quotasUsed: {
        hourly: this.hourlyCount,
        daily: this.dailyCount,
        weekly: this.weeklyCount,
      },
      status,
    };
  }
  
  // ============================================
  // RESET
  // ============================================
  
  /**
   * Reset all counters
   */
  reset(): void {
    this.totalExecutions = 0;
    this.executionsAtLastInitiative = 0;
    this.lastInitiativeTime = null;
    this.hourlyCount = 0;
    this.dailyCount = 0;
    this.weeklyCount = 0;
    this.burstCount = 0;
    this.burstWindowStart = null;
    
    const now = new Date();
    this.hourStart = now;
    this.dayStart = now;
    this.weekStart = now;
  }
  
  // ============================================
  // PRIVATE HELPERS
  // ============================================
  
  private checkPeriodResets(): void {
    const now = new Date();
    
    // Check hour reset
    const hourMs = 60 * 60 * 1000;
    if (now.getTime() - this.hourStart.getTime() >= hourMs) {
      this.resetHourly();
    }
    
    // Check day reset
    const dayMs = 24 * 60 * 60 * 1000;
    if (now.getTime() - this.dayStart.getTime() >= dayMs) {
      this.resetDaily();
    }
    
    // Check week reset
    const weekMs = 7 * 24 * 60 * 60 * 1000;
    if (now.getTime() - this.weekStart.getTime() >= weekMs) {
      this.resetWeekly();
    }
  }
  
  private formatTimeAgo(ms: number): string {
    const minutes = Math.floor(ms / 60000);
    const hours = Math.floor(ms / 3600000);
    
    if (hours > 0) return `${hours}h ago`;
    if (minutes > 0) return `${minutes}m ago`;
    return 'just now';
  }
}

// ============================================
// SINGLETON
// ============================================

let instance: InitiativeLimiter | null = null;

export function getInitiativeLimiter(): InitiativeLimiter {
  if (!instance) {
    instance = new InitiativeLimiter();
  }
  return instance;
}

export function createInitiativeLimiter(limits?: Partial<InitiativeLimits>): InitiativeLimiter {
  return new InitiativeLimiter(limits);
}

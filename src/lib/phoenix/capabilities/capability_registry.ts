/**
 * Phoenix v4 - Phase 12: Capability Registry
 * 
 * THE CENTRAL REGISTRY for all capabilities
 * 
 * Key Principle:
 *   "Register once, discover many times.
 *    The registry is the single source of truth for capability availability."
 * 
 * Features:
 *   - Capability registration/unregistration
 *   - Discovery by domain, keywords, state
 *   - Health monitoring
 *   - Event emission
 */

import type {
  PhoenixCapability,
  CapabilityId,
  CapabilityDomain,
  CapabilityState,
  CapabilityStatus,
  CapabilityRegistrationOptions,
  CapabilityRegistrationResult,
  CapabilitySelectionCriteria,
  CapabilitySelectionResult,
  CapabilityHealthReport,
  CapabilityEvent,
  CapabilityEventType,
  CapabilityEventHandler,
  DOMAIN_DISPLAY_NAMES,
} from './capability_types';

import { formatCapabilityId, DEFAULT_CAPABILITY_CONFIG, DOMAIN_DISPLAY_NAMES as DOMAIN_NAMES } from './capability_types';

// ============================================
// REGISTRY STATE
// ============================================

interface RegistryState {
  /** All registered capabilities */
  capabilities: Map<string, PhoenixCapability>;
  /** Capability states */
  states: Map<string, CapabilityState>;
  /** Capability options */
  options: Map<string, CapabilityRegistrationOptions>;
  /** Event handlers */
  eventHandlers: Map<CapabilityEventType, Set<CapabilityEventHandler>>;
  /** Domain index */
  domainIndex: Map<CapabilityDomain, Set<string>>;
  /** Keyword index */
  keywordIndex: Map<string, Set<string>>;
  /** Statistics */
  stats: {
    totalRegistered: number;
    totalUnregistered: number;
    totalExecutions: number;
    totalErrors: number;
  };
}

// ============================================
// CAPABILITY REGISTRY CLASS
// ============================================

/**
 * The Capability Registry
 * 
 * Single source of truth for all capability management
 */
export class CapabilityRegistry {
  private state: RegistryState = {
    capabilities: new Map(),
    states: new Map(),
    options: new Map(),
    eventHandlers: new Map(),
    domainIndex: new Map(),
    keywordIndex: new Map(),
    stats: {
      totalRegistered: 0,
      totalUnregistered: 0,
      totalExecutions: 0,
      totalErrors: 0,
    },
  };

  private static instance: CapabilityRegistry | null = null;

  private constructor() {}

  /**
   * Get singleton instance
   */
  static getInstance(): CapabilityRegistry {
    if (!CapabilityRegistry.instance) {
      CapabilityRegistry.instance = new CapabilityRegistry();
    }
    return CapabilityRegistry.instance;
  }

  // ============================================
  // REGISTRATION
  // ============================================

  /**
   * Register a capability
   */
  register(
    capability: PhoenixCapability,
    options: CapabilityRegistrationOptions = {}
  ): CapabilityRegistrationResult {
    const id = formatCapabilityId(capability.id);
    const warnings: string[] = [];
    const missingRequirements: string[] = [];

    // Check if already registered
    if (this.state.capabilities.has(id)) {
      return {
        success: false,
        id,
        warnings: ['Capability already registered. Unregister first.'],
        missingRequirements: [],
        error: 'ALREADY_REGISTERED',
      };
    }

    // Check requirements
    const reqCheck = capability.checkRequirementsSatisfied();
    if (!reqCheck.satisfied) {
      missingRequirements.push(...reqCheck.missing);
      warnings.push(...reqCheck.warnings);
      
      // Still register but mark with warnings
      if (missingRequirements.length > 0) {
        warnings.push(
          `Missing requirements: ${missingRequirements.join(', ')}. ` +
          `Capability may not function correctly.`
        );
      }
    }

    // Register the capability
    this.state.capabilities.set(id, capability);
    
    // Set initial state
    const initialState: CapabilityState = options.enabled === false ? 'disabled' : 'loaded';
    this.state.states.set(id, initialState);
    
    // Store options
    this.state.options.set(id, {
      enabled: options.enabled ?? true,
      priority: options.priority ?? 50,
      tags: options.tags ?? [],
      config: options.config,
    });

    // Update indexes
    this.addToDomainIndex(capability.domain, id);
    this.addToKeywordIndex(capability.metadata.keywords, id);

    // Update stats
    this.state.stats.totalRegistered++;

    // Emit event
    this.emit({
      type: 'registered',
      capabilityId: id,
      timestamp: new Date(),
      data: { domain: capability.domain },
    });

    return {
      success: true,
      id,
      warnings,
      missingRequirements,
    };
  }

  /**
   * Unregister a capability
   */
  async unregister(capabilityId: string): Promise<CapabilityRegistrationResult> {
    const capability = this.state.capabilities.get(capabilityId);
    
    if (!capability) {
      return {
        success: false,
        id: capabilityId,
        warnings: [],
        missingRequirements: [],
        error: 'NOT_FOUND',
      };
    }

    // Call unload if defined
    if (capability.onUnload) {
      try {
        await capability.onUnload();
      } catch (error) {
        // Log but continue
        console.error(`Error during unload of ${capabilityId}:`, error);
      }
    }

    // Remove from all indexes
    this.state.capabilities.delete(capabilityId);
    this.state.states.delete(capabilityId);
    this.state.options.delete(capabilityId);
    this.removeFromDomainIndex(capability.domain, capabilityId);
    this.removeFromKeywordIndex(capability.metadata.keywords, capabilityId);

    // Update stats
    this.state.stats.totalUnregistered++;

    // Emit event
    this.emit({
      type: 'unregistered',
      capabilityId,
      timestamp: new Date(),
    });

    return {
      success: true,
      id: capabilityId,
      warnings: [],
      missingRequirements: [],
    };
  }

  // ============================================
  // DISCOVERY
  // ============================================

  /**
   * Get a capability by ID
   */
  get(capabilityId: string): PhoenixCapability | undefined {
    return this.state.capabilities.get(capabilityId);
  }

  /**
   * Check if a capability exists
   */
  has(capabilityId: string): boolean {
    return this.state.capabilities.has(capabilityId);
  }

  /**
   * Get all registered capabilities
   */
  getAll(): PhoenixCapability[] {
    return Array.from(this.state.capabilities.values());
  }

  /**
   * Get capability IDs
   */
  getIds(): string[] {
    return Array.from(this.state.capabilities.keys());
  }

  /**
   * Find capabilities by criteria
   */
  find(criteria: CapabilitySelectionCriteria): PhoenixCapability[] {
    let candidates = this.getAll();

    // Filter by domain
    if (criteria.domain) {
      candidates = candidates.filter(c => c.domain === criteria.domain);
    }

    // Filter by state
    if (criteria.state) {
      candidates = candidates.filter(c => {
        const id = formatCapabilityId(c.id);
        return this.state.states.get(id) === criteria.state;
      });
    }

    // Filter by enabled
    if (criteria.enabledOnly) {
      candidates = candidates.filter(c => {
        const id = formatCapabilityId(c.id);
        const opts = this.state.options.get(id);
        return opts?.enabled !== false;
      });
    }

    // Filter by healthy
    if (criteria.healthyOnly) {
      candidates = candidates.filter(c => {
        const health = c.healthCheck();
        return health.healthy;
      });
    }

    // Filter by keywords
    if (criteria.keywords && criteria.keywords.length > 0) {
      candidates = candidates.filter(c => {
        const capabilityKeywords = c.metadata.keywords.map(k => k.toLowerCase());
        return criteria.keywords!.some(k => 
          capabilityKeywords.includes(k.toLowerCase())
        );
      });
    }

    // Apply custom filter
    if (criteria.filter) {
      candidates = candidates.filter(criteria.filter);
    }

    return candidates;
  }

  /**
   * Find capabilities by domain
   */
  findByDomain(domain: CapabilityDomain): PhoenixCapability[] {
    const ids = this.state.domainIndex.get(domain) || new Set();
    return Array.from(ids)
      .map(id => this.state.capabilities.get(id))
      .filter((c): c is PhoenixCapability => c !== undefined);
  }

  /**
   * Find capabilities by keyword
   */
  findByKeyword(keyword: string): PhoenixCapability[] {
    const ids = this.state.keywordIndex.get(keyword.toLowerCase()) || new Set();
    return Array.from(ids)
      .map(id => this.state.capabilities.get(id))
      .filter((c): c is PhoenixCapability => c !== undefined);
  }

  /**
   * Find best capability for input
   */
  async findBest(input: {
    goal: string;
    domain?: CapabilityDomain;
    keywords?: string[];
  }): Promise<CapabilitySelectionResult | null> {
    const candidates = this.find({
      domain: input.domain,
      keywords: input.keywords,
      enabledOnly: true,
      healthyOnly: true,
      state: 'loaded',
    });

    if (candidates.length === 0) {
      return null;
    }

    // Evaluate each candidate
    const evaluations = await Promise.all(
      candidates.map(async (capability) => {
        const id = formatCapabilityId(capability.id);
        const opts = this.state.options.get(id);
        const priority = opts?.priority ?? 50;
        
        const eval_ = await capability.evaluate({
          goal: input.goal,
          context: {},
        });

        return {
          capability,
          id,
          score: eval_.confidence * (priority / 100),
          confidence: eval_.confidence,
          reason: eval_.canHandle ? 'Matched criteria' : eval_.rejectionReason || 'Unknown',
        };
      })
    );

    // Sort by score
    evaluations.sort((a, b) => b.score - a.score);

    const best = evaluations[0];
    if (!best || best.confidence === 0) {
      return null;
    }

    return {
      capability: best.capability,
      score: best.score,
      confidence: best.confidence,
      reason: best.reason,
      alternatives: evaluations.slice(1, 4).map(e => ({
        id: e.id,
        score: e.score,
        reason: e.reason,
      })),
    };
  }

  // ============================================
  // STATE MANAGEMENT
  // ============================================

  /**
   * Get capability state
   */
  getState(capabilityId: string): CapabilityState | undefined {
    return this.state.states.get(capabilityId);
  }

  /**
   * Set capability state
   */
  setState(capabilityId: string, state: CapabilityState): boolean {
    if (!this.state.capabilities.has(capabilityId)) {
      return false;
    }

    const oldState = this.state.states.get(capabilityId);
    this.state.states.set(capabilityId, state);

    // Emit appropriate event
    if (state === 'disabled') {
      this.emit({
        type: 'disabled',
        capabilityId,
        timestamp: new Date(),
        data: { oldState },
      });
    } else if (state === 'loaded' && oldState === 'disabled') {
      this.emit({
        type: 'enabled',
        capabilityId,
        timestamp: new Date(),
        data: { oldState },
      });
    }

    return true;
  }

  /**
   * Enable a capability
   */
  enable(capabilityId: string): boolean {
    const opts = this.state.options.get(capabilityId);
    if (!opts) return false;

    opts.enabled = true;
    return this.setState(capabilityId, 'loaded');
  }

  /**
   * Disable a capability
   */
  disable(capabilityId: string): boolean {
    const opts = this.state.options.get(capabilityId);
    if (!opts) return false;

    opts.enabled = false;
    return this.setState(capabilityId, 'disabled');
  }

  /**
   * Check if capability is enabled
   */
  isEnabled(capabilityId: string): boolean {
    const opts = this.state.options.get(capabilityId);
    return opts?.enabled !== false;
  }

  // ============================================
  // STATUS & HEALTH
  // ============================================

  /**
   * Get capability status
   */
  getStatus(capabilityId: string): CapabilityStatus | null {
    const capability = this.state.capabilities.get(capabilityId);
    if (!capability) return null;

    const state = this.state.states.get(capabilityId) || 'unloaded';
    const opts = this.state.options.get(capabilityId);
    const health = capability.healthCheck();

    return {
      id: capabilityId,
      state,
      enabled: opts?.enabled !== false,
      lastStateChange: new Date(), // Would track properly in production
      statistics: capability.getStatistics(),
      health: {
        healthy: health.healthy,
        issues: health.issues,
      },
    };
  }

  /**
   * Get all statuses
   */
  getAllStatuses(): CapabilityStatus[] {
    return this.getIds().map(id => this.getStatus(id)).filter((s): s is CapabilityStatus => s !== null);
  }

  /**
   * Get health report
   */
  getHealthReport(): CapabilityHealthReport {
    const byDomain = new Map<CapabilityDomain, {
      healthy: boolean;
      capabilities: string[];
      issues: string[];
    }>();

    const capabilities = new Map<string, {
      healthy: boolean;
      issues: string[];
      lastCheck: Date;
    }>();

    const recommendations: string[] = [];
    let overallHealthy = true;

    for (const [id, capability] of this.state.capabilities) {
      const health = capability.healthCheck();
      const opts = this.state.options.get(id);

      // Individual capability health
      capabilities.set(id, {
        healthy: health.healthy,
        issues: health.issues,
        lastCheck: health.lastCheck,
      });

      if (!health.healthy) {
        overallHealthy = false;
      }

      // Domain health
      let domainHealth = byDomain.get(capability.domain);
      if (!domainHealth) {
        domainHealth = {
          healthy: true,
          capabilities: [],
          issues: [],
        };
        byDomain.set(capability.domain, domainHealth);
      }

      domainHealth.capabilities.push(id);
      if (!health.healthy) {
        domainHealth.healthy = false;
        domainHealth.issues.push(`${id}: ${health.issues.join(', ')}`);
      }

      // Check for disabled capabilities
      if (opts?.enabled === false) {
        recommendations.push(`Capability ${id} is disabled. Consider enabling if needed.`);
      }
    }

    // Add domain-level recommendations
    for (const [domain, health] of byDomain) {
      if (!health.healthy) {
        recommendations.push(
          `Domain ${DOMAIN_NAMES[domain]} has unhealthy capabilities: ${health.capabilities.join(', ')}`
        );
      }
    }

    return {
      healthy: overallHealthy,
      byDomain,
      capabilities,
      recommendations,
      timestamp: new Date(),
    };
  }

  // ============================================
  // STATISTICS
  // ============================================

  /**
   * Get registry statistics
   */
  getStatistics() {
    const byDomain: Record<CapabilityDomain, number> = {} as Record<CapabilityDomain, number>;
    
    for (const capability of this.getAll()) {
      byDomain[capability.domain] = (byDomain[capability.domain] || 0) + 1;
    }

    return {
      ...this.state.stats,
      currentRegistered: this.state.capabilities.size,
      byDomain,
      healthyCount: this.getAll().filter(c => c.healthCheck().healthy).length,
      enabledCount: this.getAll().filter(c => {
        const id = formatCapabilityId(c.id);
        return this.isEnabled(id);
      }).length,
    };
  }

  /**
   * Reset statistics
   */
  resetStatistics(): void {
    this.state.stats = {
      totalRegistered: 0,
      totalUnregistered: 0,
      totalExecutions: 0,
      totalErrors: 0,
    };
  }

  // ============================================
  // EVENTS
  // ============================================

  /**
   * Subscribe to events
   */
  subscribe(eventType: CapabilityEventType, handler: CapabilityEventHandler): () => void {
    let handlers = this.state.eventHandlers.get(eventType);
    if (!handlers) {
      handlers = new Set();
      this.state.eventHandlers.set(eventType, handlers);
    }
    handlers.add(handler);

    // Return unsubscribe function
    return () => {
      handlers!.delete(handler);
    };
  }

  /**
   * Emit an event
   */
  private emit(event: CapabilityEvent): void {
    const handlers = this.state.eventHandlers.get(event.type);
    if (handlers) {
      for (const handler of handlers) {
        try {
          handler(event);
        } catch (error) {
          console.error(`Error in event handler for ${event.type}:`, error);
        }
      }
    }
  }

  // ============================================
  // INDEX MANAGEMENT
  // ============================================

  private addToDomainIndex(domain: CapabilityDomain, id: string): void {
    let set = this.state.domainIndex.get(domain);
    if (!set) {
      set = new Set();
      this.state.domainIndex.set(domain, set);
    }
    set.add(id);
  }

  private removeFromDomainIndex(domain: CapabilityDomain, id: string): void {
    const set = this.state.domainIndex.get(domain);
    if (set) {
      set.delete(id);
    }
  }

  private addToKeywordIndex(keywords: string[], id: string): void {
    for (const keyword of keywords) {
      const normalized = keyword.toLowerCase();
      let set = this.state.keywordIndex.get(normalized);
      if (!set) {
        set = new Set();
        this.state.keywordIndex.set(normalized, set);
      }
      set.add(id);
    }
  }

  private removeFromKeywordIndex(keywords: string[], id: string): void {
    for (const keyword of keywords) {
      const normalized = keyword.toLowerCase();
      const set = this.state.keywordIndex.get(normalized);
      if (set) {
        set.delete(id);
      }
    }
  }

  // ============================================
  // UTILITY
  // ============================================

  /**
   * Clear all capabilities
   */
  async clear(): Promise<void> {
    for (const id of this.getIds()) {
      await this.unregister(id);
    }
  }

  /**
   * Export registry state
   */
  export(): {
    capabilities: string[];
    options: Map<string, CapabilityRegistrationOptions>;
    statistics: ReturnType<CapabilityRegistry['getStatistics']>;
  } {
    return {
      capabilities: this.getIds(),
      options: new Map(this.state.options),
      statistics: this.getStatistics(),
    };
  }
}

// ============================================
// SINGLETON EXPORT
// ============================================

/**
 * Get the global capability registry
 */
export function getCapabilityRegistry(): CapabilityRegistry {
  return CapabilityRegistry.getInstance();
}

/**
 * Create a new capability registry (for testing)
 */
export function createCapabilityRegistry(): CapabilityRegistry {
  return new CapabilityRegistry();
}

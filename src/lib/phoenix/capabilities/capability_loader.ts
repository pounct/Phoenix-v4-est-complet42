/**
 * Phoenix v4 - Phase 12: Capability Loader
 * 
 * DYNAMIC CAPABILITY LOADING
 * 
 * Key Principle:
 *   "Load capabilities on demand, unload when done.
 *    Capabilities should not be loaded unless needed."
 * 
 * Features:
 *   - Lazy loading
 *   - Dependency resolution
 *   - Version management
 *   - Hot reload support
 */

import type {
  PhoenixCapability,
  CapabilityId,
  CapabilitySource,
  CapabilityLoadResult,
  CapabilityRegistrationOptions,
} from './capability_types';

import { formatCapabilityId, parseCapabilityId, DEFAULT_CAPABILITY_CONFIG } from './capability_types';
import { CapabilityRegistry, getCapabilityRegistry } from './capability_registry';

// ============================================
// LOADER STATE
// ============================================

interface LoaderState {
  /** Loaded capability cache */
  cache: Map<string, {
    capability: PhoenixCapability;
    loadedAt: Date;
    lastAccessed: Date;
    accessCount: number;
  }>;
  /** Pending loads */
  pending: Map<string, Promise<CapabilityLoadResult>>;
  /** Load statistics */
  stats: {
    totalLoads: number;
    totalUnloads: number;
    totalErrors: number;
    cacheHits: number;
    cacheMisses: number;
  };
  /** Capability sources */
  sources: Map<string, CapabilitySource>;
  /** Built-in capabilities */
  builtins: Map<string, () => PhoenixCapability>;
}

// ============================================
// CAPABILITY LOADER CLASS
// ============================================

/**
 * The Capability Loader
 * 
 * Handles dynamic loading and unloading of capabilities
 */
export class CapabilityLoader {
  private state: LoaderState = {
    cache: new Map(),
    pending: new Map(),
    stats: {
      totalLoads: 0,
      totalUnloads: 0,
      totalErrors: 0,
      cacheHits: 0,
      cacheMisses: 0,
    },
    sources: new Map(),
    builtins: new Map(),
  };

  private registry: CapabilityRegistry;
  private static instance: CapabilityLoader | null = null;

  private constructor(registry: CapabilityRegistry = getCapabilityRegistry()) {
    this.registry = registry;
  }

  /**
   * Get singleton instance
   */
  static getInstance(): CapabilityLoader {
    if (!CapabilityLoader.instance) {
      CapabilityLoader.instance = new CapabilityLoader();
    }
    return CapabilityLoader.instance;
  }

  // ============================================
  // BUILTIN REGISTRATION
  // ============================================

  /**
   * Register a built-in capability factory
   */
  registerBuiltin(
    name: string,
    factory: () => PhoenixCapability
  ): void {
    this.state.builtins.set(name, factory);
  }

  /**
   * Register multiple built-in capabilities
   */
  registerBuiltins(builtins: Record<string, () => PhoenixCapability>): void {
    for (const [name, factory] of Object.entries(builtins)) {
      this.registerBuiltin(name, factory);
    }
  }

  // ============================================
  // LOADING
  // ============================================

  /**
   * Load a capability by ID
   */
  async load(
    capabilityId: string,
    options: CapabilityRegistrationOptions = {}
  ): Promise<CapabilityLoadResult> {
    const startTime = Date.now();

    // Check if already loaded
    const cached = this.state.cache.get(capabilityId);
    if (cached) {
      cached.lastAccessed = new Date();
      cached.accessCount++;
      this.state.stats.cacheHits++;

      return {
        success: true,
        capability: cached.capability,
        warnings: [],
        loadTimeMs: 0,
      };
    }

    // Check if load is pending
    const pending = this.state.pending.get(capabilityId);
    if (pending) {
      return pending;
    }

    // Start loading
    this.state.stats.cacheMisses++;
    const loadPromise = this.doLoad(capabilityId, options, startTime);
    this.state.pending.set(capabilityId, loadPromise);

    try {
      const result = await loadPromise;
      return result;
    } finally {
      this.state.pending.delete(capabilityId);
    }
  }

  /**
   * Internal load implementation
   */
  private async doLoad(
    capabilityId: string,
    options: CapabilityRegistrationOptions,
    startTime: number
  ): Promise<CapabilityLoadResult> {
    const warnings: string[] = [];

    // Parse the ID
    const parsed = parseCapabilityId(capabilityId);

    // Try to get from builtins first
    let capability: PhoenixCapability | null = null;

    const factory = this.state.builtins.get(parsed.name);
    if (factory) {
      try {
        capability = factory();
      } catch (error) {
        this.state.stats.totalErrors++;
        return {
          success: false,
          warnings,
          error: `Failed to create builtin capability: ${error}`,
          loadTimeMs: Date.now() - startTime,
        };
      }
    }

    // Try to load from source
    if (!capability) {
      const source = this.state.sources.get(capabilityId);
      if (source) {
        capability = await this.loadFromSource(source);
      }
    }

    // Not found
    if (!capability) {
      this.state.stats.totalErrors++;
      return {
        success: false,
        warnings,
        error: `Capability not found: ${capabilityId}`,
        loadTimeMs: Date.now() - startTime,
      };
    }

    // Call onLoad lifecycle hook
    if (capability.onLoad) {
      try {
        await capability.onLoad();
      } catch (error) {
        warnings.push(`onLoad hook failed: ${error}`);
      }
    }

    // Register with registry
    const regResult = this.registry.register(capability, options);
    if (!regResult.success) {
      this.state.stats.totalErrors++;
      return {
        success: false,
        warnings: [...warnings, ...regResult.warnings],
        error: regResult.error,
        loadTimeMs: Date.now() - startTime,
      };
    }

    // Add to cache
    this.state.cache.set(capabilityId, {
      capability,
      loadedAt: new Date(),
      lastAccessed: new Date(),
      accessCount: 1,
    });

    this.state.stats.totalLoads++;

    return {
      success: true,
      capability,
      warnings: [...warnings, ...regResult.warnings],
      loadTimeMs: Date.now() - startTime,
    };
  }

  /**
   * Load from external source (stub for future implementation)
   */
  private async loadFromSource(source: CapabilitySource): Promise<PhoenixCapability | null> {
    // This would be implemented for module/url loading
    // For now, return null
    console.warn(`External capability loading not implemented for: ${source.location}`);
    return null;
  }

  /**
   * Load multiple capabilities
   */
  async loadMultiple(
    capabilityIds: string[],
    options: CapabilityRegistrationOptions = {}
  ): Promise<Map<string, CapabilityLoadResult>> {
    const results = new Map<string, CapabilityLoadResult>();

    // Load in parallel
    const promises = capabilityIds.map(async (id) => {
      const result = await this.load(id, options);
      results.set(id, result);
      return { id, result };
    });

    await Promise.all(promises);
    return results;
  }

  /**
   * Load all built-in capabilities
   */
  async loadAllBuiltins(
    options: CapabilityRegistrationOptions = {}
  ): Promise<Map<string, CapabilityLoadResult>> {
    const ids = Array.from(this.state.builtins.keys()).map(
      name => `phoenix.builtin:${name}:1.0.0`
    );
    return this.loadMultiple(ids, options);
  }

  // ============================================
  // UNLOADING
  // ============================================

  /**
   * Unload a capability
   */
  async unload(capabilityId: string): Promise<boolean> {
    const cached = this.state.cache.get(capabilityId);
    if (!cached) {
      return false;
    }

    // Unregister from registry
    await this.registry.unregister(capabilityId);

    // Remove from cache
    this.state.cache.delete(capabilityId);

    this.state.stats.totalUnloads++;

    return true;
  }

  /**
   * Unload all capabilities
   */
  async unloadAll(): Promise<void> {
    const ids = Array.from(this.state.cache.keys());
    await Promise.all(ids.map(id => this.unload(id)));
  }

  /**
   * Unload unused capabilities (not accessed recently)
   */
  async unloadUnused(maxAgeMs: number = 3600000): Promise<string[]> {
    const now = Date.now();
    const toUnload: string[] = [];

    for (const [id, cached] of this.state.cache) {
      const age = now - cached.lastAccessed.getTime();
      if (age > maxAgeMs) {
        toUnload.push(id);
      }
    }

    await Promise.all(toUnload.map(id => this.unload(id)));
    return toUnload;
  }

  // ============================================
  // SOURCE MANAGEMENT
  // ============================================

  /**
   * Register a capability source
   */
  registerSource(capabilityId: string, source: CapabilitySource): void {
    this.state.sources.set(capabilityId, source);
  }

  /**
   * Get registered sources
   */
  getSources(): Map<string, CapabilitySource> {
    return new Map(this.state.sources);
  }

  // ============================================
  // CACHE MANAGEMENT
  // ============================================

  /**
   * Get cache size
   */
  getCacheSize(): number {
    return this.state.cache.size;
  }

  /**
   * Check if capability is cached
   */
  isCached(capabilityId: string): boolean {
    return this.state.cache.has(capabilityId);
  }

  /**
   * Get cached capability
   */
  getCached(capabilityId: string): PhoenixCapability | undefined {
    const cached = this.state.cache.get(capabilityId);
    return cached?.capability;
  }

  /**
   * Get cache info
   */
  getCacheInfo(): Array<{
    id: string;
    loadedAt: Date;
    lastAccessed: Date;
    accessCount: number;
  }> {
    return Array.from(this.state.cache.entries()).map(([id, cached]) => ({
      id,
      loadedAt: cached.loadedAt,
      lastAccessed: cached.lastAccessed,
      accessCount: cached.accessCount,
    }));
  }

  /**
   * Clear cache (unload all)
   */
  async clearCache(): Promise<void> {
    await this.unloadAll();
  }

  // ============================================
  // STATISTICS
  // ============================================

  /**
   * Get loader statistics
   */
  getStatistics() {
    return {
      ...this.state.stats,
      cacheSize: this.state.cache.size,
      pendingLoads: this.state.pending.size,
      builtinCount: this.state.builtins.size,
      sourceCount: this.state.sources.size,
      hitRate: this.state.stats.cacheHits + this.state.stats.cacheMisses > 0
        ? this.state.stats.cacheHits / (this.state.stats.cacheHits + this.state.stats.cacheMisses)
        : 0,
    };
  }

  /**
   * Reset statistics
   */
  resetStatistics(): void {
    this.state.stats = {
      totalLoads: 0,
      totalUnloads: 0,
      totalErrors: 0,
      cacheHits: 0,
      cacheMisses: 0,
    };
  }

  // ============================================
  // HOT RELOAD (for development)
  // ============================================

  /**
   * Reload a capability
   */
  async reload(capabilityId: string): Promise<CapabilityLoadResult> {
    await this.unload(capabilityId);
    return this.load(capabilityId);
  }

  /**
   * Reload all capabilities
   */
  async reloadAll(): Promise<Map<string, CapabilityLoadResult>> {
    const ids = Array.from(this.state.cache.keys());
    await this.unloadAll();
    return this.loadMultiple(ids);
  }
}

// ============================================
// SINGLETON EXPORT
// ============================================

/**
 * Get the global capability loader
 */
export function getCapabilityLoader(): CapabilityLoader {
  return CapabilityLoader.getInstance();
}

/**
 * Create a new capability loader (for testing)
 */
export function createCapabilityLoader(registry?: CapabilityRegistry): CapabilityLoader {
  return new CapabilityLoader(registry);
}

// ============================================
// CONVENIENCE FUNCTIONS
// ============================================

/**
 * Load a capability quickly
 */
export async function loadCapability(
  capabilityId: string,
  options?: CapabilityRegistrationOptions
): Promise<PhoenixCapability | null> {
  const loader = getCapabilityLoader();
  const result = await loader.load(capabilityId, options);
  return result.capability || null;
}

/**
 * Get or load a capability
 */
export async function getOrLoadCapability(capabilityId: string): Promise<PhoenixCapability | null> {
  const loader = getCapabilityLoader();
  const registry = getCapabilityRegistry();

  // Check registry first
  const existing = registry.get(capabilityId);
  if (existing) {
    return existing;
  }

  // Try to load
  return loadCapability(capabilityId);
}

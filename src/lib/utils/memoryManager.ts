export class MemoryManager {
  private static instance: MemoryManager;
  private memoryUsage: Map<string, number> = new Map();
  private readonly MAX_MEMORY_MB = 256; // 256MB limit for processing
  private readonly CLEANUP_THRESHOLD = 0.8; // Cleanup at 80% memory usage

  private constructor() {}

  static getInstance(): MemoryManager {
    if (!this.instance) {
      this.instance = new MemoryManager();
    }
    return this.instance;
  }

  /**
   * Allocate memory for a processing operation
   */
  allocate(operationId: string, sizeInMB: number): boolean {
    const currentUsage = this.getTotalUsage();
    const newUsage = currentUsage + sizeInMB;

    if (newUsage > this.MAX_MEMORY_MB) {
      console.warn(`Memory allocation failed. Current: ${currentUsage}MB, Requested: ${sizeInMB}MB, Limit: ${this.MAX_MEMORY_MB}MB`);
      return false;
    }

    this.memoryUsage.set(operationId, sizeInMB);
    console.log(`Memory allocated: ${sizeInMB}MB for ${operationId}. Total usage: ${newUsage}MB`);

    // Trigger cleanup if approaching limit
    if (newUsage > this.MAX_MEMORY_MB * this.CLEANUP_THRESHOLD) {
      this.requestCleanup();
    }

    return true;
  }

  /**
   * Deallocate memory for a completed operation
   */
  deallocate(operationId: string): void {
    const allocated = this.memoryUsage.get(operationId);
    if (allocated) {
      this.memoryUsage.delete(operationId);
      console.log(`Memory deallocated: ${allocated}MB for ${operationId}. Total usage: ${this.getTotalUsage()}MB`);
    }
  }

  /**
   * Get current total memory usage in MB
   */
  getTotalUsage(): number {
    return Array.from(this.memoryUsage.values()).reduce((sum, usage) => sum + usage, 0);
  }

  /**
   * Check if there's enough memory available for an operation
   */
  canAllocate(sizeInMB: number): boolean {
    return this.getTotalUsage() + sizeInMB <= this.MAX_MEMORY_MB;
  }

  /**
   * Get memory usage statistics
   */
  getStats(): { usage: number; limit: number; available: number; operations: number } {
    const usage = this.getTotalUsage();
    return {
      usage,
      limit: this.MAX_MEMORY_MB,
      available: this.MAX_MEMORY_MB - usage,
      operations: this.memoryUsage.size,
    };
  }

  /**
   * Force cleanup of all allocated memory
   */
  forceCleanup(): void {
    console.log(`Force cleanup: deallocating ${this.memoryUsage.size} operations`);
    this.memoryUsage.clear();
    
    // Suggest garbage collection if available
    if (typeof window !== 'undefined' && 'gc' in window) {
      (window as any).gc();
    }
  }

  /**
   * Request cleanup (trigger garbage collection, clear caches)
   */
  private requestCleanup(): void {
    console.log('Memory usage approaching limit, requesting cleanup');
    
    // Trigger garbage collection if available (mainly for development)
    if (typeof window !== 'undefined' && 'gc' in window) {
      (window as any).gc();
    }

    // Clear any cached data that might be holding memory
    this.clearCaches();
  }

  /**
   * Clear various browser caches to free up memory
   */
  private clearCaches(): void {
    try {
      // Clear image object URLs if any exist
      if (typeof URL !== 'undefined') {
        // This would typically be called with specific URLs
        console.log('Cache cleanup requested');
      }

      // Additional cache clearing can be implemented here
    } catch (error) {
      console.warn('Cache cleanup failed:', error);
    }
  }

  /**
   * Estimate memory usage for different file operations
   */
  static estimateMemoryUsage(fileSize: number, operation: 'word' | 'image' | 'pdf' | 'powerpoint' | 'video'): number {
    const fileSizeMB = fileSize / (1024 * 1024);
    
    switch (operation) {
      case 'word':
        // Word documents: file + HTML conversion + PDF generation
        return fileSizeMB * 3;
      
      case 'image':
        // Images: file + OCR processing + PDF generation
        return fileSizeMB * 4;
      
      case 'pdf':
        // PDF generation: output size estimate
        return fileSizeMB * 1.5;
      
      case 'powerpoint':
        // PowerPoint: file + ZIP parsing + PDF generation
        return fileSizeMB * 3.5;
      
      case 'video':
        // Video processing: file + FFmpeg processing + audio extraction
        return fileSizeMB * 2.5;
      
      default:
        return fileSizeMB * 2;
    }
  }

  /**
   * Check if a file can be processed given its estimated memory requirements
   */
  canProcessFile(fileSize: number, operation: 'word' | 'image' | 'pdf' | 'powerpoint' | 'video'): { canProcess: boolean; reason?: string } {
    const estimatedUsage = MemoryManager.estimateMemoryUsage(fileSize, operation);
    const currentUsage = this.getTotalUsage();
    const totalRequired = currentUsage + estimatedUsage;

    if (totalRequired > this.MAX_MEMORY_MB) {
      return {
        canProcess: false,
        reason: `Operation requires ${estimatedUsage.toFixed(1)}MB, but only ${(this.MAX_MEMORY_MB - currentUsage).toFixed(1)}MB available`,
      };
    }

    return { canProcess: true };
  }
}
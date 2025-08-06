import { describe, it, expect, beforeEach, vi } from 'vitest';
import { MemoryManager } from '@/lib/utils/memoryManager';

describe('MemoryManager', () => {
  let memoryManager: MemoryManager;

  beforeEach(() => {
    // Get a fresh instance for each test
    memoryManager = MemoryManager.getInstance();
    // Force cleanup to start with clean state
    memoryManager.forceCleanup();
  });

  describe('singleton pattern', () => {
    it('should return the same instance', () => {
      const instance1 = MemoryManager.getInstance();
      const instance2 = MemoryManager.getInstance();

      expect(instance1).toBe(instance2);
    });
  });

  describe('memory allocation', () => {
    it('should allocate memory successfully within limits', () => {
      const result = memoryManager.allocate('test-operation', 50);

      expect(result).toBe(true);
      expect(memoryManager.getTotalUsage()).toBe(50);
    });

    it('should reject allocation when exceeding limits', () => {
      const result = memoryManager.allocate('large-operation', 300);

      expect(result).toBe(false);
      expect(memoryManager.getTotalUsage()).toBe(0);
    });

    it('should handle multiple allocations', () => {
      memoryManager.allocate('operation1', 50);
      memoryManager.allocate('operation2', 30);

      expect(memoryManager.getTotalUsage()).toBe(80);
    });

    it('should reject allocation when combined usage exceeds limit', () => {
      memoryManager.allocate('operation1', 200);
      const result = memoryManager.allocate('operation2', 100);

      expect(result).toBe(false);
      expect(memoryManager.getTotalUsage()).toBe(200);
    });
  });

  describe('memory deallocation', () => {
    beforeEach(() => {
      memoryManager.allocate('test-operation', 50);
    });

    it('should deallocate memory correctly', () => {
      memoryManager.deallocate('test-operation');

      expect(memoryManager.getTotalUsage()).toBe(0);
    });

    it('should handle deallocation of non-existent operation', () => {
      memoryManager.deallocate('non-existent');

      expect(memoryManager.getTotalUsage()).toBe(50); // Should remain unchanged
    });
  });

  describe('memory usage tracking', () => {
    it('should track total memory usage correctly', () => {
      expect(memoryManager.getTotalUsage()).toBe(0);

      memoryManager.allocate('op1', 30);
      expect(memoryManager.getTotalUsage()).toBe(30);

      memoryManager.allocate('op2', 20);
      expect(memoryManager.getTotalUsage()).toBe(50);

      memoryManager.deallocate('op1');
      expect(memoryManager.getTotalUsage()).toBe(20);
    });

    it('should check allocation capacity correctly', () => {
      memoryManager.allocate('existing', 200);

      expect(memoryManager.canAllocate(50)).toBe(true);
      expect(memoryManager.canAllocate(60)).toBe(false);
    });
  });

  describe('memory statistics', () => {
    beforeEach(() => {
      memoryManager.allocate('op1', 50);
      memoryManager.allocate('op2', 30);
    });

    it('should return correct memory statistics', () => {
      const stats = memoryManager.getStats();

      expect(stats.usage).toBe(80);
      expect(stats.limit).toBe(256);
      expect(stats.available).toBe(176);
      expect(stats.operations).toBe(2);
    });
  });

  describe('cleanup operations', () => {
    beforeEach(() => {
      memoryManager.allocate('op1', 50);
      memoryManager.allocate('op2', 30);
    });

    it('should force cleanup all operations', () => {
      memoryManager.forceCleanup();

      expect(memoryManager.getTotalUsage()).toBe(0);
      expect(memoryManager.getStats().operations).toBe(0);
    });
  });

  describe('file processing checks', () => {
    describe('canProcessFile', () => {
      it('should allow processing small files', () => {
        const fileSize = 10 * 1024 * 1024; // 10MB
        const result = memoryManager.canProcessFile(fileSize, 'word');

        expect(result.canProcess).toBe(true);
      });

      it('should reject processing very large files', () => {
        const fileSize = 100 * 1024 * 1024; // 100MB
        const result = memoryManager.canProcessFile(fileSize, 'word');

        expect(result.canProcess).toBe(false);
        expect(result.reason).toContain('requires');
      });

      it('should consider existing memory usage', () => {
        // Allocate some memory first
        memoryManager.allocate('existing', 200);

        const fileSize = 20 * 1024 * 1024; // 20MB
        const result = memoryManager.canProcessFile(fileSize, 'word');

        expect(result.canProcess).toBe(false);
      });
    });
  });

  describe('static memory estimation', () => {
    describe('estimateMemoryUsage', () => {
      it('should estimate Word document processing correctly', () => {
        const fileSize = 10 * 1024 * 1024; // 10MB
        const estimate = MemoryManager.estimateMemoryUsage(fileSize, 'word');

        expect(estimate).toBe(30); // 10MB * 3 = 30MB
      });

      it('should estimate image processing correctly', () => {
        const fileSize = 5 * 1024 * 1024; // 5MB
        const estimate = MemoryManager.estimateMemoryUsage(fileSize, 'image');

        expect(estimate).toBe(20); // 5MB * 4 = 20MB
      });

      it('should estimate PDF generation correctly', () => {
        const fileSize = 8 * 1024 * 1024; // 8MB
        const estimate = MemoryManager.estimateMemoryUsage(fileSize, 'pdf');

        expect(estimate).toBe(12); // 8MB * 1.5 = 12MB
      });

      it('should provide default estimate for unknown operations', () => {
        const fileSize = 10 * 1024 * 1024; // 10MB
        const estimate = MemoryManager.estimateMemoryUsage(fileSize, 'unknown' as any);

        expect(estimate).toBe(20); // 10MB * 2 = 20MB
      });
    });
  });

  describe('cleanup threshold behavior', () => {
    it('should not trigger cleanup below threshold', () => {
      const consoleSpy = vi.spyOn(console, 'log').mockImplementation(() => {});

      // Allocate 70% of limit (below 80% threshold)
      memoryManager.allocate('operation', 179); // 179MB is ~70% of 256MB

      expect(consoleSpy).not.toHaveBeenCalledWith(
        expect.stringContaining('Memory usage approaching limit')
      );

      consoleSpy.mockRestore();
    });
  });

  describe('error handling', () => {
    it('should handle memory allocation edge cases', () => {
      // Test allocation of 0 MB
      const result1 = memoryManager.allocate('zero-operation', 0);
      expect(result1).toBe(true);

      // Test exact limit allocation
      const result2 = memoryManager.allocate('exact-limit', 256);
      expect(result2).toBe(true);

      // Test over-limit by 1 MB
      memoryManager.forceCleanup();
      const result3 = memoryManager.allocate('over-limit', 257);
      expect(result3).toBe(false);
    });
  });
});
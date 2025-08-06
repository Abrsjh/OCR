import { describe, it, expect, beforeEach, vi } from 'vitest';
import { ProgressTracker } from '@/lib/utils/progressTracker';

describe('ProgressTracker', () => {
  let progressTracker: ProgressTracker;
  let mockCallback: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    progressTracker = new ProgressTracker();
    mockCallback = vi.fn();
  });

  describe('subscription management', () => {
    it('should allow subscribing to progress updates', () => {
      const unsubscribe = progressTracker.subscribe(mockCallback);

      expect(typeof unsubscribe).toBe('function');
    });

    it('should call callbacks when progress is updated', () => {
      progressTracker.subscribe(mockCallback);

      progressTracker.updateProgress('processing', 50, 'Processing file...');

      expect(mockCallback).toHaveBeenCalledWith({
        stage: 'processing',
        percentage: 50,
        message: 'Processing file...',
      });
    });

    it('should unsubscribe callbacks correctly', () => {
      const unsubscribe = progressTracker.subscribe(mockCallback);

      unsubscribe();
      progressTracker.updateProgress('processing', 50, 'Processing file...');

      expect(mockCallback).not.toHaveBeenCalled();
    });

    it('should handle multiple subscribers', () => {
      const callback1 = vi.fn();
      const callback2 = vi.fn();

      progressTracker.subscribe(callback1);
      progressTracker.subscribe(callback2);

      progressTracker.updateProgress('processing', 75, 'Almost done...');

      expect(callback1).toHaveBeenCalledWith({
        stage: 'processing',
        percentage: 75,
        message: 'Almost done...',
      });
      expect(callback2).toHaveBeenCalledWith({
        stage: 'processing',
        percentage: 75,
        message: 'Almost done...',
      });
    });
  });

  describe('progress updates', () => {
    beforeEach(() => {
      progressTracker.subscribe(mockCallback);
    });

    it('should update progress with all required fields', () => {
      progressTracker.updateProgress('validation', 25, 'Validating file...', 'Checking file signature');

      expect(mockCallback).toHaveBeenCalledWith({
        stage: 'validation',
        percentage: 25,
        message: 'Validating file...',
        details: 'Checking file signature',
      });
    });

    it('should clamp percentage to 0-100 range', () => {
      progressTracker.updateProgress('processing', -10, 'Test');
      expect(mockCallback).toHaveBeenLastCalledWith(expect.objectContaining({ percentage: 0 }));

      progressTracker.updateProgress('processing', 150, 'Test');
      expect(mockCallback).toHaveBeenLastCalledWith(expect.objectContaining({ percentage: 100 }));
    });

    it('should update progress without details', () => {
      progressTracker.updateProgress('generation', 90, 'Generating PDF...');

      expect(mockCallback).toHaveBeenCalledWith({
        stage: 'generation',
        percentage: 90,
        message: 'Generating PDF...',
      });
    });
  });

  describe('error handling', () => {
    beforeEach(() => {
      progressTracker.subscribe(mockCallback);
    });

    it('should set error state correctly', () => {
      const error = {
        code: 'CONVERSION_FAILED',
        message: 'Failed to convert file',
        details: 'Invalid file format',
        recoverable: true,
      };

      progressTracker.setError(error);

      expect(mockCallback).toHaveBeenCalledWith({
        stage: 'error',
        percentage: 0,
        message: 'Failed to convert file',
        details: 'Invalid file format',
      });
    });
  });

  describe('reset functionality', () => {
    beforeEach(() => {
      progressTracker.subscribe(mockCallback);
    });

    it('should reset to initial state', () => {
      progressTracker.updateProgress('processing', 80, 'Processing...');
      progressTracker.reset();

      expect(mockCallback).toHaveBeenLastCalledWith({
        stage: 'upload',
        percentage: 0,
        message: 'Ready to process',
      });
    });
  });

  describe('getCurrentProgress', () => {
    it('should return current progress state', () => {
      progressTracker.updateProgress('generation', 95, 'Finalizing PDF...');

      const current = progressTracker.getCurrentProgress();

      expect(current).toEqual({
        stage: 'generation',
        percentage: 95,
        message: 'Finalizing PDF...',
      });
    });

    it('should return a copy of the state', () => {
      progressTracker.updateProgress('processing', 50, 'Processing...');

      const current1 = progressTracker.getCurrentProgress();
      const current2 = progressTracker.getCurrentProgress();

      expect(current1).not.toBe(current2); // Different object references
      expect(current1).toEqual(current2); // Same content
    });
  });

  describe('callback error handling', () => {
    it('should handle callback errors gracefully', () => {
      const errorCallback = vi.fn(() => {
        throw new Error('Callback error');
      });
      const goodCallback = vi.fn();

      progressTracker.subscribe(errorCallback);
      progressTracker.subscribe(goodCallback);

      // Should not throw despite callback error
      expect(() => {
        progressTracker.updateProgress('processing', 50, 'Test');
      }).not.toThrow();

      // Good callback should still be called
      expect(goodCallback).toHaveBeenCalled();
    });
  });

  describe('static progress calculators', () => {
    describe('calculateUploadProgress', () => {
      it('should calculate upload progress correctly', () => {
        expect(ProgressTracker.calculateUploadProgress(5, 10)).toBe(5); // 50% of 10% = 5%
        expect(ProgressTracker.calculateUploadProgress(10, 10)).toBe(10); // 100% of 10% = 10%
        expect(ProgressTracker.calculateUploadProgress(0, 10)).toBe(0);
      });
    });

    describe('calculateValidationProgress', () => {
      it('should return fixed validation progress', () => {
        expect(ProgressTracker.calculateValidationProgress()).toBe(12);
      });
    });

    describe('calculateProcessingProgress', () => {
      it('should calculate processing progress correctly', () => {
        expect(ProgressTracker.calculateProcessingProgress(5, 10)).toBe(50); // 50% of 70% + 15% = 50%
        expect(ProgressTracker.calculateProcessingProgress(10, 10)).toBe(85); // 100% of 70% + 15% = 85%
        expect(ProgressTracker.calculateProcessingProgress(0, 10)).toBe(15); // 0% + 15% = 15%
      });
    });

    describe('calculateGenerationProgress', () => {
      it('should calculate generation progress correctly', () => {
        expect(ProgressTracker.calculateGenerationProgress(0.5)).toBe(90); // 50% of 10% + 85% = 90%
        expect(ProgressTracker.calculateGenerationProgress(1.0)).toBe(95); // 100% of 10% + 85% = 95%
        expect(ProgressTracker.calculateGenerationProgress(0)).toBe(85); // 0% + 85% = 85%
      });
    });

    describe('calculateDownloadProgress', () => {
      it('should return complete progress', () => {
        expect(ProgressTracker.calculateDownloadProgress()).toBe(100);
      });
    });
  });
});
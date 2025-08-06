import { ProcessingProgress, ConversionErrorData } from '../types';

export class ProgressTracker {
  private callbacks: Array<(progress: ProcessingProgress) => void> = [];
  private currentProgress: ProcessingProgress = {
    stage: 'upload',
    percentage: 0,
    message: 'Ready to process',
  };

  subscribe(callback: (progress: ProcessingProgress) => void): () => void {
    this.callbacks.push(callback);
    return () => {
      this.callbacks = this.callbacks.filter(cb => cb !== callback);
    };
  }

  updateProgress(stage: ProcessingProgress['stage'], percentage: number, message: string, details?: string): void {
    this.currentProgress = {
      stage,
      percentage: Math.min(100, Math.max(0, percentage)),
      message,
      ...(details !== undefined && { details }),
    };
    this.notifyCallbacks();
  }

  setError(error: ConversionErrorData): void {
    this.currentProgress = {
      stage: 'error',
      percentage: 0,
      message: error.message,
      ...(error.details !== undefined && { details: error.details }),
    };
    this.notifyCallbacks();
  }

  reset(): void {
    this.currentProgress = {
      stage: 'upload',
      percentage: 0,
      message: 'Ready to process',
    };
    this.notifyCallbacks();
  }

  getCurrentProgress(): ProcessingProgress {
    return { ...this.currentProgress };
  }

  private notifyCallbacks(): void {
    this.callbacks.forEach(callback => {
      try {
        callback(this.currentProgress);
      } catch (error) {
        console.error('Progress callback error:', error);
      }
    });
  }

  // Stage-specific progress calculators
  static calculateUploadProgress(loaded: number, total: number): number {
    return Math.round((loaded / total) * 10); // Upload: 0-10%
  }

  static calculateValidationProgress(): number {
    return 12; // Validation: 10-15%
  }

  static calculateProcessingProgress(processedBytes: number, totalBytes: number): number {
    const processingPercentage = (processedBytes / totalBytes) * 70; // Processing: 15-85%
    return Math.round(15 + processingPercentage);
  }

  static calculateGenerationProgress(progress: number): number {
    const generationPercentage = progress * 10; // Generation: 85-95%
    return Math.round(85 + generationPercentage);
  }

  static calculateDownloadProgress(): number {
    return 100; // Download: 95-100%
  }
}
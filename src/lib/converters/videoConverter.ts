import { VideoAudioResult, ConversionError, ConversionOptions } from '../types';
import { ProgressTracker } from '../utils/progressTracker';
import { MemoryManager } from '../utils/memoryManager';

export class VideoConverter {
  private progressTracker: ProgressTracker;
  private memoryManager: MemoryManager;
  private operationId: string;
  private worker: Worker | null = null;

  constructor(progressTracker: ProgressTracker) {
    this.progressTracker = progressTracker;
    this.memoryManager = MemoryManager.getInstance();
    this.operationId = `video-${Date.now()}`;
  }

  async convertToAudio(
    file: File,
    options: ConversionOptions = {
      preserveFormatting: true,
      ocrLanguage: 'eng',
      quality: 'high',
      maxMemoryUsage: 512,
    }
  ): Promise<VideoAudioResult> {
    const startTime = Date.now();

    try {
      // Check memory availability
      const memoryCheck = this.memoryManager.canProcessFile(file.size, 'video');
      if (!memoryCheck.canProcess) {
        throw new ConversionError({
          code: 'INSUFFICIENT_MEMORY',
          message: 'Not enough memory to process this video file',
          ...(memoryCheck.reason !== undefined && { details: memoryCheck.reason }),
          recoverable: true,
        });
      }

      // Allocate memory for operation
      const estimatedMemory = MemoryManager.estimateMemoryUsage(file.size, 'video');
      if (!this.memoryManager.allocate(this.operationId, estimatedMemory)) {
        throw new ConversionError({
          code: 'MEMORY_ALLOCATION_FAILED',
          message: 'Failed to allocate memory for video conversion',
          details: 'Try processing a smaller file or wait for other operations to complete',
          recoverable: true,
        });
      }

      this.progressTracker.updateProgress('processing', 10, 'Initializing video converter...');

      // Create and initialize worker
      const result = await this.processVideoWithWorker(file, options);

      // Clean up memory
      this.memoryManager.deallocate(this.operationId);

      const processingTime = Date.now() - startTime;
      
      if (result.success && result.audioData) {
        const returnValue: VideoAudioResult = {
          success: true,
          audioData: result.audioData,
          fileName: this.generateOutputFileName(file.name),
          processingTime,
        };
        
        // Only add duration if it exists
        if (result.duration !== undefined) {
          returnValue.duration = result.duration;
        }
        
        return returnValue;
      } else {
        return {
          success: false,
          fileName: file.name,
          processingTime,
          error: result.error || {
            code: 'VIDEO_CONVERSION_FAILED',
            message: 'Video conversion failed',
            details: 'Unknown error occurred during conversion',
            recoverable: true,
          },
        };
      }

    } catch (error) {
      // Clean up memory on error
      this.memoryManager.deallocate(this.operationId);
      this.cleanupWorker();

      if (error instanceof ConversionError) {
        return {
          success: false,
          fileName: file.name,
          processingTime: Date.now() - startTime,
          error,
        };
      }

      const conversionError = new ConversionError({
        code: 'VIDEO_CONVERSION_FAILED',
        message: 'Failed to convert video to audio',
        details: error instanceof Error ? error.message : 'Unknown error occurred',
        recoverable: true,
      });

      return {
        success: false,
        fileName: file.name,
        processingTime: Date.now() - startTime,
        error: conversionError,
      };
    }
  }

  private async processVideoWithWorker(file: File, options: ConversionOptions): Promise<{
    success: boolean;
    audioData?: Uint8Array;
    duration?: number;
    error?: ConversionError;
  }> {
    return new Promise((resolve, reject) => {
      try {
        // Create worker
        this.worker = new Worker('/workers/videoWorker.js');
        
        // Set up message handler
        this.worker.onmessage = (e) => {
          const { type, data, error } = e.data;

          switch (type) {
            case 'PROGRESS':
              if (data.progress) {
                this.progressTracker.updateProgress(
                  data.progress.stage || 'processing',
                  data.progress.percentage || 0,
                  data.progress.message || 'Processing video...'
                );
              }
              break;

            case 'SUCCESS':
              this.cleanupWorker();
              resolve({
                success: true,
                audioData: new Uint8Array(data.audioData),
                duration: data.duration,
              });
              break;

            case 'ERROR':
              this.cleanupWorker();
              resolve({
                success: false,
                error: new ConversionError({
                  code: error.code || 'VIDEO_PROCESSING_ERROR',
                  message: error.message || 'Video processing failed',
                  details: error.details || 'Unknown error in worker',
                  recoverable: error.recoverable || true,
                }),
              });
              break;

            default:
              console.warn('Unknown message type from video worker:', type);
          }
        };

        // Set up error handler
        this.worker.onerror = (error) => {
          this.cleanupWorker();
          reject(new ConversionError({
            code: 'WORKER_ERROR',
            message: 'Video worker failed',
            details: error.message || 'Worker script error',
            recoverable: false,
          }));
        };

        // Send file to worker
        this.worker.postMessage({
          type: 'CONVERT_VIDEO',
          file: file,
          options: {
            quality: options.quality,
            outputFormat: 'mp3',
          },
        });

      } catch (error) {
        this.cleanupWorker();
        reject(error);
      }
    });
  }

  private cleanupWorker() {
    if (this.worker) {
      this.worker.terminate();
      this.worker = null;
    }
  }

  private generateOutputFileName(originalName: string): string {
    const nameWithoutExt = originalName.replace(/\.(mp4|avi|mov|webm|mkv)$/i, '');
    return `${nameWithoutExt}.mp3`;
  }

  // Clean up resources when converter is destroyed
  destroy() {
    this.cleanupWorker();
    this.memoryManager.deallocate(this.operationId);
  }
}
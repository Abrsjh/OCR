import Tesseract, { Worker } from 'tesseract.js';
import { OcrResult, ConversionError, ConversionOptions } from '../types';
import { ProgressTracker } from '../utils/progressTracker';
import { MemoryManager } from '../utils/memoryManager';

export class OcrExtractor {
  private progressTracker: ProgressTracker;
  private memoryManager: MemoryManager;
  private operationId: string;
  private worker: Worker | null = null;

  constructor(progressTracker: ProgressTracker) {
    this.progressTracker = progressTracker;
    this.memoryManager = MemoryManager.getInstance();
    this.operationId = `ocr-${Date.now()}`;
  }

  async extractText(
    file: File,
    options: ConversionOptions = {
      preserveFormatting: false,
      ocrLanguage: 'eng',
      quality: 'medium',
      maxMemoryUsage: 128,
    }
  ): Promise<OcrResult> {
    const startTime = Date.now();

    try {
      // Check memory availability
      const memoryCheck = this.memoryManager.canProcessFile(file.size, 'image');
      if (!memoryCheck.canProcess) {
        throw new ConversionError({
          code: 'INSUFFICIENT_MEMORY',
          message: 'Not enough memory to process this image',
          ...(memoryCheck.reason !== undefined && { details: memoryCheck.reason }),
          recoverable: true,
        });
      }

      // Allocate memory for operation
      const estimatedMemory = MemoryManager.estimateMemoryUsage(file.size, 'image');
      if (!this.memoryManager.allocate(this.operationId, estimatedMemory)) {
        throw new ConversionError({
          code: 'MEMORY_ALLOCATION_FAILED',
          message: 'Failed to allocate memory for OCR extraction',
          details: 'Try processing a smaller image or wait for other operations to complete',
          recoverable: true,
        });
      }

      this.progressTracker.updateProgress('processing', 20, 'Preparing image for OCR...');

      // Create image element for processing
      const imageUrl = URL.createObjectURL(file);
      const image = await this.loadImage(imageUrl);

      this.progressTracker.updateProgress('processing', 30, 'Initializing OCR engine...');

      // Initialize Tesseract worker
      this.worker = await Tesseract.createWorker(options.ocrLanguage, 1, {
        logger: (m) => {
          if (m.status === 'recognizing text') {
            const progressValue = 30 + (m.progress * 60); // OCR: 30-90%
            this.progressTracker.updateProgress(
              'processing',
              progressValue,
              `Extracting text: ${Math.round(m.progress * 100)}%`,
              `Analyzing image content...`
            );
          }
        },
      });

      this.progressTracker.updateProgress('processing', 35, 'Performing OCR analysis...');

      // Perform OCR
      const ocrResult = await this.worker.recognize(image);
      const extractedText = ocrResult.data.text;
      const confidence = ocrResult.data.confidence;

      this.progressTracker.updateProgress('generation', 95, 'Text extraction completed!');

      // Clean up resources
      await this.cleanup(imageUrl);

      const processingTime = Date.now() - startTime;

      return {
        success: true,
        extractedText,
        confidence,
        fileName: this.generateOutputFileName(file.name),
        processingTime,
      };

    } catch (error) {
      // Clean up resources on error
      await this.cleanup();

      if (error instanceof ConversionError) {
        return {
          success: false,
          fileName: file.name,
          processingTime: Date.now() - startTime,
          error,
        };
      }

      const conversionError = new ConversionError({
        code: 'OCR_EXTRACTION_FAILED',
        message: 'Failed to extract text from image',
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

  private async loadImage(url: string): Promise<HTMLImageElement> {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = (error) => reject(new Error(`Failed to load image: ${error}`));
      img.src = url;
    });
  }

  private async cleanup(imageUrl?: string): Promise<void> {
    try {
      // Clean up Tesseract worker
      if (this.worker) {
        await this.worker.terminate();
        this.worker = null;
      }

      // Revoke object URL
      if (imageUrl) {
        URL.revokeObjectURL(imageUrl);
      }

      // Deallocate memory
      this.memoryManager.deallocate(this.operationId);
    } catch (error) {
      console.warn('Cleanup error:', error);
    }
  }

  private generateOutputFileName(originalName: string): string {
    const nameWithoutExt = originalName.replace(/\.(jpg|jpeg|png|gif|bmp|tiff|JPG|JPEG|PNG|GIF|BMP|TIFF)$/, '');
    return `${nameWithoutExt}_extracted_text.txt`;
  }

  // Download extracted text as .txt file
  static downloadText(text: string, fileName: string): void {
    const blob = new Blob([text], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }

  // Estimate OCR processing time based on image size
  static estimateProcessingTime(fileSize: number): number {
    const sizeMB = fileSize / (1024 * 1024);
    
    if (sizeMB < 1) return 10;      // 10 seconds for small images
    if (sizeMB < 5) return 30;      // 30 seconds for medium images
    if (sizeMB < 20) return 60;     // 1 minute for large images
    return 120;                     // 2 minutes for very large images
  }
}
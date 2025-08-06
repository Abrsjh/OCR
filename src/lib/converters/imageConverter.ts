import { PDFDocument, rgb, StandardFonts } from 'pdf-lib';
import { ConversionResult, ConversionError, ConversionOptions } from '../types';
import { ProgressTracker } from '../utils/progressTracker';
import { MemoryManager } from '../utils/memoryManager';

export class ImageConverter {
  private progressTracker: ProgressTracker;
  private memoryManager: MemoryManager;
  private operationId: string;

  constructor(progressTracker: ProgressTracker) {
    this.progressTracker = progressTracker;
    this.memoryManager = MemoryManager.getInstance();
    this.operationId = `image-${Date.now()}`;
  }

  async convertToPDF(
    file: File,
    options: ConversionOptions = {
      preserveFormatting: true,
      ocrLanguage: 'eng',
      quality: 'medium',
      maxMemoryUsage: 128,
    }
  ): Promise<ConversionResult> {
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
          message: 'Failed to allocate memory for conversion',
          details: 'Try processing a smaller image or wait for other operations to complete',
          recoverable: true,
        });
      }

      this.progressTracker.updateProgress('processing', 20, 'Loading image...');

      // Create image element for processing
      const imageUrl = URL.createObjectURL(file);
      const image = await this.loadImage(imageUrl);

      this.progressTracker.updateProgress('processing', 40, 'Preparing PDF document...');

      // Create PDF with image only (no OCR)
      const pdfData = await this.createPDFFromImage(file, image, options);

      this.progressTracker.updateProgress('generation', 90, 'Finalizing PDF...');

      // Clean up resources
      this.cleanup(imageUrl);

      const processingTime = Date.now() - startTime;

      return {
        success: true,
        pdfData,
        fileName: this.generateOutputFileName(file.name),
        processingTime,
      };

    } catch (error) {
      // Clean up resources on error
      this.cleanup();

      if (error instanceof ConversionError) {
        return {
          success: false,
          fileName: file.name,
          processingTime: Date.now() - startTime,
          error,
        };
      }

      const conversionError = new ConversionError({
        code: 'IMAGE_CONVERSION_FAILED',
        message: 'Failed to convert image to PDF',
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

  private async createPDFFromImage(
    file: File,
    image: HTMLImageElement,
    options: ConversionOptions
  ): Promise<Uint8Array> {
    const pdfDoc = await PDFDocument.create();

    // Convert image to suitable format for PDF
    const imageBytes = await file.arrayBuffer();
    let embeddedImage;

    try {
      if (file.type === 'image/jpeg' || file.type === 'image/jpg') {
        embeddedImage = await pdfDoc.embedJpg(imageBytes);
      } else if (file.type === 'image/png') {
        embeddedImage = await pdfDoc.embedPng(imageBytes);
      } else {
        // Convert other formats to PNG using canvas
        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d');
        canvas.width = image.width;
        canvas.height = image.height;
        ctx?.drawImage(image, 0, 0);
        
        const pngBlob = await new Promise<Blob>((resolve, reject) => {
          canvas.toBlob((blob) => {
            if (blob) {
              resolve(blob);
            } else {
              reject(new Error('Failed to convert canvas to blob'));
            }
          }, 'image/png');
        });
        
        const pngBytes = await pngBlob.arrayBuffer();
        embeddedImage = await pdfDoc.embedPng(pngBytes);
      }
    } catch (error) {
      throw new ConversionError({
        code: 'IMAGE_EMBEDDING_FAILED',
        message: 'Failed to embed image in PDF',
        details: 'Image format may be corrupted or unsupported',
        recoverable: false,
      });
    }

    // Calculate page dimensions based on image aspect ratio
    const aspectRatio = image.width / image.height;
    const maxWidth = 612 - 100; // Letter width minus margins
    const maxHeight = 792 - 100; // Letter height minus margins

    let imageWidth = maxWidth;
    let imageHeight = maxWidth / aspectRatio;

    if (imageHeight > maxHeight) {
      imageHeight = maxHeight;
      imageWidth = maxHeight * aspectRatio;
    }

    // Create page with image
    const imagePage = pdfDoc.addPage([612, 792]);
    const imageX = (612 - imageWidth) / 2;
    const imageY = (792 - imageHeight) / 2;

    imagePage.drawImage(embeddedImage, {
      x: imageX,
      y: imageY,
      width: imageWidth,
      height: imageHeight,
    });

    // Add metadata
    pdfDoc.setTitle(`${file.name} - Image to PDF`);
    pdfDoc.setAuthor('PDF Converter');
    pdfDoc.setCreator('Everything-to-PDF Converter');
    pdfDoc.setProducer('PDF-lib');
    pdfDoc.setCreationDate(new Date());

    return await pdfDoc.save();
  }

  private cleanup(imageUrl?: string): void {
    try {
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
    return `${nameWithoutExt}.pdf`;
  }

  // Estimate processing time for image to PDF (much faster without OCR)
  static estimateProcessingTime(fileSize: number): number {
    const sizeMB = fileSize / (1024 * 1024);
    
    if (sizeMB < 5) return 3;       // 3 seconds for small-medium images
    if (sizeMB < 20) return 8;      // 8 seconds for large images
    return 15;                      // 15 seconds for very large images
  }
}
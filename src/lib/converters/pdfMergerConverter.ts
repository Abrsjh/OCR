import { PDFDocument } from 'pdf-lib';
import { PdfMergerResult, ConversionError, ConversionOptions } from '../types';
import { ProgressTracker } from '../utils/progressTracker';
import { MemoryManager } from '../utils/memoryManager';

export class PdfMergerConverter {
  private progressTracker: ProgressTracker;
  private memoryManager: MemoryManager;
  private operationId: string;

  constructor(progressTracker: ProgressTracker) {
    this.progressTracker = progressTracker;
    this.memoryManager = MemoryManager.getInstance();
    this.operationId = `pdf-merger-${Date.now()}`;
  }

  async mergePDFs(
    files: File[],
    options: ConversionOptions = {
      preserveFormatting: true,
      ocrLanguage: 'eng',
      quality: 'medium',
      maxMemoryUsage: 256,
    }
  ): Promise<PdfMergerResult> {
    const startTime = Date.now();

    try {
      if (files.length === 0) {
        throw new ConversionError({
          code: 'NO_FILES_PROVIDED',
          message: 'No PDF files provided for merging',
          details: 'Please select at least one PDF file',
          recoverable: false,
        });
      }

      // Calculate total size for memory check
      const totalSize = files.reduce((sum, file) => sum + file.size, 0);
      
      // Check memory availability
      const memoryCheck = this.memoryManager.canProcessFile(totalSize, 'pdf');
      if (!memoryCheck.canProcess) {
        throw new ConversionError({
          code: 'INSUFFICIENT_MEMORY',
          message: 'Not enough memory to process these PDF files',
          ...(memoryCheck.reason !== undefined && { details: memoryCheck.reason }),
          recoverable: true,
        });
      }

      // Allocate memory for operation
      const estimatedMemory = MemoryManager.estimateMemoryUsage(totalSize, 'pdf');
      if (!this.memoryManager.allocate(this.operationId, estimatedMemory)) {
        throw new ConversionError({
          code: 'MEMORY_ALLOCATION_FAILED',
          message: 'Failed to allocate memory for PDF merger',
          details: 'Try processing fewer files or wait for other operations to complete',
          recoverable: true,
        });
      }

      this.progressTracker.updateProgress('processing', 10, 'Starting PDF merger...');

      // Create a new PDF document for merging
      const mergedPdf = await PDFDocument.create();
      let processedFiles = 0;

      // Process each PDF file
      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        if (!file) {
          console.warn(`File at index ${i} is undefined, skipping...`);
          continue;
        }
        
        const progress = 10 + ((i / files.length) * 75);
        
        this.progressTracker.updateProgress(
          'processing', 
          progress, 
          `Processing ${file.name} (${i + 1}/${files.length})`
        );

        try {
          // Read PDF file
          const pdfBytes = await file.arrayBuffer();
          const sourcePdf = await PDFDocument.load(pdfBytes);
          
          // Get all page indices
          const pageIndices = sourcePdf.getPageIndices();
          
          if (pageIndices.length === 0) {
            console.warn(`PDF file ${file.name} has no pages, skipping...`);
            continue;
          }

          // Copy all pages from source PDF
          const copiedPages = await mergedPdf.copyPages(sourcePdf, pageIndices);
          
          // Add copied pages to merged PDF
          copiedPages.forEach(page => mergedPdf.addPage(page));
          
          processedFiles++;
          
          // Update progress for this file
          const fileProgress = 10 + (((i + 1) / files.length) * 75);
          this.progressTracker.updateProgress(
            'processing', 
            fileProgress, 
            `Merged ${file.name} (${processedFiles} of ${files.length} files)`
          );

        } catch (error) {
          console.error(`Failed to process PDF file ${file.name}:`, error);
          throw new ConversionError({
            code: 'PDF_PROCESSING_FAILED',
            message: `Failed to process PDF file: ${file.name}`,
            details: error instanceof Error ? error.message : 'Unknown error occurred',
            recoverable: false,
          });
        }
      }

      if (processedFiles === 0) {
        throw new ConversionError({
          code: 'NO_VALID_PDF_FILES',
          message: 'No valid PDF files were found',
          details: 'All provided files were either empty or corrupted',
          recoverable: false,
        });
      }

      this.progressTracker.updateProgress('generation', 85, 'Generating merged PDF...');

      // Add metadata to merged PDF
      const timestamp = new Date().toISOString();
      mergedPdf.setTitle(`Merged PDF - ${timestamp}`);
      mergedPdf.setAuthor('PDF Converter - Merger Tool');
      mergedPdf.setSubject(`Merged from ${processedFiles} PDF files`);
      mergedPdf.setCreator('Everything-to-PDF Converter');
      mergedPdf.setProducer('PDF-lib Merger');
      mergedPdf.setCreationDate(new Date());
      mergedPdf.setModificationDate(new Date());

      // Generate final PDF bytes
      const mergedPdfBytes = await mergedPdf.save();

      this.progressTracker.updateProgress('generation', 95, 'Finalizing merged PDF...');

      // Clean up memory
      this.memoryManager.deallocate(this.operationId);

      const processingTime = Date.now() - startTime;
      const fileName = this.generateOutputFileName(files);
      
      return {
        success: true,
        pdfData: new Uint8Array(mergedPdfBytes),
        fileName,
        filesProcessed: processedFiles,
        processingTime,
      };

    } catch (error) {
      // Clean up memory on error
      this.memoryManager.deallocate(this.operationId);

      if (error instanceof ConversionError) {
        return {
          success: false,
          fileName: this.generateOutputFileName(files),
          filesProcessed: 0,
          processingTime: Date.now() - startTime,
          error,
        };
      }

      const conversionError = new ConversionError({
        code: 'PDF_MERGER_FAILED',
        message: 'Failed to merge PDF files',
        details: error instanceof Error ? error.message : 'Unknown error occurred',
        recoverable: true,
      });

      return {
        success: false,
        fileName: this.generateOutputFileName(files),
        filesProcessed: 0,
        processingTime: Date.now() - startTime,
        error: conversionError,
      };
    }
  }

  private generateOutputFileName(files: File[]): string {
    if (files.length === 1 && files[0]) {
      const nameWithoutExt = files[0].name.replace(/\.pdf$/i, '');
      return `${nameWithoutExt}_merged.pdf`;
    }
    
    const timestamp = new Date().toISOString().slice(0, 10); // YYYY-MM-DD
    return `merged_${files.length}_files_${timestamp}.pdf`;
  }
}
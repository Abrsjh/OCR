import { PDFDocument, rgb, StandardFonts } from 'pdf-lib';
import { PowerPointResult, ConversionError, ConversionOptions } from '../types';
import { ProgressTracker } from '../utils/progressTracker';
import { MemoryManager } from '../utils/memoryManager';
import JSZip from 'jszip';

export class PowerPointConverter {
  private progressTracker: ProgressTracker;
  private memoryManager: MemoryManager;
  private operationId: string;

  constructor(progressTracker: ProgressTracker) {
    this.progressTracker = progressTracker;
    this.memoryManager = MemoryManager.getInstance();
    this.operationId = `powerpoint-${Date.now()}`;
  }

  async convertToPDF(
    file: File,
    options: ConversionOptions = {
      preserveFormatting: true,
      ocrLanguage: 'eng',
      quality: 'medium',
      maxMemoryUsage: 256,
    }
  ): Promise<PowerPointResult> {
    const startTime = Date.now();

    try {
      // Check memory availability
      const memoryCheck = this.memoryManager.canProcessFile(file.size, 'powerpoint');
      if (!memoryCheck.canProcess) {
        throw new ConversionError({
          code: 'INSUFFICIENT_MEMORY',
          message: 'Not enough memory to process this PowerPoint file',
          ...(memoryCheck.reason !== undefined && { details: memoryCheck.reason }),
          recoverable: true,
        });
      }

      // Allocate memory for operation
      const estimatedMemory = MemoryManager.estimateMemoryUsage(file.size, 'powerpoint');
      if (!this.memoryManager.allocate(this.operationId, estimatedMemory)) {
        throw new ConversionError({
          code: 'MEMORY_ALLOCATION_FAILED',
          message: 'Failed to allocate memory for PowerPoint conversion',
          details: 'Try processing a smaller file or wait for other operations to complete',
          recoverable: true,
        });
      }

      this.progressTracker.updateProgress('processing', 10, 'Loading PowerPoint file...');

      // Parse PPTX file using JSZip
      const result = await this.parsePowerPointFile(file, options);

      // Clean up memory
      this.memoryManager.deallocate(this.operationId);

      const processingTime = Date.now() - startTime;
      
      return {
        success: true,
        pdfData: result.pdfData,
        fileName: this.generateOutputFileName(file.name),
        slidesProcessed: result.slidesProcessed,
        processingTime,
      };

    } catch (error) {
      // Clean up memory on error
      this.memoryManager.deallocate(this.operationId);

      if (error instanceof ConversionError) {
        return {
          success: false,
          fileName: file.name,
          slidesProcessed: 0,
          processingTime: Date.now() - startTime,
          error,
        };
      }

      const conversionError = new ConversionError({
        code: 'POWERPOINT_CONVERSION_FAILED',
        message: 'Failed to convert PowerPoint to PDF',
        details: error instanceof Error ? error.message : 'Unknown error occurred',
        recoverable: true,
      });

      return {
        success: false,
        fileName: file.name,
        slidesProcessed: 0,
        processingTime: Date.now() - startTime,
        error: conversionError,
      };
    }
  }

  private async parsePowerPointFile(file: File, options: ConversionOptions): Promise<{
    pdfData: Uint8Array;
    slidesProcessed: number;
  }> {
    this.progressTracker.updateProgress('processing', 20, 'Parsing PowerPoint structure...');

    try {
      // Load the PPTX file as a ZIP archive
      const zip = new JSZip();
      const zipData = await zip.loadAsync(file);
      
      this.progressTracker.updateProgress('processing', 30, 'Extracting slides...');
      
      // Get slide files from the ZIP archive
      const slideFiles = Object.keys(zipData.files)
        .filter(filename => 
          filename.startsWith('ppt/slides/slide') && 
          filename.endsWith('.xml')
        )
        .sort((a, b) => {
          // Sort slides by number
          const aNum = parseInt(a.match(/slide(\d+)\.xml/)?.[1] || '0');
          const bNum = parseInt(b.match(/slide(\d+)\.xml/)?.[1] || '0');
          return aNum - bNum;
        });

      if (slideFiles.length === 0) {
        throw new ConversionError({
          code: 'NO_SLIDES_FOUND',
          message: 'No slides found in PowerPoint file',
          details: 'The PPTX file appears to be empty or corrupted',
          recoverable: false,
        });
      }

      // Create PDF document
      const pdfDoc = await PDFDocument.create();
      const font = await pdfDoc.embedFont(StandardFonts.Helvetica);
      const boldFont = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
      
      this.progressTracker.updateProgress('processing', 40, `Processing ${slideFiles.length} slides...`);
      
      // Process each slide
      let processedSlides = 0;
      for (let i = 0; i < slideFiles.length; i++) {
        const slideFile = slideFiles[i];
        const slideNumber = i + 1;
        
        try {
          if (!slideFile) {
            console.warn(`Slide file name at index ${i} is undefined, skipping...`);
            continue;
          }
          
          const zipFile = zipData.files[slideFile];
          if (!zipFile) {
            console.warn(`Slide file ${slideFile} not found in ZIP archive, skipping...`);
            continue;
          }
          
          const slideContent = await zipFile.async('string');
          
          // Extract text content from XML
          const slideData = this.extractSlideContent(slideContent, slideNumber);
          
          // Create PDF page for this slide
          const page = pdfDoc.addPage([720, 540]); // Standard slide dimensions (10x7.5 inches at 72 DPI)
          const { width, height } = page.getSize();
          
          let yPosition = height - 80;
          
          // Add slide title
          if (slideData.title) {
            page.drawText(slideData.title, {
              x: 50,
              y: yPosition,
              size: 24,
              font: boldFont,
              color: rgb(0, 0, 0),
            });
            yPosition -= 50;
          }
          
          // Add slide content
          if (slideData.content.length > 0) {
            for (const text of slideData.content) {
              if (yPosition > 50) {
                page.drawText(text, {
                  x: 50,
                  y: yPosition,
                  size: 16,
                  font: font,
                  color: rgb(0.2, 0.2, 0.2),
                });
                yPosition -= 25;
              }
            }
          }
          
          // Add slide number
          page.drawText(`Slide ${slideNumber} of ${slideFiles.length}`, {
            x: width - 150,
            y: 30,
            size: 12,
            font: font,
            color: rgb(0.7, 0.7, 0.7),
          });
          
          processedSlides++;
          
          // Update progress
          const progress = 40 + (processedSlides / slideFiles.length) * 40;
          this.progressTracker.updateProgress('processing', progress, 
            `Processed slide ${slideNumber} of ${slideFiles.length}...`);
          
        } catch (slideError) {
          console.warn(`Failed to process slide ${slideNumber}:`, slideError);
          
          // Create a placeholder slide for failed parsing
          const page = pdfDoc.addPage([720, 540]);
          const { width, height } = page.getSize();
          
          page.drawText(`Slide ${slideNumber}`, {
            x: 50,
            y: height - 80,
            size: 24,
            font: boldFont,
            color: rgb(0, 0, 0),
          });
          
          page.drawText('Failed to parse slide content', {
            x: 50,
            y: height - 130,
            size: 16,
            font: font,
            color: rgb(0.5, 0.5, 0.5),
          });
          
          page.drawText(`Slide ${slideNumber} of ${slideFiles.length}`, {
            x: width - 150,
            y: 30,
            size: 12,
            font: font,
            color: rgb(0.7, 0.7, 0.7),
          });
          
          processedSlides++;
        }
      }

      this.progressTracker.updateProgress('generation', 85, 'Generating PDF...');

      // Add metadata
      pdfDoc.setTitle(`${file.name.replace(/\.(pptx?|PPTX?)$/i, '')} - Converted to PDF`);
      pdfDoc.setAuthor('PowerPoint to PDF Converter');
      pdfDoc.setCreator('Everything-to-PDF Converter');
      pdfDoc.setProducer('PDF-lib PowerPoint Converter');
      pdfDoc.setCreationDate(new Date());

      const pdfBytes = await pdfDoc.save();
      
      return {
        pdfData: new Uint8Array(pdfBytes),
        slidesProcessed: processedSlides,
      };
      
    } catch (error) {
      if (error instanceof ConversionError) {
        throw error;
      }
      
      throw new ConversionError({
        code: 'PPTX_PARSE_ERROR',
        message: 'Failed to parse PowerPoint file',
        details: error instanceof Error ? error.message : 'Unknown parsing error',
        recoverable: false,
      });
    }
  }

  private extractSlideContent(slideXml: string, slideNumber: number): {
    title: string;
    content: string[];
  } {
    try {
      // Extract text from <a:t> tags (text runs)
      const textMatches = slideXml.match(/<a:t>([^<]+)<\/a:t>/g);
      const allTexts = textMatches ? 
        textMatches.map(match => match.replace(/<\/?a:t>/g, '').trim()) : [];
      
      // Filter out empty texts
      const filteredTexts = allTexts.filter(text => text.length > 0);
      
      if (filteredTexts.length === 0) {
        return {
          title: `Slide ${slideNumber}`,
          content: ['No text content found'],
        };
      }
      
      // First text is usually the title, rest is content
      const title = filteredTexts[0] || `Slide ${slideNumber}`;
      const content = filteredTexts.length > 1 ? filteredTexts.slice(1) : [];
      
      return {
        title,
        content,
      };
      
    } catch (error) {
      return {
        title: `Slide ${slideNumber}`,
        content: ['Failed to extract text content'],
      };
    }
  }

  private generateOutputFileName(originalName: string): string {
    const nameWithoutExt = originalName.replace(/\.(pptx?|PPTX?)$/i, '');
    return `${nameWithoutExt}_converted.pdf`;
  }

  // Clean up resources when converter is destroyed
  destroy() {
    this.memoryManager.deallocate(this.operationId);
  }
}
import mammoth from 'mammoth';
import { PDFDocument, rgb, StandardFonts } from 'pdf-lib';
import { ConversionResult, ConversionError, ConversionOptions } from '../types';
import { ProgressTracker } from '../utils/progressTracker';
import { MemoryManager } from '../utils/memoryManager';
import { FontManager } from '../utils/fontManager';

export class WordConverter {
  private progressTracker: ProgressTracker;
  private memoryManager: MemoryManager;
  private operationId: string;

  constructor(progressTracker: ProgressTracker) {
    this.progressTracker = progressTracker;
    this.memoryManager = MemoryManager.getInstance();
    this.operationId = `word-${Date.now()}`;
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
      const memoryCheck = this.memoryManager.canProcessFile(file.size, 'word');
      if (!memoryCheck.canProcess) {
        throw new ConversionError({
          code: 'INSUFFICIENT_MEMORY',
          message: 'Not enough memory to process this file',
          ...(memoryCheck.reason !== undefined && { details: memoryCheck.reason }),
          recoverable: true,
        });
      }

      // Allocate memory for operation
      const estimatedMemory = MemoryManager.estimateMemoryUsage(file.size, 'word');
      if (!this.memoryManager.allocate(this.operationId, estimatedMemory)) {
        throw new ConversionError({
          code: 'MEMORY_ALLOCATION_FAILED',
          message: 'Failed to allocate memory for conversion',
          details: 'Try processing a smaller file or wait for other operations to complete',
          recoverable: true,
        });
      }

      this.progressTracker.updateProgress('processing', 20, 'Reading Word document...');

      // Read file as array buffer
      const arrayBuffer = await file.arrayBuffer();
      
      this.progressTracker.updateProgress('processing', 35, 'Extracting content from Word document...');

      // Convert DOCX to HTML using mammoth
      const mammothOptions = {
        styleMap: options.preserveFormatting ? [
          "p[style-name='Heading 1'] => h1:fresh",
          "p[style-name='Heading 2'] => h2:fresh",
          "p[style-name='Heading 3'] => h3:fresh",
          "p[style-name='Title'] => h1.title:fresh",
          "b => strong",
          "i => em",
        ] : [],
        includeDefaultStyleMap: options.preserveFormatting,
        convertImage: mammoth.images.imgElement((image) => {
          return image.read("base64").then((imageBuffer) => {
            return {
              src: `data:${image.contentType};base64,${imageBuffer}`,
            };
          });
        }),
      };

      const result = await mammoth.convertToHtml({ arrayBuffer }, mammothOptions);
      
      if (result.messages.length > 0) {
        console.warn('Mammoth conversion warnings:', result.messages);
      }

      this.progressTracker.updateProgress('processing', 55, 'Converting to PDF format...');

      // Create PDF from HTML content
      const pdfData = await this.createPDFFromHTML(result.value, file.name, options);

      this.progressTracker.updateProgress('generation', 90, 'Finalizing PDF...');

      // Clean up memory
      this.memoryManager.deallocate(this.operationId);

      const processingTime = Date.now() - startTime;
      
      return {
        success: true,
        pdfData,
        fileName: this.generateOutputFileName(file.name),
        processingTime,
      };

    } catch (error) {
      // Clean up memory on error
      this.memoryManager.deallocate(this.operationId);

      if (error instanceof ConversionError) {
        return {
          success: false,
          fileName: file.name,
          processingTime: Date.now() - startTime,
          error,
        };
      }

      const conversionError = new ConversionError({
        code: 'WORD_CONVERSION_FAILED',
        message: 'Failed to convert Word document to PDF',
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

  private async createPDFFromHTML(html: string, originalFileName: string, options: ConversionOptions): Promise<Uint8Array> {
    const pdfDoc = await PDFDocument.create();
    const fontManager = new FontManager(pdfDoc);

    // Parse HTML and extract content
    const parser = new DOMParser();
    const doc = parser.parseFromString(html, 'text/html');
    
    let page = pdfDoc.addPage([612, 792]); // Letter size
    let yPosition = 750;
    const margin = 50;
    const lineHeight = 14;
    const pageHeight = 792;
    const pageWidth = 612;

    // Process HTML elements
    const elements = doc.body.querySelectorAll('*');
    let processedElements = 0;

    for (const element of Array.from(elements)) {
      processedElements++;
      
      // Update progress
      const progressPercentage = (processedElements / elements.length) * 30; // 30% of processing stage
      this.progressTracker.updateProgress(
        'processing',
        55 + progressPercentage,
        `Processing content: ${processedElements}/${elements.length} elements`
      );

      if (yPosition < margin + lineHeight) {
        page = pdfDoc.addPage([pageWidth, pageHeight]);
        yPosition = pageHeight - margin;
      }

      const text = element.textContent?.trim();
      if (!text) continue;

      let fontSize = 12;
      let isBold = false;

      // Determine styling based on element type
      switch (element.tagName.toLowerCase()) {
        case 'h1':
          isBold = true;
          fontSize = 18;
          break;
        case 'h2':
          isBold = true;
          fontSize = 16;
          break;
        case 'h3':
          isBold = true;
          fontSize = 14;
          break;
        case 'strong':
        case 'b':
          isBold = true;
          break;
        case 'p':
          // Add extra spacing after paragraphs
          yPosition -= 4;
          break;
      }

      try {
        // Use FontManager to process text with appropriate font
        const { font, processedText, fontName, isUnicode } = await fontManager.processTextForPDF(text, isBold);
        
        // Log font usage for debugging
        if (isUnicode) {
          console.log(`Using Unicode font "${fontName}" for text containing special characters`);
        }

        // Handle text wrapping
        const words = processedText.split(' ');
        let currentLine = '';
        const maxWidth = pageWidth - 2 * margin;

        for (const word of words) {
          const testLine = currentLine ? `${currentLine} ${word}` : word;
          const textWidth = font.widthOfTextAtSize(testLine, fontSize);

          if (textWidth > maxWidth && currentLine) {
            // Draw current line
            page.drawText(currentLine, {
              x: margin,
              y: yPosition,
              size: fontSize,
              font: font,
              color: rgb(0, 0, 0),
            });

            yPosition -= lineHeight;
            currentLine = word;

            // Check if new page is needed
            if (yPosition < margin + lineHeight) {
              page = pdfDoc.addPage([pageWidth, pageHeight]);
              yPosition = pageHeight - margin;
            }
          } else {
            currentLine = testLine;
          }
        }

        // Draw remaining text
        if (currentLine) {
          page.drawText(currentLine, {
            x: margin,
            y: yPosition,
            size: fontSize,
            font: font,
            color: rgb(0, 0, 0),
          });

          yPosition -= lineHeight + 4; // Extra spacing between elements
        }

      } catch (fontError) {
        // Enhanced error handling for font-related issues
        console.warn(`Font processing error for text "${text.substring(0, 50)}...":`, fontError);
        
        // Try fallback approach with character filtering
        try {
          const sanitizedText = FontManager.sanitizeTextForFont(text, false);
          const fallbackFont = await fontManager.initializeStandardFonts();
          const font = isBold ? fallbackFont.bold : fallbackFont.regular;
          
          // Simple fallback rendering
          page.drawText(sanitizedText, {
            x: margin,
            y: yPosition,
            size: fontSize,
            font: font,
            color: rgb(0, 0, 0),
          });
          
          yPosition -= lineHeight + 4;
          console.log(`Successfully rendered text with fallback font after sanitization`);
          
        } catch (fallbackError) {
          console.error(`Failed to render text even with fallback: "${text.substring(0, 50)}..."`, fallbackError);
          
          // Skip this text element but continue processing
          yPosition -= lineHeight + 4;
        }
      }
    }

    // Add metadata
    pdfDoc.setTitle(`${originalFileName} - Converted to PDF`);
    pdfDoc.setAuthor('PDF Converter');
    pdfDoc.setCreator('Everything-to-PDF Converter');
    pdfDoc.setProducer('PDF-lib with Unicode Support');
    pdfDoc.setCreationDate(new Date());

    return await pdfDoc.save();
  }

  private generateOutputFileName(originalName: string): string {
    const nameWithoutExt = originalName.replace(/\.(docx?|DOCX?)$/, '');
    return `${nameWithoutExt}_converted.pdf`;
  }
}
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { WordConverter } from '@/lib/converters/wordConverter';
import { ImageConverter } from '@/lib/converters/imageConverter';
import { ProgressTracker } from '@/lib/utils/progressTracker';

// Mock mammoth
vi.mock('mammoth', () => ({
  default: {
    convertToHtml: vi.fn().mockResolvedValue({
      value: '<p>Test document content</p>',
      messages: [],
    }),
    images: {
      imgElement: vi.fn(),
    },
  },
}));

// Mock Tesseract
vi.mock('tesseract.js', () => ({
  createWorker: vi.fn().mockResolvedValue({
    recognize: vi.fn().mockResolvedValue({
      data: {
        text: 'Extracted text from image',
        confidence: 85,
      },
    }),
    terminate: vi.fn().mockResolvedValue(undefined),
  }),
}));

// Mock pdf-lib
vi.mock('pdf-lib', () => ({
  PDFDocument: {
    create: vi.fn().mockResolvedValue({
      addPage: vi.fn().mockReturnValue({
        drawText: vi.fn(),
        drawImage: vi.fn(),
      }),
      embedFont: vi.fn().mockResolvedValue({}),
      embedJpg: vi.fn().mockResolvedValue({}),
      embedPng: vi.fn().mockResolvedValue({}),
      setTitle: vi.fn(),
      setAuthor: vi.fn(),
      setCreator: vi.fn(),
      setProducer: vi.fn(),
      setCreationDate: vi.fn(),
      setKeywords: vi.fn(),
      save: vi.fn().mockResolvedValue(new Uint8Array([1, 2, 3, 4])),
    }),
  },
  StandardFonts: {
    Helvetica: 'Helvetica',
    HelveticaBold: 'HelveticaBold',
  },
  rgb: vi.fn().mockReturnValue({ r: 0, g: 0, b: 0 }),
}));

describe('Converters Integration Tests', () => {
  let progressTracker: ProgressTracker;

  beforeEach(() => {
    progressTracker = new ProgressTracker();
    vi.clearAllMocks();
  });

  describe('WordConverter', () => {
    let wordConverter: WordConverter;

    beforeEach(() => {
      wordConverter = new WordConverter(progressTracker);
    });

    describe('convertToPDF', () => {
      it('should convert Word document to PDF successfully', async () => {
        const mockFile = new File(['mock docx content'], 'test.docx', {
          type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        });

        mockFile.arrayBuffer = vi.fn().mockResolvedValue(new ArrayBuffer(100));

        const result = await wordConverter.convertToPDF(mockFile);

        expect(result.success).toBe(true);
        expect(result.pdfData).toBeInstanceOf(Uint8Array);
        expect(result.fileName).toBe('test_converted.pdf');
        expect(result.processingTime).toBeGreaterThan(0);
      });

      it('should handle conversion errors gracefully', async () => {
        const mockFile = new File([''], 'error.docx', {
          type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        });

        mockFile.arrayBuffer = vi.fn().mockRejectedValue(new Error('File read error'));

        const result = await wordConverter.convertToPDF(mockFile);

        expect(result.success).toBe(false);
        expect(result.error).toBeDefined();
        expect(result.error?.code).toBe('WORD_CONVERSION_FAILED');
      });

      it('should respect memory limits', async () => {
        const largeFile = new File([''], 'large.docx', {
          type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        });

        // Mock a very large file
        Object.defineProperty(largeFile, 'size', { value: 150 * 1024 * 1024 }); // 150MB

        const result = await wordConverter.convertToPDF(largeFile);

        expect(result.success).toBe(false);
        expect(result.error?.code).toBe('INSUFFICIENT_MEMORY');
      });

      it('should generate correct output filename', async () => {
        const mockFile = new File([''], 'My Document.docx', {
          type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        });

        mockFile.arrayBuffer = vi.fn().mockResolvedValue(new ArrayBuffer(100));

        const result = await wordConverter.convertToPDF(mockFile);

        expect(result.fileName).toBe('My Document_converted.pdf');
      });

      it('should update progress during conversion', async () => {
        const progressSpy = vi.spyOn(progressTracker, 'updateProgress');
        
        const mockFile = new File([''], 'test.docx', {
          type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        });

        mockFile.arrayBuffer = vi.fn().mockResolvedValue(new ArrayBuffer(100));

        await wordConverter.convertToPDF(mockFile);

        expect(progressSpy).toHaveBeenCalledWith('processing', 20, 'Reading Word document...');
        expect(progressSpy).toHaveBeenCalledWith('processing', 35, 'Extracting content from Word document...');
        expect(progressSpy).toHaveBeenCalledWith('processing', 55, 'Converting to PDF format...');
      });
    });
  });

  describe('ImageConverter', () => {
    let imageConverter: ImageConverter;

    beforeEach(() => {
      imageConverter = new ImageConverter(progressTracker);
      
      // Mock Image constructor
      global.Image = class {
        src: string = '';
        onload: (() => void) | null = null;
        onerror: ((error: any) => void) | null = null;
        width: number = 800;
        height: number = 600;

        constructor() {
          setTimeout(() => {
            if (this.onload) this.onload();
          }, 10);
        }
      } as any;

      // Mock canvas and context
      const mockContext = {
        drawImage: vi.fn(),
      };

      global.document.createElement = vi.fn().mockImplementation((tagName) => {
        if (tagName === 'canvas') {
          return {
            width: 0,
            height: 0,
            getContext: vi.fn().mockReturnValue(mockContext),
            toBlob: vi.fn().mockImplementation((callback) => {
              callback(new Blob([], { type: 'image/png' }));
            }),
          };
        }
        return {};
      });
    });

    describe('convertToPDF', () => {
      it('should convert image to PDF with OCR successfully', async () => {
        const mockFile = new File(['mock image content'], 'test.jpg', {
          type: 'image/jpeg',
        });

        const result = await imageConverter.convertToPDF(mockFile);

        expect(result.success).toBe(true);
        expect(result.pdfData).toBeInstanceOf(Uint8Array);
        expect(result.fileName).toBe('test_ocr.pdf');
        expect(result.processingTime).toBeGreaterThan(0);
      });

      it('should handle OCR errors gracefully', async () => {
        const { createWorker } = await import('tesseract.js');
        
        // Mock Tesseract to throw an error
        (createWorker as any).mockResolvedValueOnce({
          recognize: vi.fn().mockRejectedValue(new Error('OCR failed')),
          terminate: vi.fn(),
        });

        const mockFile = new File([''], 'error.jpg', {
          type: 'image/jpeg',
        });

        const result = await imageConverter.convertToPDF(mockFile);

        expect(result.success).toBe(false);
        expect(result.error?.code).toBe('IMAGE_CONVERSION_FAILED');
      });

      it('should respect memory limits for large images', async () => {
        const largeFile = new File([''], 'large.jpg', {
          type: 'image/jpeg',
        });

        // Mock a very large image
        Object.defineProperty(largeFile, 'size', { value: 80 * 1024 * 1024 }); // 80MB

        const result = await imageConverter.convertToPDF(largeFile);

        expect(result.success).toBe(false);
        expect(result.error?.code).toBe('INSUFFICIENT_MEMORY');
      });

      it('should generate correct output filename for different image types', async () => {
        const testCases = [
          { input: 'photo.jpg', expected: 'photo_ocr.pdf' },
          { input: 'scan.png', expected: 'scan_ocr.pdf' },
          { input: 'document.tiff', expected: 'document_ocr.pdf' },
        ];

        for (const { input, expected } of testCases) {
          const mockFile = new File([''], input, {
            type: input.endsWith('.jpg') ? 'image/jpeg' : `image/${input.split('.')[1]}`,
          });

          const result = await imageConverter.convertToPDF(mockFile);

          expect(result.fileName).toBe(expected);
        }
      });

      it('should update progress during OCR processing', async () => {
        const progressSpy = vi.spyOn(progressTracker, 'updateProgress');
        
        const mockFile = new File([''], 'test.jpg', {
          type: 'image/jpeg',
        });

        await imageConverter.convertToPDF(mockFile);

        expect(progressSpy).toHaveBeenCalledWith('processing', 20, 'Preparing image for OCR...');
        expect(progressSpy).toHaveBeenCalledWith('processing', 30, 'Initializing OCR engine...');
        expect(progressSpy).toHaveBeenCalledWith('processing', 75, 'Creating PDF with image and text...');
      });

      it('should handle different OCR confidence levels', async () => {
        const { createWorker } = await import('tesseract.js');
        
        // Mock low confidence OCR result
        (createWorker as any).mockResolvedValueOnce({
          recognize: vi.fn().mockResolvedValue({
            data: {
              text: 'Low quality text',
              confidence: 45,
            },
          }),
          terminate: vi.fn(),
        });

        const mockFile = new File([''], 'low-quality.jpg', {
          type: 'image/jpeg',
        });

        const result = await imageConverter.convertToPDF(mockFile);

        expect(result.success).toBe(true);
        // Should still process even with low confidence
        expect(result.pdfData).toBeInstanceOf(Uint8Array);
      });
    });

    describe('estimateProcessingTime', () => {
      it('should provide reasonable time estimates', () => {
        expect(ImageConverter.estimateProcessingTime(1024 * 1024)).toBe(15); // 1MB -> 15s
        expect(ImageConverter.estimateProcessingTime(5 * 1024 * 1024)).toBe(45); // 5MB -> 45s
        expect(ImageConverter.estimateProcessingTime(20 * 1024 * 1024)).toBe(90); // 20MB -> 90s
        expect(ImageConverter.estimateProcessingTime(50 * 1024 * 1024)).toBe(180); // 50MB -> 180s
      });
    });
  });

  describe('conversion workflow integration', () => {
    it('should handle sequential file processing', async () => {
      const wordConverter = new WordConverter(progressTracker);
      const imageConverter = new ImageConverter(progressTracker);

      // Mock files
      const wordFile = new File([''], 'doc.docx', {
        type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      });
      wordFile.arrayBuffer = vi.fn().mockResolvedValue(new ArrayBuffer(100));

      const imageFile = new File([''], 'image.jpg', {
        type: 'image/jpeg',
      });

      // Process Word file first
      const wordResult = await wordConverter.convertToPDF(wordFile);
      expect(wordResult.success).toBe(true);

      // Then process image file
      const imageResult = await imageConverter.convertToPDF(imageFile);
      expect(imageResult.success).toBe(true);

      // Both should succeed independently
      expect(wordResult.pdfData).toBeInstanceOf(Uint8Array);
      expect(imageResult.pdfData).toBeInstanceOf(Uint8Array);
    });
  });
});
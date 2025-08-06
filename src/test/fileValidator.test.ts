import { describe, it, expect, beforeEach } from 'vitest';
import { FileValidator } from '@/lib/utils/fileValidator';

describe('FileValidator', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('file size validation', () => {
    it('should reject files larger than 100MB', async () => {
      const largeFile = new File([''], 'large.docx', { 
        type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        lastModified: Date.now()
      });
      
      // Mock file size to be over 100MB
      Object.defineProperty(largeFile, 'size', { value: 101 * 1024 * 1024 });

      const result = await FileValidator.validateFile(largeFile);

      expect(result.valid).toBe(false);
      expect(result.error?.code).toBe('FILE_TOO_LARGE');
      expect(result.error?.message).toContain('exceeds maximum limit');
    });

    it('should accept files within size limit', async () => {
      const normalFile = new File(['test content'], 'normal.docx', { 
        type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
      });
      
      Object.defineProperty(normalFile, 'size', { value: 5 * 1024 * 1024 }); // 5MB

      // Mock arrayBuffer method
      normalFile.arrayBuffer = vi.fn().mockResolvedValue(new ArrayBuffer(8));

      const result = await FileValidator.validateFile(normalFile);

      expect(result.valid).toBe(true);
      expect(result.size).toBe(5 * 1024 * 1024);
    });
  });

  describe('MIME type validation', () => {
    it('should accept supported Word document MIME types', async () => {
      const docxFile = new File([''], 'test.docx', { 
        type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
      });
      
      docxFile.arrayBuffer = vi.fn().mockResolvedValue(new ArrayBuffer(8));

      const result = await FileValidator.validateFile(docxFile);

      expect(result.valid).toBe(true);
      expect(result.fileType).toBe('word');
    });

    it('should accept supported image MIME types', async () => {
      const jpgFile = new File([''], 'test.jpg', { type: 'image/jpeg' });
      
      jpgFile.arrayBuffer = vi.fn().mockResolvedValue(new ArrayBuffer(8));

      const result = await FileValidator.validateFile(jpgFile);

      expect(result.valid).toBe(true);
      expect(result.fileType).toBe('image');
    });

    it('should reject unsupported MIME types', async () => {
      const txtFile = new File([''], 'test.txt', { type: 'text/plain' });

      const result = await FileValidator.validateFile(txtFile);

      expect(result.valid).toBe(false);
      expect(result.error?.code).toBe('UNSUPPORTED_FILE_TYPE');
    });
  });

  describe('file signature validation', () => {
    it('should validate DOCX file signature', async () => {
      const docxFile = new File([''], 'test.docx', { 
        type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
      });

      // Mock DOCX signature (PK header for ZIP format)
      const mockBuffer = new ArrayBuffer(8);
      const mockView = new Uint8Array(mockBuffer);
      mockView[0] = 0x50; // 'P'
      mockView[1] = 0x4B; // 'K'
      mockView[2] = 0x03;
      mockView[3] = 0x04;

      docxFile.arrayBuffer = vi.fn().mockResolvedValue(mockBuffer);

      const result = await FileValidator.validateFile(docxFile);

      expect(result.valid).toBe(true);
      expect(result.fileType).toBe('word');
    });

    it('should validate JPEG file signature', async () => {
      const jpgFile = new File([''], 'test.jpg', { type: 'image/jpeg' });

      // Mock JPEG signature
      const mockBuffer = new ArrayBuffer(8);
      const mockView = new Uint8Array(mockBuffer);
      mockView[0] = 0xFF;
      mockView[1] = 0xD8;
      mockView[2] = 0xFF;

      jpgFile.arrayBuffer = vi.fn().mockResolvedValue(mockBuffer);

      const result = await FileValidator.validateFile(jpgFile);

      expect(result.valid).toBe(true);
      expect(result.fileType).toBe('image');
    });

    it('should reject files with invalid signatures', async () => {
      const fakeFile = new File([''], 'fake.docx', { 
        type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
      });

      // Mock invalid signature
      const mockBuffer = new ArrayBuffer(8);
      const mockView = new Uint8Array(mockBuffer);
      mockView[0] = 0x00;
      mockView[1] = 0x00;
      mockView[2] = 0x00;
      mockView[3] = 0x00;

      fakeFile.arrayBuffer = vi.fn().mockResolvedValue(mockBuffer);

      const result = await FileValidator.validateFile(fakeFile);

      expect(result.valid).toBe(false);
      expect(result.error?.code).toBe('INVALID_FILE_SIGNATURE');
    });
  });

  describe('error handling', () => {
    it('should handle file read errors gracefully', async () => {
      const errorFile = new File([''], 'error.docx', { 
        type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
      });

      errorFile.arrayBuffer = vi.fn().mockRejectedValue(new Error('Read error'));

      const result = await FileValidator.validateFile(errorFile);

      expect(result.valid).toBe(false);
      expect(result.error?.code).toBe('VALIDATION_ERROR');
      expect(result.error?.recoverable).toBe(true);
    });
  });

  describe('utility methods', () => {
    it('should return correct supported extensions', () => {
      const extensions = FileValidator.getSupportedExtensions();
      
      expect(extensions).toContain('.docx');
      expect(extensions).toContain('.doc');
      expect(extensions).toContain('.jpg');
      expect(extensions).toContain('.png');
      expect(extensions.length).toBeGreaterThan(5);
    });

    it('should return correct supported MIME types', () => {
      const mimeTypes = FileValidator.getSupportedMimeTypes();
      
      expect(mimeTypes).toContain('application/vnd.openxmlformats-officedocument.wordprocessingml.document');
      expect(mimeTypes).toContain('image/jpeg');
      expect(mimeTypes).toContain('image/png');
      expect(mimeTypes.length).toBeGreaterThan(5);
    });
  });

  describe('file categorization', () => {
    const testCases = [
      { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', expected: 'word' },
      { type: 'application/msword', expected: 'word' },
      { type: 'image/jpeg', expected: 'image' },
      { type: 'image/png', expected: 'image' },
      { type: 'image/gif', expected: 'image' },
    ];

    testCases.forEach(({ type, expected }) => {
      it(`should categorize ${type} as ${expected}`, async () => {
        const file = new File([''], `test.${expected}`, { type });
        
        // Mock appropriate file signature
        const mockBuffer = new ArrayBuffer(8);
        const mockView = new Uint8Array(mockBuffer);
        
        if (expected === 'word') {
          mockView[0] = 0x50; // DOCX signature
          mockView[1] = 0x4B;
          mockView[2] = 0x03;
          mockView[3] = 0x04;
        } else if (expected === 'image' && type === 'image/jpeg') {
          mockView[0] = 0xFF; // JPEG signature
          mockView[1] = 0xD8;
          mockView[2] = 0xFF;
        } else if (expected === 'image' && type === 'image/png') {
          mockView[0] = 0x89; // PNG signature
          mockView[1] = 0x50;
          mockView[2] = 0x4E;
          mockView[3] = 0x47;
        }

        file.arrayBuffer = vi.fn().mockResolvedValue(mockBuffer);

        const result = await FileValidator.validateFile(file);

        expect(result.valid).toBe(true);
        expect(result.fileType).toBe(expected);
      });
    });
  });
});
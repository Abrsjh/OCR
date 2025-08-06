import { FileValidationResult, ConversionError, SupportedFileType } from '../types';

export class FileValidator {
  private static readonly MAX_FILE_SIZE = 100 * 1024 * 1024; // 100MB
  private static readonly SUPPORTED_TYPES: Record<string, SupportedFileType> = {
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'docx',
    'application/msword': 'doc',
    'image/jpeg': 'jpg',
    'image/jpg': 'jpg',
    'image/png': 'png',
    'image/gif': 'gif',
    'image/bmp': 'bmp',
    'image/tiff': 'tiff',
    'application/pdf': 'pdf',
    'video/mp4': 'mp4',
    'video/avi': 'avi',
    'video/quicktime': 'mov',
    'video/webm': 'webm',
    'application/vnd.ms-powerpoint': 'ppt',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation': 'pptx',
  };

  private static readonly FILE_SIGNATURES: Record<string, number[]> = {
    // DOCX files start with PK (ZIP signature)
    docx: [0x50, 0x4B, 0x03, 0x04],
    // DOC files have specific signature
    doc: [0xD0, 0xCF, 0x11, 0xE0, 0xA1, 0xB1, 0x1A, 0xE1],
    // Image signatures
    jpg: [0xFF, 0xD8, 0xFF],
    png: [0x89, 0x50, 0x4E, 0x47],
    gif: [0x47, 0x49, 0x46],
    bmp: [0x42, 0x4D],
    tiff: [0x49, 0x49, 0x2A, 0x00], // or [0x4D, 0x4D, 0x00, 0x2A]
    // PDF signature
    pdf: [0x25, 0x50, 0x44, 0x46],
    // Video signatures
    mp4: [0x00, 0x00, 0x00, 0x18, 0x66, 0x74, 0x79, 0x70], // ftyp box
    avi: [0x52, 0x49, 0x46, 0x46], // RIFF
    mov: [0x00, 0x00, 0x00, 0x14, 0x66, 0x74, 0x79, 0x70], // QuickTime
    webm: [0x1A, 0x45, 0xDF, 0xA3], // EBML
    // PowerPoint signatures
    ppt: [0xD0, 0xCF, 0x11, 0xE0, 0xA1, 0xB1, 0x1A, 0xE1], // Same as DOC (OLE2)
    pptx: [0x50, 0x4B, 0x03, 0x04], // Same as DOCX (ZIP)
  };

  static async validateFile(file: File): Promise<FileValidationResult> {
    try {
      // Check file size
      if (file.size > this.MAX_FILE_SIZE) {
        return {
          valid: false,
          fileType: 'unsupported',
          size: file.size,
          error: {
            code: 'FILE_TOO_LARGE',
            message: `File size (${this.formatFileSize(file.size)}) exceeds maximum limit of ${this.formatFileSize(this.MAX_FILE_SIZE)}`,
            details: 'Please select a file smaller than 100MB',
            recoverable: false,
          },
        };
      }

      // Check MIME type first
      const mimeFileType = this.SUPPORTED_TYPES[file.type];
      if (!mimeFileType) {
        return {
          valid: false,
          fileType: 'unsupported',
          size: file.size,
          error: {
            code: 'UNSUPPORTED_FILE_TYPE',
            message: `File type "${file.type}" is not supported`,
            details: 'Supported formats: DOCX, DOC, JPG, PNG, GIF, BMP, TIFF, PDF, MP4, AVI, MOV, WebM, PPT, PPTX',
            recoverable: false,
          },
        };
      }

      // Verify file signature (magic bytes)
      const buffer = await this.readFileHeader(file);
      const actualFileType = await this.detectFileType(buffer, mimeFileType);
      
      if (!actualFileType) {
        return {
          valid: false,
          fileType: 'unsupported',
          size: file.size,
          error: {
            code: 'INVALID_FILE_SIGNATURE',
            message: 'File appears to be corrupted or has incorrect extension',
            details: 'The file header does not match the expected format',
            recoverable: false,
          },
        };
      }

      // Determine conversion category
      const fileCategory = this.categorizeFileType(actualFileType);

      return {
        valid: true,
        fileType: fileCategory,
        size: file.size,
      };
    } catch (error) {
      return {
        valid: false,
        fileType: 'unsupported',
        size: file.size,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Failed to validate file',
          details: error instanceof Error ? error.message : 'Unknown error',
          recoverable: true,
        },
      };
    }
  }

  private static async readFileHeader(file: File): Promise<ArrayBuffer> {
    const slice = file.slice(0, 8); // Read first 8 bytes
    return await slice.arrayBuffer();
  }

  private static async detectFileType(buffer: ArrayBuffer, expectedType: SupportedFileType): Promise<SupportedFileType | null> {
    const bytes = new Uint8Array(buffer);
    
    // Check against known signatures
    for (const [type, signature] of Object.entries(this.FILE_SIGNATURES)) {
      if (this.matchesSignature(bytes, signature)) {
        // Special case for TIFF (has two possible signatures)
        if (type === 'tiff') {
          const altSignature = [0x4D, 0x4D, 0x00, 0x2A];
          if (this.matchesSignature(bytes, altSignature)) {
            return 'tiff';
          }
        }
        return type as SupportedFileType;
      }
    }

    // Special handling for video files with variable signatures
    if (['mp4', 'mov', 'avi', 'webm'].includes(expectedType)) {
      // For video files, trust the MIME type if basic signature checks fail
      // as video containers can have complex signatures
      return expectedType;
    }

    // If no signature match, trust the MIME type for some formats
    if (expectedType === 'jpg' || expectedType === 'jpeg') {
      // JPEG files might have variations in signature
      return 'jpg';
    }

    return null;
  }

  private static matchesSignature(bytes: Uint8Array, signature: number[]): boolean {
    if (bytes.length < signature.length) return false;
    
    for (let i = 0; i < signature.length; i++) {
      if (bytes[i] !== signature[i]) return false;
    }
    
    return true;
  }

  private static categorizeFileType(fileType: SupportedFileType): 'word' | 'image' | 'pdf' | 'video' | 'powerpoint' {
    const wordTypes: SupportedFileType[] = ['docx', 'doc'];
    const imageTypes: SupportedFileType[] = ['jpg', 'jpeg', 'png', 'gif', 'bmp', 'tiff'];
    const pdfTypes: SupportedFileType[] = ['pdf'];
    const videoTypes: SupportedFileType[] = ['mp4', 'avi', 'mov', 'webm'];
    const powerpointTypes: SupportedFileType[] = ['ppt', 'pptx'];
    
    if (wordTypes.includes(fileType)) return 'word';
    if (imageTypes.includes(fileType)) return 'image';
    if (pdfTypes.includes(fileType)) return 'pdf';
    if (videoTypes.includes(fileType)) return 'video';
    if (powerpointTypes.includes(fileType)) return 'powerpoint';
    
    throw new Error(`Unsupported file type: ${fileType}`);
  }

  private static formatFileSize(bytes: number): string {
    if (bytes === 0) return '0 Bytes';
    
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  }

  static getSupportedExtensions(): string[] {
    return ['.docx', '.doc', '.jpg', '.jpeg', '.png', '.gif', '.bmp', '.tiff', '.pdf', '.mp4', '.avi', '.mov', '.webm', '.ppt', '.pptx'];
  }

  static getSupportedMimeTypes(): string[] {
    return Object.keys(this.SUPPORTED_TYPES);
  }
}
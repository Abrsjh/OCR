export interface ProcessingProgress {
  stage: 'upload' | 'validation' | 'processing' | 'generation' | 'download' | 'complete' | 'error';
  percentage: number;
  message: string;
  details?: string;
}

export interface ConversionErrorData {
  code: string;
  message: string;
  details?: string;
  recoverable: boolean;
}

export class ConversionError extends Error {
  public code: string;
  public details?: string;
  public recoverable: boolean;

  constructor(data: ConversionErrorData) {
    super(data.message);
    this.name = 'ConversionError';
    this.code = data.code;
    if (data.details !== undefined) {
      this.details = data.details;
    }
    this.recoverable = data.recoverable;
  }
}

export interface FileValidationResult {
  valid: boolean;
  fileType: 'word' | 'image' | 'pdf' | 'video' | 'powerpoint' | 'unsupported';
  size: number;
  error?: ConversionErrorData;
}

export interface ConversionOptions {
  preserveFormatting: boolean;
  ocrLanguage: string;
  quality: 'low' | 'medium' | 'high';
  maxMemoryUsage: number;
}

export interface WorkerMessage {
  type: 'progress' | 'result' | 'error';
  data: ProcessingProgress | Uint8Array | ConversionErrorData;
}

export interface ConversionResult {
  success: boolean;
  pdfData?: Uint8Array;
  fileName: string;
  processingTime: number;
  error?: ConversionErrorData;
}

export interface OcrResult {
  success: boolean;
  extractedText?: string;
  confidence?: number;
  fileName: string;
  processingTime: number;
  error?: ConversionErrorData;
}

export interface PdfMergerResult {
  success: boolean;
  pdfData?: Uint8Array;
  fileName: string;
  filesProcessed: number;
  processingTime: number;
  error?: ConversionErrorData;
}

export interface VideoAudioResult {
  success: boolean;
  audioData?: Uint8Array;
  fileName: string;
  duration?: number;
  processingTime: number;
  error?: ConversionErrorData;
}

export interface PowerPointResult {
  success: boolean;
  pdfData?: Uint8Array;
  fileName: string;
  slidesProcessed: number;
  processingTime: number;
  error?: ConversionErrorData;
}

export type SupportedFileType = 'docx' | 'doc' | 'jpg' | 'jpeg' | 'png' | 'gif' | 'bmp' | 'tiff' | 'pdf' | 'mp4' | 'avi' | 'mov' | 'webm' | 'ppt' | 'pptx';

export interface ProcessingState {
  isProcessing: boolean;
  currentFile: File | File[] | null;
  progress: ProcessingProgress;
  result: ConversionResult | null;
  ocrResult: OcrResult | null;
  pdfMergerResult: PdfMergerResult | null;
  videoAudioResult: VideoAudioResult | null;
  powerPointResult: PowerPointResult | null;
  error: ConversionErrorData | null;
  processingType: 'pdf' | 'ocr' | 'pdf-merger' | 'video-audio' | 'ppt-pdf' | null;
}
import { expect, afterEach, vi, beforeEach } from 'vitest';
import { cleanup } from '@testing-library/react';
import * as matchers from '@testing-library/jest-dom/matchers';

// Extend Vitest's expect with jest-dom matchers
expect.extend(matchers);

// Cleanup after each test case
afterEach(() => {
  cleanup();
});

// Mock @pdf-lib/fontkit
vi.mock('@pdf-lib/fontkit', () => ({
  default: {
    // Mock fontkit functionality
    create: vi.fn(() => ({
      getFont: vi.fn(() => ({
        encode: vi.fn(() => new Uint8Array()),
        widthOfTextAtSize: vi.fn(() => 100),
      })),
    })),
  },
}));

// Mock pdf-lib for testing
vi.mock('pdf-lib', () => ({
  PDFDocument: {
    create: vi.fn(() => Promise.resolve({
      registerFontkit: vi.fn(),
      embedFont: vi.fn(() => Promise.resolve({
        widthOfTextAtSize: vi.fn(() => 100),
        encode: vi.fn(() => new Uint8Array()),
      })),
      addPage: vi.fn(() => ({
        drawText: vi.fn(),
      })),
      save: vi.fn(() => Promise.resolve(new Uint8Array())),
      setTitle: vi.fn(),
      setAuthor: vi.fn(),
      setCreator: vi.fn(),
      setProducer: vi.fn(),
      setCreationDate: vi.fn(),
    })),
  },
  StandardFonts: {
    Helvetica: 'Helvetica',
    HelveticaBold: 'Helvetica-Bold',
    TimesRoman: 'Times-Roman',
    TimesRomanBold: 'Times-Bold',
  },
  rgb: vi.fn(() => ({ r: 0, g: 0, b: 0 })),
}));

// Mock react-dropzone
vi.mock('react-dropzone', () => ({
  useDropzone: vi.fn(() => ({
    getRootProps: () => ({ 'data-testid': 'dropzone' }),
    getInputProps: () => ({ 'data-testid': 'file-input' }),
    isDragActive: false,
    isDragReject: false,
    isDragAccept: false,
    acceptedFiles: [],
    rejectedFiles: [],
  })),
}));

// Mock fetch for font loading
global.fetch = vi.fn(() =>
  Promise.resolve({
    ok: false,
    status: 404,
    arrayBuffer: () => Promise.resolve(new ArrayBuffer(0)),
  } as Response)
);

// Mock File API for testing
global.File = class File {
  name: string;
  size: number;
  type: string;
  lastModified: number;
  private content: BlobPart[];
  
  constructor(chunks: BlobPart[], filename: string, options?: FilePropertyBag) {
    this.content = chunks;
    this.name = filename;
    this.size = chunks.reduce((size, chunk) => {
      if (typeof chunk === 'string') return size + chunk.length;
      if (chunk instanceof ArrayBuffer) return size + chunk.byteLength;
      return size + (chunk as any).size || 0;
    }, 0);
    this.type = options?.type || '';
    this.lastModified = options?.lastModified || Date.now();
  }

  arrayBuffer(): Promise<ArrayBuffer> {
    // Create proper file signature based on type
    const getFileSignature = (type: string): ArrayBuffer => {
      const signatures: Record<string, number[]> = {
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document': [0x50, 0x4B, 0x03, 0x04],
        'application/msword': [0xD0, 0xCF, 0x11, 0xE0, 0xA1, 0xB1, 0x1A, 0xE1],
        'image/jpeg': [0xFF, 0xD8, 0xFF],
        'image/jpg': [0xFF, 0xD8, 0xFF],
        'image/png': [0x89, 0x50, 0x4E, 0x47],
        'image/gif': [0x47, 0x49, 0x46],
        'image/bmp': [0x42, 0x4D],
        'image/tiff': [0x49, 0x49, 0x2A, 0x00],
      };

      const signature = signatures[type] || [];
      const buffer = new ArrayBuffer(Math.max(this.size, signature.length));
      const view = new Uint8Array(buffer);
      
      // Set file signature
      signature.forEach((byte, index) => {
        view[index] = byte;
      });
      
      return buffer;
    };

    return Promise.resolve(getFileSignature(this.type));
  }

  slice(start?: number, end?: number): Blob {
    // For file header reading, return proper signature
    if (start === 0 && end === 8) {
      const signatures: Record<string, number[]> = {
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document': [0x50, 0x4B, 0x03, 0x04],
        'application/msword': [0xD0, 0xCF, 0x11, 0xE0, 0xA1, 0xB1, 0x1A, 0xE1],
        'image/jpeg': [0xFF, 0xD8, 0xFF],
        'image/jpg': [0xFF, 0xD8, 0xFF],
        'image/png': [0x89, 0x50, 0x4E, 0x47],
        'image/gif': [0x47, 0x49, 0x46],
        'image/bmp': [0x42, 0x4D],
        'image/tiff': [0x49, 0x49, 0x2A, 0x00],
      };

      const signature = signatures[this.type] || [];
      const buffer = new ArrayBuffer(8);
      const view = new Uint8Array(buffer);
      
      signature.forEach((byte, index) => {
        if (index < 8) view[index] = byte;
      });

      return {
        arrayBuffer: () => Promise.resolve(buffer),
        size: 8,
        type: this.type,
        slice: () => new Blob(),
        stream: () => new ReadableStream(),
        text: () => Promise.resolve(''),
        bytes: () => Promise.resolve(new Uint8Array(buffer)),
      } as unknown as Blob;
    }
    
    return new Blob();
  }

  stream(): ReadableStream {
    return new ReadableStream();
  }

  text(): Promise<string> {
    return Promise.resolve('');
  }
} as any;

// Mock URL.createObjectURL and revokeObjectURL
global.URL.createObjectURL = vi.fn(() => 'mock-object-url');
global.URL.revokeObjectURL = vi.fn();

// Mock canvas for image processing tests
HTMLCanvasElement.prototype.getContext = vi.fn(() => ({
  drawImage: vi.fn(),
  getImageData: vi.fn(() => ({
    data: new Uint8ClampedArray(4),
    width: 1,
    height: 1,
  })),
})) as any;

HTMLCanvasElement.prototype.toBlob = vi.fn((callback) => {
  callback(new Blob());
});

// Mock Workers
global.Worker = class Worker {
  onmessage: ((event: MessageEvent) => void) | null = null;
  onerror: ((event: ErrorEvent) => void) | null = null;
  
  constructor(public url: string) {}
  
  postMessage(message: any): void {
    // Mock worker response
    setTimeout(() => {
      if (this.onmessage) {
        this.onmessage(new MessageEvent('message', {
          data: { type: 'result', data: new Uint8Array() }
        }));
      }
    }, 100);
  }
  
  terminate(): void {}
} as any;

// Suppress console warnings in tests
const originalConsoleWarn = console.warn;
beforeEach(() => {
  console.warn = vi.fn();
});

afterEach(() => {
  console.warn = originalConsoleWarn;
});
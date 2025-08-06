import { PDFDocument, PDFFont, StandardFonts } from 'pdf-lib';
import * as fontkit from '@pdf-lib/fontkit';

export interface FontConfig {
  regular: PDFFont;
  bold: PDFFont;
  name: string;
  supportsUnicode: boolean;
}

export class FontManager {
  private pdfDoc: PDFDocument;
  private standardFonts: FontConfig | null = null;
  private unicodeFonts: FontConfig | null = null;
  private fontCache = new Map<string, ArrayBuffer>();

  constructor(pdfDoc: PDFDocument) {
    this.pdfDoc = pdfDoc;
    // Register fontkit for Unicode font support
    this.pdfDoc.registerFontkit(fontkit);
  }

  /**
   * Initialize standard fonts (WinAnsi encoding)
   */
  async initializeStandardFonts(): Promise<FontConfig> {
    if (this.standardFonts) {
      return this.standardFonts;
    }

    const regular = await this.pdfDoc.embedFont(StandardFonts.Helvetica);
    const bold = await this.pdfDoc.embedFont(StandardFonts.HelveticaBold);

    this.standardFonts = {
      regular,
      bold,
      name: 'Helvetica',
      supportsUnicode: false
    };

    return this.standardFonts;
  }

  /**
   * Initialize Unicode-compatible fonts
   */
  async initializeUnicodeFonts(): Promise<FontConfig> {
    if (this.unicodeFonts) {
      return this.unicodeFonts;
    }

    try {
      // Try to load DejaVu Sans fonts (comprehensive Unicode support)
      const regularBytes = await this.loadFontBytes('/fonts/DejaVuSans.ttf');
      const boldBytes = await this.loadFontBytes('/fonts/DejaVuSans-Bold.ttf');

      const regular = await this.pdfDoc.embedFont(regularBytes);
      const bold = await this.pdfDoc.embedFont(boldBytes);

      this.unicodeFonts = {
        regular,
        bold,
        name: 'DejaVu Sans',
        supportsUnicode: true
      };

      return this.unicodeFonts;
    } catch (error) {
      console.warn('Failed to load Unicode fonts, falling back to built-in fonts:', error);
      
      // Fallback: Try to use built-in fonts that might support more characters
      try {
        // Use Times-Roman which might handle some Unicode characters better
        const regular = await this.pdfDoc.embedFont(StandardFonts.TimesRoman);
        const bold = await this.pdfDoc.embedFont(StandardFonts.TimesRomanBold);

        this.unicodeFonts = {
          regular,
          bold,
          name: 'Times-Roman',
          supportsUnicode: false
        };

        return this.unicodeFonts;
      } catch (fallbackError) {
        console.error('Failed to initialize any fonts:', fallbackError);
        throw new Error('Unable to initialize fonts for PDF generation');
      }
    }
  }

  /**
   * Load font bytes from URL with caching
   */
  private async loadFontBytes(fontPath: string): Promise<ArrayBuffer> {
    if (this.fontCache.has(fontPath)) {
      return this.fontCache.get(fontPath)!;
    }

    try {
      const response = await fetch(fontPath);
      if (!response.ok) {
        throw new Error(`Failed to fetch font: ${fontPath} (${response.status})`);
      }
      
      const fontBytes = await response.arrayBuffer();
      this.fontCache.set(fontPath, fontBytes);
      return fontBytes;
    } catch (error) {
      throw new Error(`Error loading font ${fontPath}: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  /**
   * Detect if text contains characters outside WinAnsi encoding
   */
  static containsUnicodeCharacters(text: string): boolean {
    // WinAnsi character set (Windows-1252) ranges
    for (let i = 0; i < text.length; i++) {
      const charCode = text.charCodeAt(i);
      
      // Characters outside WinAnsi range
      if (charCode > 255 || 
          (charCode >= 128 && charCode <= 159 && charCode !== 130 && charCode !== 131 && 
           charCode !== 132 && charCode !== 133 && charCode !== 134 && charCode !== 135 && 
           charCode !== 136 && charCode !== 137 && charCode !== 138 && charCode !== 139 && 
           charCode !== 140 && charCode !== 142 && charCode !== 145 && charCode !== 146 && 
           charCode !== 147 && charCode !== 148 && charCode !== 149 && charCode !== 150 && 
           charCode !== 151 && charCode !== 152 && charCode !== 153 && charCode !== 154 && 
           charCode !== 155 && charCode !== 156 && charCode !== 158 && charCode !== 159)) {
        return true;
      }
    }
    return false;
  }

  /**
   * Get the appropriate font configuration for the given text
   */
  async getFontForText(text: string): Promise<FontConfig> {
    const needsUnicode = FontManager.containsUnicodeCharacters(text);

    if (needsUnicode) {
      return await this.initializeUnicodeFonts();
    } else {
      return await this.initializeStandardFonts();
    }
  }

  /**
   * Get font with style preference (regular or bold)
   */
  async getFontWithStyle(text: string, isBold: boolean = false): Promise<PDFFont> {
    const fontConfig = await this.getFontForText(text);
    return isBold ? fontConfig.bold : fontConfig.regular;
  }

  /**
   * Filter out characters that cannot be rendered by the selected font
   */
  static sanitizeTextForFont(text: string, supportsUnicode: boolean): string {
    if (supportsUnicode) {
      return text; // Unicode fonts should handle most characters
    }

    // For WinAnsi fonts, replace problematic characters with similar ones or remove them
    return text.replace(/[^\x20-\x7E\xA0-\xFF]/g, (char) => {
      const charCode = char.charCodeAt(0);
      
      // Common Unicode character replacements
      const replacements: { [key: number]: string } = {
        0x2018: "'", // Left single quotation mark
        0x2019: "'", // Right single quotation mark
        0x201C: '"', // Left double quotation mark
        0x201D: '"', // Right double quotation mark
        0x2013: '-', // En dash
        0x2014: '-', // Em dash
        0x2026: '...', // Horizontal ellipsis
        0x1361: ':', // Ethiopian word separator (the original problem character)
      };

      return replacements[charCode] || '?'; // Replace with question mark if no substitute
    });
  }

  /**
   * Process text with font selection and character sanitization
   */
  async processTextForPDF(text: string, isBold: boolean = false): Promise<{ 
    font: PDFFont; 
    processedText: string; 
    fontName: string;
    isUnicode: boolean;
  }> {
    const fontConfig = await this.getFontForText(text);
    const font = isBold ? fontConfig.bold : fontConfig.regular;
    const processedText = FontManager.sanitizeTextForFont(text, fontConfig.supportsUnicode);

    return {
      font,
      processedText,
      fontName: fontConfig.name,
      isUnicode: fontConfig.supportsUnicode
    };
  }

  /**
   * Clean up cached fonts
   */
  clearCache(): void {
    this.fontCache.clear();
  }
}
import { FontManager } from '../lib/utils/fontManager';
import { PDFDocument } from 'pdf-lib';

describe('Unicode Character Handling Integration', () => {
  test('should handle Ethiopian character without throwing WinAnsi error', async () => {
    // Create a PDF document
    const pdfDoc = await PDFDocument.create();
    const fontManager = new FontManager(pdfDoc);

    // Test text with Ethiopian character that previously caused the error
    const testText = 'Hello፡World'; // Contains U+1361 Ethiopian word separator

    // This should not throw a WinAnsi encoding error
    const result = await fontManager.processTextForPDF(testText, false);

    expect(result.font).toBeDefined();
    expect(result.processedText).toBeDefined();
    expect(result.fontName).toBeDefined();
    
    // The text should be processed (either with Unicode font or sanitized)
    expect(result.processedText.length).toBeGreaterThan(0);
    
    // If Unicode font failed to load, it should fall back to sanitized text
    if (!result.isUnicode) {
      expect(result.processedText).toBe('Hello:World'); // Sanitized version
    } else {
      expect(result.processedText).toBe(testText); // Original Unicode text
    }
  });

  test('should detect Unicode characters correctly', () => {
    const testCases = [
      { text: 'Hello፡World', expected: true, description: 'Ethiopian character' },
      { text: 'Regular text', expected: false, description: 'ASCII only' },
      { text: 'مرحبا', expected: true, description: 'Arabic text' },
      { text: '你好', expected: true, description: 'Chinese text' },
      { text: '🌍', expected: true, description: 'Emoji' },
      { text: 'Hello World 123', expected: false, description: 'ASCII with numbers' },
    ];

    testCases.forEach(({ text, expected, description }) => {
      const result = FontManager.containsUnicodeCharacters(text);
      expect(result).toBe(expected);
    });
  });

  test('should sanitize problematic characters for WinAnsi fonts', () => {
    const testCases = [
      { input: 'Hello፡World', expected: 'Hello:World', description: 'Ethiopian separator' },
      { input: 'Quote "text"', expected: 'Quote "text"', description: 'Regular quotes' },
      { input: 'En–dash', expected: 'En-dash', description: 'En dash' },
      { input: 'Em—dash', expected: 'Em-dash', description: 'Em dash' },
      { input: 'Ellipsis…', expected: 'Ellipsis...', description: 'Ellipsis' },
    ];

    testCases.forEach(({ input, expected, description }) => {
      const result = FontManager.sanitizeTextForFont(input, false);
      expect(result).toBe(expected);
    });
  });
});
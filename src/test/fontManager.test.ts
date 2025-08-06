import { FontManager } from '../lib/utils/fontManager';

// Test Unicode character detection
describe('FontManager Unicode Detection', () => {
  
  test('should detect Ethiopian characters as Unicode', () => {
    const ethiopianText = 'Hello፡World'; // Contains Ethiopian word separator (U+1361)
    const result = FontManager.containsUnicodeCharacters(ethiopianText);
    expect(result).toBe(true);
  });

  test('should detect regular ASCII as non-Unicode', () => {
    const regularText = 'Hello World 123';
    const result = FontManager.containsUnicodeCharacters(regularText);
    expect(result).toBe(false);
  });

  test('should detect Arabic characters as Unicode', () => {
    const arabicText = 'مرحبا بالعالم'; // Hello World in Arabic
    const result = FontManager.containsUnicodeCharacters(arabicText);
    expect(result).toBe(true);
  });

  test('should detect Chinese characters as Unicode', () => {
    const chineseText = '你好世界'; // Hello World in Chinese
    const result = FontManager.containsUnicodeCharacters(chineseText);
    expect(result).toBe(true);
  });

  test('should detect emojis as Unicode', () => {
    const emojiText = 'Hello 👋 World 🌍';
    const result = FontManager.containsUnicodeCharacters(emojiText);
    expect(result).toBe(true);
  });

  test('should sanitize Ethiopian characters for WinAnsi fonts', () => {
    const ethiopianText = 'Hello፡World'; // Ethiopian word separator
    const sanitized = FontManager.sanitizeTextForFont(ethiopianText, false);
    expect(sanitized).toBe('Hello:World'); // Should replace with colon
  });

  test('should preserve Unicode text for Unicode fonts', () => {
    const unicodeText = 'Hello፡World 🌍';
    const preserved = FontManager.sanitizeTextForFont(unicodeText, true);
    expect(preserved).toBe(unicodeText); // Should remain unchanged
  });

  test('should handle mixed ASCII and Unicode characters', () => {
    const mixedText = 'Regular text፡Unicode chars 123';
    const result = FontManager.containsUnicodeCharacters(mixedText);
    expect(result).toBe(true);
  });

  test('should handle empty strings', () => {
    const emptyText = '';
    const result = FontManager.containsUnicodeCharacters(emptyText);
    expect(result).toBe(false);
  });

  test('should handle newlines and tabs', () => {
    const whitespaceText = 'Hello\nWorld\tTest';
    const result = FontManager.containsUnicodeCharacters(whitespaceText);
    expect(result).toBe(false); // These are ASCII control characters
  });
});
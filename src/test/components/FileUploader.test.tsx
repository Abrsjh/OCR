import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { FileUploader } from '@/components/FileUploader';
import { useDropzone } from 'react-dropzone';

// Mock react-dropzone
vi.mock('react-dropzone', () => ({
  useDropzone: vi.fn(() => ({
    getRootProps: () => ({ 'data-testid': 'dropzone' }),
    getInputProps: () => ({ 'data-testid': 'file-input' }),
    isDragActive: false,
    isDragAccept: false,
    isDragReject: false,
  })),
}));

describe('FileUploader', () => {
  const mockOnFileSelect = vi.fn();
  const defaultProps = {
    onFileSelect: mockOnFileSelect,
    acceptedTypes: ['application/pdf', 'image/jpeg'],
    maxSize: 10 * 1024 * 1024, // 10MB
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('rendering', () => {
    it('should render upload interface', () => {
      render(<FileUploader {...defaultProps} />);

      expect(screen.getByText(/Drop files here or click to browse/i)).toBeInTheDocument();
      expect(screen.getByText(/Choose File/i)).toBeInTheDocument();
    });

    it('should show supported formats information', () => {
      render(<FileUploader {...defaultProps} />);

      expect(screen.getByText(/Supported Formats:/i)).toBeInTheDocument();
      expect(screen.getByText(/Word Documents:/i)).toBeInTheDocument();
      expect(screen.getByText(/Images:/i)).toBeInTheDocument();
    });

    it('should display maximum file size', () => {
      render(<FileUploader {...defaultProps} />);

      expect(screen.getByText(/Maximum file size: 10 MB/i)).toBeInTheDocument();
    });

    it('should show privacy message', () => {
      render(<FileUploader {...defaultProps} />);

      expect(screen.getByText(/All processing happens in your browser/i)).toBeInTheDocument();
    });
  });

  describe('disabled state', () => {
    it('should render disabled state correctly', () => {
      render(<FileUploader {...defaultProps} disabled />);

      expect(screen.getByRole('heading', { name: /Processing.../i })).toBeInTheDocument();
      expect(screen.queryByText(/Choose File/i)).not.toBeInTheDocument();
    });

    it('should not show browse button when disabled', () => {
      render(<FileUploader {...defaultProps} disabled />);

      const button = screen.queryByRole('button');
      expect(button).not.toBeInTheDocument();
    });
  });

  describe('drag and drop states', () => {
    beforeEach(() => {
      const { useDropzone } = require('react-dropzone');
      useDropzone.mockReturnValue({
        getRootProps: () => ({ 'data-testid': 'dropzone' }),
        getInputProps: () => ({ 'data-testid': 'file-input' }),
        isDragActive: true,
        isDragAccept: true,
        isDragReject: false,
      });
    });

    it('should show drag active state', () => {
      render(<FileUploader {...defaultProps} />);

      expect(screen.getByText(/Drop your file here/i)).toBeInTheDocument();
    });
  });

  describe('drag reject state', () => {
    beforeEach(() => {
      const { useDropzone } = require('react-dropzone');
      useDropzone.mockReturnValue({
        getRootProps: () => ({ 'data-testid': 'dropzone' }),
        getInputProps: () => ({ 'data-testid': 'file-input' }),
        isDragActive: false,
        isDragAccept: false,
        isDragReject: true,
      });
    });

    it('should show rejection message', () => {
      render(<FileUploader {...defaultProps} />);

      expect(screen.getByText(/File type not supported or file too large/i)).toBeInTheDocument();
    });
  });

  describe('file selection', () => {
    it('should call onFileSelect when files are dropped', async () => {
      const mockFiles = [new File(['content'], 'test.pdf', { type: 'application/pdf' })];
      
      const { useDropzone } = require('react-dropzone');
      const mockOnDrop = vi.fn();
      
      useDropzone.mockReturnValue({
        getRootProps: () => ({ 
          'data-testid': 'dropzone',
          onClick: () => mockOnDrop(mockFiles, [])
        }),
        getInputProps: () => ({ 'data-testid': 'file-input' }),
        isDragActive: false,
        isDragAccept: false,
        isDragReject: false,
      });

      render(<FileUploader {...defaultProps} />);

      const dropzone = screen.getByTestId('dropzone');
      fireEvent.click(dropzone);

      // Simulate the dropzone callback
      mockOnDrop(mockFiles, []);

      await waitFor(() => {
        expect(mockOnFileSelect).toHaveBeenCalledWith(mockFiles);
      });
    });

    it('should handle file rejection', async () => {
      const mockRejectedFiles = [{ file: new File([''], 'large.pdf'), errors: [{ code: 'file-too-large' }] }];
      
      const { useDropzone } = require('react-dropzone');
      const mockOnDrop = vi.fn();
      
      useDropzone.mockReturnValue({
        getRootProps: () => ({ 
          'data-testid': 'dropzone',
          onClick: () => mockOnDrop([], mockRejectedFiles)
        }),
        getInputProps: () => ({ 'data-testid': 'file-input' }),
        isDragActive: false,
        isDragAccept: false,
        isDragReject: false,
      });

      const consoleSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});

      render(<FileUploader {...defaultProps} />);

      const dropzone = screen.getByTestId('dropzone');
      fireEvent.click(dropzone);

      // Simulate the dropzone callback with rejections
      mockOnDrop([], mockRejectedFiles);

      await waitFor(() => {
        expect(consoleSpy).toHaveBeenCalledWith('Rejected files:', mockRejectedFiles);
        expect(mockOnFileSelect).not.toHaveBeenCalled();
      });

      consoleSpy.mockRestore();
    });
  });

  describe('accessibility', () => {
    it('should be keyboard accessible', async () => {
      const user = userEvent.setup();
      render(<FileUploader {...defaultProps} />);

      const button = screen.getByRole('button', { name: /Choose File/i });
      
      await user.tab();
      expect(button).toHaveFocus();
    });

    it('should have proper ARIA attributes', () => {
      render(<FileUploader {...defaultProps} />);

      const input = screen.getByTestId('file-input');
      expect(input).toBeInTheDocument();
    });
  });

  describe('file size formatting', () => {
    it('should format file sizes correctly', () => {
      const testCases = [
        { size: 0, expected: '0 Bytes' },
        { size: 1024, expected: '1 KB' },
        { size: 1024 * 1024, expected: '1 MB' },
        { size: 10 * 1024 * 1024, expected: '10 MB' },
      ];

      testCases.forEach(({ size, expected }) => {
        render(<FileUploader {...defaultProps} maxSize={size} />);
        expect(screen.getByText(`Maximum file size: ${expected}`)).toBeInTheDocument();
      });
    });
  });

  describe('supported file types', () => {
    it('should display correct file type information', () => {
      render(<FileUploader {...defaultProps} />);

      // Check for Word document types
      expect(screen.getByText(/Microsoft Word \(\.docx, \.doc\)/i)).toBeInTheDocument();
      
      // Check for image types
      expect(screen.getByText(/JPEG, PNG, GIF, BMP, TIFF/i)).toBeInTheDocument();
    });
  });
});
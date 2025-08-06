'use client';

import { useCallback, useState } from 'react';
import { useDropzone } from 'react-dropzone';
import { FileValidator } from '@/lib/utils/fileValidator';

interface MultipleFileUploaderProps {
  onFilesSelect: (files: File[]) => void;
  disabled?: boolean;
  acceptedTypes?: string[];
  maxSize?: number;
  title?: string;
  description?: string;
  icon?: React.ReactNode;
}

export function MultipleFileUploader({ 
  onFilesSelect, 
  disabled = false, 
  acceptedTypes = ['application/pdf'],
  maxSize = 100 * 1024 * 1024,
  title = 'Select Files',
  description = 'Drop files here or click to browse',
  icon
}: MultipleFileUploaderProps) {
  const [dragActive, setDragActive] = useState(false);
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);

  const onDrop = useCallback((acceptedFiles: File[], rejectedFiles: any[]) => {
    if (rejectedFiles.length > 0) {
      console.warn('Rejected files:', rejectedFiles);
    }
    
    if (acceptedFiles.length > 0) {
      const newFiles = [...selectedFiles, ...acceptedFiles];
      setSelectedFiles(newFiles);
      onFilesSelect(newFiles);
    }
  }, [selectedFiles, onFilesSelect]);

  const {
    getRootProps,
    getInputProps,
    isDragActive,
    isDragAccept,
    isDragReject
  } = useDropzone({
    onDrop,
    accept: acceptedTypes.reduce((acc, type) => ({ ...acc, [type]: [] }), {}),
    maxSize,
    multiple: true,
    disabled,
    onDragEnter: () => setDragActive(true),
    onDragLeave: () => setDragActive(false),
  });

  const removeFile = (index: number) => {
    const newFiles = selectedFiles.filter((_, i) => i !== index);
    setSelectedFiles(newFiles);
    onFilesSelect(newFiles);
  };

  const moveFile = (fromIndex: number, toIndex: number) => {
    const newFiles = [...selectedFiles];
    const [movedFile] = newFiles.splice(fromIndex, 1);
    
    // Check if the file was actually found and moved
    if (movedFile) {
      newFiles.splice(toIndex, 0, movedFile);
      setSelectedFiles(newFiles);
      onFilesSelect(newFiles);
    }
  };

  const clearFiles = () => {
    setSelectedFiles([]);
    onFilesSelect([]);
  };

  return (
    <div className="w-full space-y-4">
      {/* Drop Zone */}
      <div
        {...getRootProps()}
        className={`
          drop-zone p-16 text-center cursor-pointer transition-all duration-200
          ${disabled ? 'cursor-not-allowed opacity-50' : ''}
          ${isDragActive ? 'drop-zone-active' : ''}
        `}
      >
        <input {...getInputProps()} />
        
        <div className="flex justify-center mb-8">
          <div className={`
            w-16 h-16 rounded-2xl flex items-center justify-center transition-all duration-200
            ${disabled ? 'bg-slate-600 bg-opacity-50' : 
              isDragActive ? 'bg-indigo-500 scale-110' : 
              'bg-indigo-500 hover:bg-indigo-400'}
          `}>
            {icon || (
              <svg className="w-8 h-8 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path 
                  strokeLinecap="round" 
                  strokeLinejoin="round" 
                  strokeWidth={1.5} 
                  d={isDragActive 
                    ? "M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M9 19l3 3m0 0l3-3m-3 3V10"
                    : "M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12"
                  }
                />
              </svg>
            )}
          </div>
        </div>

        <div className="space-y-3">
          <h3 className={`text-xl font-medium transition-colors ${
            isDragActive 
              ? 'text-indigo-400' 
              : disabled 
                ? 'text-muted' 
                : 'text-primary'
          }`}>
            {isDragActive 
              ? 'Drop your files here' 
              : disabled 
                ? 'Processing...' 
                : title
            }
          </h3>
          
          <p className={`text-sm transition-colors ${
            isDragActive ? 'text-indigo-400' : 'text-secondary'
          }`}>
            {description}
          </p>
          
          {isDragReject && (
            <p className="text-sm text-rose-400">
              Some files were rejected (unsupported type or too large)
            </p>
          )}
        </div>
      </div>

      {/* File List */}
      {selectedFiles.length > 0 && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h4 className="text-lg font-medium text-primary">
              Selected Files ({selectedFiles.length})
            </h4>
            <button
              onClick={clearFiles}
              disabled={disabled}
              className="text-sm text-secondary hover:text-rose-400 transition-colors disabled:opacity-50"
            >
              Clear All
            </button>
          </div>

          <div className="space-y-2 max-h-64 overflow-y-auto">
            {selectedFiles.map((file, index) => (
              <FileItem
                key={`${file.name}-${index}`}
                file={file}
                index={index}
                totalFiles={selectedFiles.length}
                onRemove={removeFile}
                onMove={moveFile}
                disabled={disabled}
              />
            ))}
          </div>

          <div className="text-xs text-secondary">
            Files will be merged in the order shown above. Drag to reorder.
          </div>
        </div>
      )}
    </div>
  );
}

interface FileItemProps {
  file: File;
  index: number;
  totalFiles: number;
  onRemove: (index: number) => void;
  onMove: (fromIndex: number, toIndex: number) => void;
  disabled: boolean;
}

function FileItem({ file, index, totalFiles, onRemove, onMove, disabled }: FileItemProps) {
  return (
    <div className="flex items-center gap-3 p-3 bg-card-secondary rounded-lg border border-indigo-500 border-opacity-20">
      {/* Drag Handle */}
      <div className="flex flex-col gap-1 cursor-move">
        <div className="w-1 h-1 bg-secondary rounded-full"></div>
        <div className="w-1 h-1 bg-secondary rounded-full"></div>
        <div className="w-1 h-1 bg-secondary rounded-full"></div>
      </div>

      {/* File Icon */}
      <div className="w-10 h-10 bg-red-500 rounded-lg flex items-center justify-center">
        <svg className="w-5 h-5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
        </svg>
      </div>

      {/* File Info */}
      <div className="flex-1 min-w-0">
        <p className="text-sm font-medium text-primary truncate">
          {file.name}
        </p>
        <p className="text-xs text-secondary">
          {(file.size / (1024 * 1024)).toFixed(2)} MB
        </p>
      </div>

      {/* Order Controls */}
      <div className="flex flex-col gap-1">
        <button
          onClick={() => onMove(index, Math.max(0, index - 1))}
          disabled={disabled || index === 0}
          className="p-1 text-secondary hover:text-primary disabled:opacity-50 disabled:cursor-not-allowed"
          title="Move up"
        >
          <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 15l7-7 7 7" />
          </svg>
        </button>
        <button
          onClick={() => onMove(index, Math.min(totalFiles - 1, index + 1))}
          disabled={disabled || index === totalFiles - 1}
          className="p-1 text-secondary hover:text-primary disabled:opacity-50 disabled:cursor-not-allowed"
          title="Move down"
        >
          <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
          </svg>
        </button>
      </div>

      {/* Remove Button */}
      <button
        onClick={() => onRemove(index)}
        disabled={disabled}
        className="p-2 text-secondary hover:text-rose-400 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
        title="Remove file"
      >
        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
        </svg>
      </button>
    </div>
  );
}
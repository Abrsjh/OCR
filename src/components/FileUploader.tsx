'use client';

import { useCallback, useState } from 'react';
import { useDropzone } from 'react-dropzone';
import { FileValidator } from '@/lib/utils/fileValidator';

interface FileUploaderProps {
  onFileSelect: (files: File[]) => void;
  disabled?: boolean;
  acceptedTypes?: string[];
  maxSize?: number;
}

export function FileUploader({ 
  onFileSelect, 
  disabled = false, 
  acceptedTypes = FileValidator.getSupportedMimeTypes(),
  maxSize = 100 * 1024 * 1024
}: FileUploaderProps) {
  const [dragActive, setDragActive] = useState(false);

  const onDrop = useCallback((acceptedFiles: File[], rejectedFiles: any[]) => {
    if (rejectedFiles.length > 0) {
      console.warn('Rejected files:', rejectedFiles);
    }
    
    if (acceptedFiles.length > 0) {
      onFileSelect(acceptedFiles);
    }
  }, [onFileSelect]);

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
    multiple: false,
    disabled,
    onDragEnter: () => setDragActive(true),
    onDragLeave: () => setDragActive(false),
  });

  return (
    <div className="w-full">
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
              ? 'Drop your file here' 
              : disabled 
                ? 'Processing...' 
                : 'Drop files here or click to browse'
            }
          </h3>
          
          {isDragReject && (
            <p className="text-sm text-rose-400">
              File type not supported or file too large
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
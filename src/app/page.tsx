'use client';

import { useState, useCallback } from 'react';
import { FileUploader } from '@/components/FileUploader';
import { MultipleFileUploader } from '@/components/MultipleFileUploader';
import { ProgressBar } from '@/components/ProgressBar';
import { ProcessingStatus } from '@/components/ProcessingStatus';
import { ProcessingState, ConversionResult, OcrResult, PdfMergerResult, VideoAudioResult, PowerPointResult } from '@/lib/types';
import { FileValidator } from '@/lib/utils/fileValidator';
import { WordConverter } from '@/lib/converters/wordConverter';
import { ImageConverter } from '@/lib/converters/imageConverter';
import { OcrExtractor } from '@/lib/converters/ocrExtractor';
import { PdfMergerConverter } from '@/lib/converters/pdfMergerConverter';
import { VideoConverter } from '@/lib/converters/videoConverter';
import { PowerPointConverter } from '@/lib/converters/powerPointConverter';
import { ProgressTracker } from '@/lib/utils/progressTracker';
import { MemoryManager } from '@/lib/utils/memoryManager';

const initialState: ProcessingState = {
  isProcessing: false,
  currentFile: null,
  progress: {
    stage: 'upload',
    percentage: 0,
    message: 'Ready to process',
  },
  result: null,
  ocrResult: null,
  pdfMergerResult: null,
  videoAudioResult: null,
  powerPointResult: null,
  error: null,
  processingType: null,
};

export default function HomePage() {
  const [processingState, setProcessingState] = useState<ProcessingState>(initialState);
  const [progressTracker] = useState(() => new ProgressTracker());

  useState(() => {
    const unsubscribe = progressTracker.subscribe((progress) => {
      setProcessingState(prev => ({ ...prev, progress }));
    });
    return () => unsubscribe();
  });

  const handleFileSelect = useCallback(async (files: File[], processingType: 'pdf' | 'ocr' | 'pdf-merger' | 'video-audio' | 'ppt-pdf') => {
    if (files.length === 0) return;

    const currentFiles = Array.isArray(files) ? files : [files[0]];
    if (currentFiles.length === 0) return;
    
    setProcessingState(prev => ({
      ...prev,
      isProcessing: true,
      currentFile: processingType === 'pdf-merger' ? currentFiles : currentFiles[0] ?? null,
      result: null,
      ocrResult: null,
      pdfMergerResult: null,
      videoAudioResult: null,
      powerPointResult: null,
      error: null,
      processingType,
    }));

    try {
      progressTracker.updateProgress('validation', 10, 'Validating files...');
      
      // For PDF merger, validate all files
      if (processingType === 'pdf-merger') {
        for (const file of currentFiles) {
          const validation = await FileValidator.validateFile(file);
          if (!validation.valid) {
            progressTracker.setError(validation.error!);
            setProcessingState(prev => ({
              ...prev,
              isProcessing: false,
              error: validation.error!,
            }));
            return;
          }
          if (validation.fileType !== 'pdf') {
            const pdfError = {
              code: 'INVALID_FILE_TYPE_FOR_MERGER',
              message: `File "${file.name}" is not a PDF`,
              details: 'PDF merger only accepts PDF files',
              recoverable: false,
            };
            progressTracker.setError(pdfError);
            setProcessingState(prev => ({
              ...prev,
              isProcessing: false,
              error: pdfError,
            }));
            return;
          }
        }
      } else {
        // For single file operations, validate the first file
        const file = currentFiles[0];
        if (!file) {
          const noFileError = {
            code: 'NO_FILE_PROVIDED',
            message: 'No file provided for conversion',
            details: 'Please select a file to convert',
            recoverable: false,
          };
          progressTracker.setError(noFileError);
          setProcessingState(prev => ({
            ...prev,
            isProcessing: false,
            error: noFileError,
          }));
          return;
        }
        
        const validation = await FileValidator.validateFile(file);
        if (!validation.valid) {
          progressTracker.setError(validation.error!);
          setProcessingState(prev => ({
            ...prev,
            isProcessing: false,
            error: validation.error!,
          }));
          return;
        }
      }

      progressTracker.updateProgress('validation', 15, 'Files validated successfully');

      if (processingType === 'pdf') {
        const file = currentFiles[0];
        if (!file) return; // This should never happen due to earlier check
        const validation = await FileValidator.validateFile(file);
        await handlePdfConversion(file, validation.fileType);
      } else if (processingType === 'ocr') {
        const file = currentFiles[0];
        if (!file) return; // This should never happen due to earlier check
        const validation = await FileValidator.validateFile(file);
        await handleOcrExtraction(file, validation.fileType);
      } else if (processingType === 'pdf-merger') {
        await handlePdfMerger(currentFiles);
      } else if (processingType === 'video-audio') {
        const file = currentFiles[0];
        if (!file) return; // This should never happen due to earlier check
        await handleVideoToAudio(file);
      } else if (processingType === 'ppt-pdf') {
        const file = currentFiles[0];
        if (!file) return; // This should never happen due to earlier check
        await handlePowerPointToPDF(file);
      }

    } catch (error) {
      const errorObj = {
        code: 'PROCESSING_FAILED',
        message: `Processing failed`,
        details: error instanceof Error ? error.message : 'Unknown error',
        recoverable: true,
      };

      progressTracker.setError(errorObj);
      setProcessingState(prev => ({
        ...prev,
        isProcessing: false,
        error: errorObj,
      }));
    }
  }, [progressTracker]);

  const handlePdfConversion = async (file: File, fileType: string) => {
    let result: ConversionResult;
    
    if (fileType === 'word') {
      const converter = new WordConverter(progressTracker);
      result = await converter.convertToPDF(file);
    } else if (fileType === 'image') {
      const converter = new ImageConverter(progressTracker);
      result = await converter.convertToPDF(file);
    } else {
      throw new Error('Unsupported file type for PDF conversion');
    }

    if (result.success && result.pdfData) {
      progressTracker.updateProgress('download', 100, 'PDF ready!');
      setProcessingState(prev => ({
        ...prev,
        isProcessing: false,
        result,
      }));
    } else {
      progressTracker.setError(result.error!);
      setProcessingState(prev => ({
        ...prev,
        isProcessing: false,
        error: result.error!,
      }));
    }
  };

  const handleOcrExtraction = async (file: File, fileType: string) => {
    if (fileType !== 'image') {
      throw new Error('OCR extraction is only available for image files');
    }

    const extractor = new OcrExtractor(progressTracker);
    const result = await extractor.extractText(file);

    if (result.success && result.extractedText) {
      progressTracker.updateProgress('download', 100, 'Text extracted!');
      setProcessingState(prev => ({
        ...prev,
        isProcessing: false,
        ocrResult: result,
      }));
    } else {
      progressTracker.setError(result.error!);
      setProcessingState(prev => ({
        ...prev,
        isProcessing: false,
        error: result.error!,
      }));
    }
  };

  const handlePdfMerger = async (files: File[]) => {
    const converter = new PdfMergerConverter(progressTracker);
    const result = await converter.mergePDFs(files);

    if (result.success && result.pdfData) {
      progressTracker.updateProgress('download', 100, 'PDFs merged successfully!');
      setProcessingState(prev => ({
        ...prev,
        isProcessing: false,
        pdfMergerResult: result,
      }));
    } else {
      progressTracker.setError(result.error!);
      setProcessingState(prev => ({
        ...prev,
        isProcessing: false,
        error: result.error!,
      }));
    }
  };

  const handleVideoToAudio = async (file: File) => {
    const converter = new VideoConverter(progressTracker);
    const result = await converter.convertToAudio(file);

    if (result.success && result.audioData) {
      progressTracker.updateProgress('download', 100, 'Video converted to audio successfully!');
      setProcessingState(prev => ({
        ...prev,
        isProcessing: false,
        videoAudioResult: result,
      }));
    } else {
      progressTracker.setError(result.error!);
      setProcessingState(prev => ({
        ...prev,
        isProcessing: false,
        error: result.error!,
      }));
    }
  };

  const handlePowerPointToPDF = async (file: File) => {
    const converter = new PowerPointConverter(progressTracker);
    const result = await converter.convertToPDF(file);

    if (result.success && result.pdfData) {
      progressTracker.updateProgress('download', 100, 'PowerPoint converted to PDF successfully!');
      setProcessingState(prev => ({
        ...prev,
        isProcessing: false,
        powerPointResult: result,
      }));
    } else {
      progressTracker.setError(result.error!);
      setProcessingState(prev => ({
        ...prev,
        isProcessing: false,
        error: result.error!,
      }));
    }
  };

  const downloadPDF = (pdfData: Uint8Array, fileName: string) => {
    const blob = new Blob([pdfData as BlobPart], { type: 'application/pdf' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const downloadText = (text: string, fileName: string) => {
    const blob = new Blob([text], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const downloadAudio = (audioData: Uint8Array, fileName: string) => {
    const blob = new Blob([audioData as BlobPart], { type: 'audio/mpeg' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleReset = useCallback(() => {
    setProcessingState(initialState);
    progressTracker.reset();
    const memoryManager = MemoryManager.getInstance();
    memoryManager.forceCleanup();
  }, [progressTracker]);

  const handleRetry = useCallback(() => {
    if (processingState.currentFile && processingState.processingType) {
      const files = Array.isArray(processingState.currentFile) ? processingState.currentFile : [processingState.currentFile];
      handleFileSelect(files, processingState.processingType);
    }
  }, [processingState.currentFile, processingState.processingType, handleFileSelect]);

  return (
    <div className="min-h-screen custom-scrollbar">
      {/* Header */}
      <header className="text-center pt-24 pb-16">
        <div className="max-w-4xl mx-auto">
          <h1 className="font-heading text-7xl font-bold text-primary mb-8 leading-tight">
            Document Converter
          </h1>
          <p className="text-secondary text-2xl max-w-3xl mx-auto px-6 leading-relaxed font-light">
            Convert documents to PDF, extract text from images, merge PDFs, and more — all in your browser with complete privacy
          </p>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-6 pb-20">
        {!processingState.isProcessing && !processingState.result && !processingState.ocrResult && !processingState.pdfMergerResult && !processingState.videoAudioResult && !processingState.powerPointResult && !processingState.error ? (
          /* Tool Selection */
          <div className="grid lg:grid-cols-2 md:grid-cols-2 sm:grid-cols-1 gap-6">
            {/* PDF Converter */}
            <div className="card p-8 hover:shadow-2xl">
              <div className="text-center mb-6">
                <div className="w-16 h-16 bg-gradient-to-br from-indigo-500 to-purple-600 rounded-3xl mx-auto flex items-center justify-center mb-4 shadow-lg">
                  <svg className="w-8 h-8 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                  </svg>
                </div>
                <h2 className="font-heading text-xl font-semibold text-primary mb-3">PDF Converter</h2>
                <p className="text-secondary text-sm leading-relaxed">
                  Convert Word documents and images to high-quality PDF files while preserving formatting and layout
                </p>
              </div>

              <FileUploader
                onFileSelect={(files) => handleFileSelect(files, 'pdf')}
                disabled={false}
                acceptedTypes={FileValidator.getSupportedMimeTypes().filter(type => 
                  !type.includes('pdf') && !type.includes('video') && !type.includes('powerpoint')
                )}
                maxSize={100 * 1024 * 1024}
              />
            </div>

            {/* PDF Merger */}
            <div className="card p-8 hover:shadow-2xl">
              <div className="text-center mb-6">
                <div className="w-16 h-16 bg-gradient-to-br from-purple-500 to-pink-600 rounded-3xl mx-auto flex items-center justify-center mb-4 shadow-lg">
                  <svg className="w-8 h-8 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 5H7a2 2 0 00-2 2v10a2 2 0 002 2h8a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4" />
                  </svg>
                </div>
                <h2 className="font-heading text-xl font-semibold text-primary mb-3">PDF Merger</h2>
                <p className="text-secondary text-sm leading-relaxed">
                  Combine multiple PDF files into a single document with drag-and-drop reordering
                </p>
              </div>

              <MultipleFileUploader
                onFilesSelect={(files) => handleFileSelect(files, 'pdf-merger')}
                disabled={false}
                acceptedTypes={['application/pdf']}
                maxSize={100 * 1024 * 1024}
                title="Select PDFs"
                description="Drop PDF files here"
                icon={
                  <svg className="w-6 h-6 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 5H7a2 2 0 00-2 2v10a2 2 0 002 2h8a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4" />
                  </svg>
                }
              />
            </div>

            {/* Video to Audio Converter */}
            <div className="card p-8 hover:shadow-2xl">
              <div className="text-center mb-6">
                <div className="w-16 h-16 bg-gradient-to-br from-orange-500 to-red-600 rounded-3xl mx-auto flex items-center justify-center mb-4 shadow-lg">
                  <svg className="w-8 h-8 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M7 4V2a1 1 0 011-1h8a1 1 0 011 1v2m-9 0h10m-10 0a1 1 0 00-1 1v16a1 1 0 001 1h10a1 1 0 001-1V5a1 1 0 00-1-1m-1 4a3 3 0 11-6 0 3 3 0 016 0z" />
                  </svg>
                </div>
                <h2 className="font-heading text-xl font-semibold text-primary mb-3">Video to Audio</h2>
                <p className="text-secondary text-sm leading-relaxed">
                  Feature requires additional server setup - FFmpeg.wasm needs proper CORS configuration
                </p>
              </div>

              <FileUploader
                onFileSelect={(files) => handleFileSelect(files, 'video-audio')}
                disabled={false}
                acceptedTypes={['video/mp4', 'video/avi', 'video/quicktime', 'video/webm']}
                maxSize={100 * 1024 * 1024}
              />
            </div>

            {/* PowerPoint to PDF */}
            <div className="card p-8 hover:shadow-2xl">
              <div className="text-center mb-6">
                <div className="w-16 h-16 bg-gradient-to-br from-red-500 to-pink-600 rounded-3xl mx-auto flex items-center justify-center mb-4 shadow-lg">
                  <svg className="w-8 h-8 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 17V7a2 2 0 012-2h6l2 2h2a2 2 0 012 2v6a2 2 0 01-2 2H11a2 2 0 01-2-2z" />
                  </svg>
                </div>
                <h2 className="font-heading text-xl font-semibold text-primary mb-3">PPT to PDF</h2>
                <p className="text-secondary text-sm leading-relaxed">
                  Convert PowerPoint presentations to PDF documents with preserved slide layout
                </p>
              </div>

              <FileUploader
                onFileSelect={(files) => handleFileSelect(files, 'ppt-pdf')}
                disabled={false}
                acceptedTypes={['application/vnd.ms-powerpoint', 'application/vnd.openxmlformats-officedocument.presentationml.presentation']}
                maxSize={100 * 1024 * 1024}
              />
            </div>

            {/* OCR Text Extractor */}
            <div className="card p-8 hover:shadow-2xl">
              <div className="text-center mb-6">
                <div className="w-16 h-16 bg-gradient-to-br from-emerald-500 to-teal-600 rounded-3xl mx-auto flex items-center justify-center mb-4 shadow-lg">
                  <svg className="w-8 h-8 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
                  </svg>
                </div>
                <h2 className="font-heading text-xl font-semibold text-primary mb-3">OCR Extractor</h2>
                <p className="text-secondary text-sm leading-relaxed">
                  Extract editable text from images using advanced optical character recognition
                </p>
              </div>

              <FileUploader
                onFileSelect={(files) => handleFileSelect(files, 'ocr')}
                disabled={false}
                acceptedTypes={['image/jpeg', 'image/jpg', 'image/png', 'image/gif', 'image/bmp', 'image/tiff']}
                maxSize={100 * 1024 * 1024}
              />
            </div>
          </div>
        ) : (
          /* Processing Section */
          <div className="card p-10 fade-in max-w-3xl mx-auto">
            <div className="space-y-8">
              {/* Current File Info */}
              {processingState.currentFile && (
                <div className="flex items-center gap-4 p-6 rounded-xl border border-indigo-500 bg-indigo-500 bg-opacity-10">
                  <div className="flex-shrink-0">
                    <div className={`w-14 h-14 rounded-xl flex items-center justify-center ${
                      processingState.processingType === 'pdf' ? 'bg-indigo-500' :
                      processingState.processingType === 'pdf-merger' ? 'bg-purple-500' :
                      processingState.processingType === 'video-audio' ? 'bg-orange-500' :
                      'bg-emerald-500'
                    }`}>
                      <svg className="w-7 h-7 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} 
                          d={processingState.processingType === 'pdf-merger' ? 
                            "M9 5H7a2 2 0 00-2 2v10a2 2 0 002 2h8a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4" :
                            processingState.processingType === 'video-audio' ?
                            "M7 4V2a1 1 0 011-1h8a1 1 0 011 1v2m-9 0h10m-10 0a1 1 0 00-1 1v16a1 1 0 001 1h10a1 1 0 001-1V5a1 1 0 00-1-1m-1 4a3 3 0 11-6 0 3 3 0 016 0z" :
                            "M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"
                          } />
                      </svg>
                    </div>
                  </div>
                  <div className="flex-1 min-w-0">
                    {Array.isArray(processingState.currentFile) ? (
                      <div>
                        <p className="text-base font-medium text-primary">
                          {processingState.currentFile.length} PDF files selected
                        </p>
                        <p className="text-sm text-secondary">
                          {(processingState.currentFile.reduce((sum, f) => sum + f.size, 0) / (1024 * 1024)).toFixed(2)} MB • {processingState.processingType?.toUpperCase()}
                        </p>
                      </div>
                    ) : (
                      <div>
                        <p className="text-base font-medium text-primary truncate">
                          {processingState.currentFile.name}
                        </p>
                        <p className="text-sm text-secondary">
                          {(processingState.currentFile.size / (1024 * 1024)).toFixed(2)} MB • {processingState.processingType?.toUpperCase()}
                        </p>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Progress Bar */}
              <ProgressBar
                progress={processingState.progress.percentage}
                stage={processingState.progress.stage}
                animated={processingState.isProcessing}
              />

              {/* Processing Status */}
              <ProcessingStatus
                progress={processingState.progress}
                isProcessing={processingState.isProcessing}
                error={processingState.error}
                result={processingState.result}
                ocrResult={processingState.ocrResult}
                pdfMergerResult={processingState.pdfMergerResult}
                videoAudioResult={processingState.videoAudioResult}
                powerPointResult={processingState.powerPointResult}
                processingType={processingState.processingType}
                onDownloadPdf={downloadPDF}
                onDownloadText={downloadText}
                onDownloadAudio={downloadAudio}
              />

              {/* Action Buttons */}
              <div className="flex gap-6 justify-center pt-6">
                {processingState.error?.recoverable && (
                  <button onClick={handleRetry} className="btn-primary">
                    Retry
                  </button>
                )}
                
                {(processingState.result || processingState.ocrResult || processingState.pdfMergerResult || processingState.videoAudioResult || processingState.powerPointResult || processingState.error) && (
                  <button onClick={handleReset} className="btn-secondary">
                    Convert Another File
                  </button>
                )}
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
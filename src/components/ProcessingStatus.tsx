'use client';

import { ProcessingProgress, ConversionErrorData, ConversionResult, OcrResult, PdfMergerResult, VideoAudioResult, PowerPointResult } from '@/lib/types';

interface ProcessingStatusProps {
  progress: ProcessingProgress;
  isProcessing: boolean;
  error: ConversionErrorData | null;
  result: ConversionResult | null;
  ocrResult: OcrResult | null;
  pdfMergerResult: PdfMergerResult | null;
  videoAudioResult: VideoAudioResult | null;
  powerPointResult: PowerPointResult | null;
  processingType: 'pdf' | 'ocr' | 'pdf-merger' | 'video-audio' | 'ppt-pdf' | null;
  onDownloadPdf?: (pdfData: Uint8Array, fileName: string) => void;
  onDownloadText?: (text: string, fileName: string) => void;
  onDownloadAudio?: (audioData: Uint8Array, fileName: string) => void;
}

export function ProcessingStatus({ 
  progress, 
  isProcessing, 
  error, 
  result, 
  ocrResult, 
  pdfMergerResult,
  videoAudioResult,
  powerPointResult,
  processingType, 
  onDownloadPdf, 
  onDownloadText,
  onDownloadAudio
}: ProcessingStatusProps) {
  const getStatusIcon = () => {
    if (error) {
      return (
        <div className="flex-shrink-0 w-6 h-6 text-red-500">
          <svg fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.732-.833-2.464 0L4.732 18.5c-.77.833.192 2.5 1.732 2.5z" />
          </svg>
        </div>
      );
    }

    if (result?.success || ocrResult?.success || pdfMergerResult?.success || videoAudioResult?.success || powerPointResult?.success) {
      return (
        <div className="flex-shrink-0 w-6 h-6 text-green-500">
          <svg fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
        </div>
      );
    }

    if (isProcessing) {
      return (
        <div className="flex-shrink-0 w-6 h-6 text-blue-500">
          <svg className="animate-spin" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
          </svg>
        </div>
      );
    }

    return (
      <div className="flex-shrink-0 w-6 h-6 text-slate-400">
        <svg fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
        </svg>
      </div>
    );
  };

  const getStatusColor = () => {
    if (error) return 'text-red-600';
    if (result?.success || ocrResult?.success || pdfMergerResult?.success || videoAudioResult?.success || powerPointResult?.success) return 'text-green-600';
    if (isProcessing) return 'text-blue-600';
    return 'text-slate-600';
  };

  const getBackgroundColor = () => {
    if (error) return 'bg-red-50 border-red-200';
    if (result?.success || ocrResult?.success || pdfMergerResult?.success || videoAudioResult?.success || powerPointResult?.success) return 'bg-green-50 border-green-200';
    if (isProcessing) return 'bg-blue-50 border-blue-200';
    return 'bg-slate-50 border-slate-200';
  };

  const formatProcessingTime = (milliseconds: number): string => {
    const seconds = Math.round(milliseconds / 1000);
    if (seconds < 60) return `${seconds}s`;
    const minutes = Math.floor(seconds / 60);
    const remainingSeconds = seconds % 60;
    return `${minutes}m ${remainingSeconds}s`;
  };

  return (
    <div className="card rounded-lg p-4">
      <div className="space-y-3">
        {/* Status Header */}
        <div className="flex items-start gap-3">
          {getStatusIcon()}
          <div className="flex-1 min-w-0">
            <h3 className={`font-medium ${getStatusColor()}`}>
              {progress.message}
            </h3>
            {progress.details && (
              <p className="text-sm text-secondary mt-1">
                {progress.details}
              </p>
            )}
          </div>
        </div>

        {/* Error Details */}
        {error && (
          <div className="space-y-2">
            <div className="status-error p-3 rounded-lg">
              <p className="text-sm font-medium">
                Error Code: {error.code}
              </p>
              {error.details && (
                <p className="text-sm mt-1">
                  {error.details}
                </p>
              )}
            </div>
            
            {error.recoverable && (
              <div className="flex items-center gap-2 text-sm status-warning p-2 rounded">
                <svg className="w-4 h-4 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
                <span>This error might be recoverable. Try again or use a different file.</span>
              </div>
            )}
          </div>
        )}

        {/* PDF Conversion Success */}
        {result?.success && processingType === 'pdf' && (
          <div className="space-y-2">
            <div className="status-success p-3 rounded-lg">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium">
                    PDF conversion completed successfully!
                  </p>
                  <p className="text-sm">
                    File: {result.fileName}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-xs">
                    Processing time: {formatProcessingTime(result.processingTime)}
                  </p>
                </div>
              </div>
            </div>

            <div className="flex gap-3">
              <button
                onClick={() => onDownloadPdf?.(result.pdfData!, result.fileName)}
                className="btn-primary flex items-center gap-2"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                </svg>
                Download PDF
              </button>
            </div>
          </div>
        )}

        {/* OCR Extraction Success */}
        {ocrResult?.success && processingType === 'ocr' && (
          <div className="space-y-2">
            <div className="status-success p-3 rounded-lg">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium">
                    Text extraction completed successfully!
                  </p>
                  <p className="text-sm">
                    File: {ocrResult.fileName}
                  </p>
                  <p className="text-xs text-secondary mt-1">
                    OCR Confidence: {Math.round(ocrResult.confidence || 0)}%
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-xs">
                    Processing time: {formatProcessingTime(ocrResult.processingTime)}
                  </p>
                </div>
              </div>
            </div>

            <div className="flex gap-3">
              <button
                onClick={() => onDownloadText?.(ocrResult.extractedText!, ocrResult.fileName)}
                className="btn-primary flex items-center gap-2"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 10v6m0 0l-3-3m3 3l3-3M3 17V7a2 2 0 012-2h6l2 2h6a2 2 0 012 2v8a2 2 0 01-2 2H5a2 2 0 01-2-2z" />
                </svg>
                Download Text
              </button>
            </div>

            {/* Show extracted text preview */}
            {ocrResult.extractedText && (
              <div className="mt-3 p-3 bg-black bg-opacity-20 rounded border border-green-500">
                <p className="text-xs text-green-400 font-medium mb-2">📄 Extracted Text Preview:</p>
                <div className="text-xs text-secondary max-h-24 overflow-y-auto">
                  <pre className="whitespace-pre-wrap">{ocrResult.extractedText.substring(0, 300)}
                  {ocrResult.extractedText.length > 300 && '...'}</pre>
                </div>
              </div>
            )}
          </div>
        )}

        {/* PDF Merger Success */}
        {pdfMergerResult?.success && processingType === 'pdf-merger' && (
          <div className="space-y-2">
            <div className="status-success p-3 rounded-lg">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium">
                    PDF merger completed successfully!
                  </p>
                  <p className="text-sm">
                    File: {pdfMergerResult.fileName}
                  </p>
                  <p className="text-xs text-secondary mt-1">
                    Files merged: {pdfMergerResult.filesProcessed}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-xs">
                    Processing time: {formatProcessingTime(pdfMergerResult.processingTime)}
                  </p>
                </div>
              </div>
            </div>

            <div className="flex gap-3">
              <button
                onClick={() => onDownloadPdf?.(pdfMergerResult.pdfData!, pdfMergerResult.fileName)}
                className="btn-primary flex items-center gap-2"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                </svg>
                Download Merged PDF
              </button>
            </div>
          </div>
        )}

        {/* Video to Audio Success */}
        {videoAudioResult?.success && processingType === 'video-audio' && (
          <div className="space-y-2">
            <div className="status-success p-3 rounded-lg">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium">
                    Video to audio conversion completed successfully!
                  </p>
                  <p className="text-sm">
                    File: {videoAudioResult.fileName}
                  </p>
                  {videoAudioResult.duration && (
                    <p className="text-xs text-secondary mt-1">
                      Duration: {Math.round(videoAudioResult.duration)}s
                    </p>
                  )}
                </div>
                <div className="text-right">
                  <p className="text-xs">
                    Processing time: {formatProcessingTime(videoAudioResult.processingTime)}
                  </p>
                </div>
              </div>
            </div>

            <div className="flex gap-3">
              <button
                onClick={() => onDownloadAudio?.(videoAudioResult.audioData!, videoAudioResult.fileName)}
                className="btn-primary flex items-center gap-2"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 4V2a1 1 0 011-1h8a1 1 0 011 1v2m-9 0h10m-10 0a1 1 0 00-1 1v16a1 1 0 001 1h10a1 1 0 001-1V5a1 1 0 00-1-1m-1 4a3 3 0 11-6 0 3 3 0 016 0z" />
                </svg>
                Download Audio (MP3)
              </button>
            </div>
          </div>
        )}

        {/* PowerPoint to PDF Success */}
        {powerPointResult?.success && processingType === 'ppt-pdf' && (
          <div className="space-y-2">
            <div className="status-success p-3 rounded-lg">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium">
                    PowerPoint to PDF conversion completed successfully!
                  </p>
                  <p className="text-sm">
                    File: {powerPointResult.fileName}
                  </p>
                  <p className="text-xs text-secondary mt-1">
                    Slides processed: {powerPointResult.slidesProcessed}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-xs">
                    Processing time: {formatProcessingTime(powerPointResult.processingTime)}
                  </p>
                </div>
              </div>
            </div>

            <div className="flex gap-3">
              <button
                onClick={() => onDownloadPdf?.(powerPointResult.pdfData!, powerPointResult.fileName)}
                className="btn-primary flex items-center gap-2"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                </svg>
                Download PDF
              </button>
            </div>
          </div>
        )}

        {/* Processing Details */}
        {isProcessing && (
          <div className="space-y-2">
            <div className="flex items-center gap-2 text-sm status-info p-2 rounded">
              <div className="w-4 h-4 flex-shrink-0">
                <div className="spinner"></div>
              </div>
              <span>Processing in progress... Please do not close this tab.</span>
            </div>

            {/* Stage-specific tips */}
            <div className="text-xs text-secondary space-y-1">
              {progress.stage === 'processing' && processingType === 'pdf' && (
                <div className="p-2 bg-black bg-opacity-20 rounded border border-purple-500">
                  <p className="font-medium text-purple-400">💡 PDF Conversion Tips:</p>
                  <ul className="mt-1 space-y-0.5 list-disc list-inside text-secondary">
                    <li>Converting images to PDF is fast (5-15 seconds)</li>
                    <li>Word documents preserve formatting and layout</li>
                    <li>All processing happens in your browser for privacy</li>
                  </ul>
                </div>
              )}
              {progress.stage === 'processing' && processingType === 'ocr' && (
                <div className="p-2 bg-black bg-opacity-20 rounded border border-green-500">
                  <p className="font-medium text-green-400">💡 OCR Processing Tips:</p>
                  <ul className="mt-1 space-y-0.5 list-disc list-inside text-secondary">
                    <li>OCR text extraction takes 30-120 seconds</li>
                    <li>Clear, high-contrast images give better results</li>
                    <li>Text confidence score will be shown when complete</li>
                  </ul>
                </div>
              )}
              {progress.stage === 'processing' && processingType === 'pdf-merger' && (
                <div className="p-2 bg-black bg-opacity-20 rounded border border-purple-500">
                  <p className="font-medium text-purple-400">💡 PDF Merger Tips:</p>
                  <ul className="mt-1 space-y-0.5 list-disc list-inside text-secondary">
                    <li>Merging multiple PDFs typically takes 10-30 seconds</li>
                    <li>Files are merged in the order you selected</li>
                    <li>All content and formatting is preserved</li>
                  </ul>
                </div>
              )}
              {progress.stage === 'processing' && processingType === 'video-audio' && (
                <div className="p-2 bg-black bg-opacity-20 rounded border border-orange-500">
                  <p className="font-medium text-orange-400">💡 Video to Audio Tips:</p>
                  <ul className="mt-1 space-y-0.5 list-disc list-inside text-secondary">
                    <li>Video conversion may take 1-5 minutes depending on file size</li>
                    <li>Original audio quality is preserved in MP3 format</li>
                    <li>First run downloads FFmpeg (~31MB) for processing</li>
                  </ul>
                </div>
              )}
              {progress.stage === 'processing' && processingType === 'ppt-pdf' && (
                <div className="p-2 bg-black bg-opacity-20 rounded border border-red-500">
                  <p className="font-medium text-red-400">💡 PowerPoint to PDF Tips:</p>
                  <ul className="mt-1 space-y-0.5 list-disc list-inside text-secondary">
                    <li>PPT conversion typically takes 10-30 seconds</li>
                    <li>Text content and basic formatting are preserved</li>
                    <li>Each slide becomes a separate PDF page</li>
                  </ul>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Performance Stats (for debugging) */}
        {(result || ocrResult || pdfMergerResult || videoAudioResult || error) && process.env.NODE_ENV === 'development' && (
          <details className="text-xs text-muted">
            <summary className="cursor-pointer hover:text-secondary">Debug Information</summary>
            <div className="mt-2 p-2 bg-black bg-opacity-30 rounded font-mono text-xs border border-gray-600">
              <pre>{JSON.stringify({ progress, error, result, ocrResult, pdfMergerResult, videoAudioResult, processingType }, null, 2)}</pre>
            </div>
          </details>
        )}
      </div>
    </div>
  );
}
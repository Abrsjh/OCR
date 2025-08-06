// Video to Audio Converter Web Worker
// Uses FFmpeg.wasm to convert video files to audio

// Note: FFmpeg.wasm requires local installation and proper setup
// External CDN imports are not reliable in web workers due to CORS restrictions

let isProcessing = false;

self.onmessage = async function(e) {
  const { type, file, options } = e.data;

  if (type === 'CONVERT_VIDEO' && !isProcessing) {
    isProcessing = true;
    
    // For now, show a more user-friendly message about FFmpeg requirement
    self.postMessage({
      type: 'ERROR',
      error: {
        code: 'FFMPEG_NOT_CONFIGURED',
        message: 'Video conversion requires additional setup',
        details: 'Video to audio conversion requires FFmpeg.wasm to be properly configured. This feature is currently in development and requires a local server setup with proper CORS configuration to load FFmpeg libraries.',
        recoverable: false
      }
    });
    isProcessing = false;
    return;
  } else if (type === 'TERMINATE') {
    self.close();
  }
};

// Handle worker errors
self.onerror = function(error) {
  self.postMessage({
    type: 'ERROR',
    error: {
      code: 'WORKER_ERROR',
      message: 'Video worker failed',
      details: `Video worker runtime error: ${error.message || 'Unknown error'}`,
      recoverable: false,
    }
  });
};
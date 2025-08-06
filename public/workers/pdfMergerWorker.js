// PDF Merger Web Worker
// This worker handles PDF merging operations to prevent UI blocking

importScripts('https://cdn.jsdelivr.net/npm/pdf-lib@1.17.1/dist/pdf-lib.min.js');

let isProcessing = false;

self.onmessage = async function(e) {
  const { type, data, id } = e.data;

  if (type === 'MERGE_PDFS' && !isProcessing) {
    isProcessing = true;
    
    try {
      await mergePdfs(data, id);
    } catch (error) {
      self.postMessage({
        type: 'ERROR',
        id,
        error: {
          code: 'WORKER_ERROR',
          message: 'PDF merger worker failed',
          details: error.message || 'Unknown error',
          recoverable: true
        }
      });
    } finally {
      isProcessing = false;
    }
  } else if (type === 'TERMINATE') {
    self.close();
  }
};

async function mergePdfs(data, requestId) {
  const { files, options } = data;
  
  try {
    // Send progress update
    self.postMessage({
      type: 'PROGRESS',
      id: requestId,
      progress: {
        stage: 'processing',
        percentage: 10,
        message: 'Starting PDF merger...',
      }
    });

    // Create a new PDF document for merging
    const mergedPdf = await PDFLib.PDFDocument.create();
    let processedFiles = 0;

    // Process each PDF file
    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      const progress = 10 + ((i / files.length) * 75);
      
      // Send progress update
      self.postMessage({
        type: 'PROGRESS',
        id: requestId,
        progress: {
          stage: 'processing',
          percentage: progress,
          message: `Processing ${file.name} (${i + 1}/${files.length})`,
        }
      });

      try {
        // Convert File to ArrayBuffer
        const pdfBytes = await file.arrayBuffer();
        const sourcePdf = await PDFLib.PDFDocument.load(pdfBytes);
        
        // Get all page indices
        const pageIndices = sourcePdf.getPageIndices();
        
        if (pageIndices.length === 0) {
          console.warn(`PDF file ${file.name} has no pages, skipping...`);
          continue;
        }

        // Copy all pages from source PDF
        const copiedPages = await mergedPdf.copyPages(sourcePdf, pageIndices);
        
        // Add copied pages to merged PDF
        copiedPages.forEach(page => mergedPdf.addPage(page));
        
        processedFiles++;
        
        // Update progress for this file
        const fileProgress = 10 + (((i + 1) / files.length) * 75);
        self.postMessage({
          type: 'PROGRESS',
          id: requestId,
          progress: {
            stage: 'processing',
            percentage: fileProgress,
            message: `Merged ${file.name} (${processedFiles} of ${files.length} files)`,
          }
        });

      } catch (error) {
        throw new Error(`Failed to process PDF file ${file.name}: ${error.message}`);
      }
    }

    if (processedFiles === 0) {
      throw new Error('No valid PDF files were found to merge');
    }

    // Send generation progress
    self.postMessage({
      type: 'PROGRESS',
      id: requestId,
      progress: {
        stage: 'generation',
        percentage: 85,
        message: 'Generating merged PDF...',
      }
    });

    // Add metadata to merged PDF
    const timestamp = new Date().toISOString();
    mergedPdf.setTitle(`Merged PDF - ${timestamp}`);
    mergedPdf.setAuthor('PDF Converter - Merger Tool');
    mergedPdf.setSubject(`Merged from ${processedFiles} PDF files`);
    mergedPdf.setCreator('Everything-to-PDF Converter');
    mergedPdf.setProducer('PDF-lib Merger');
    mergedPdf.setCreationDate(new Date());
    mergedPdf.setModificationDate(new Date());

    // Generate final PDF bytes
    const mergedPdfBytes = await mergedPdf.save();

    // Send completion progress
    self.postMessage({
      type: 'PROGRESS',
      id: requestId,
      progress: {
        stage: 'generation',
        percentage: 95,
        message: 'Finalizing merged PDF...',
      }
    });

    // Send result
    self.postMessage({
      type: 'RESULT',
      id: requestId,
      result: {
        success: true,
        pdfData: mergedPdfBytes,
        filesProcessed: processedFiles,
      }
    });

  } catch (error) {
    self.postMessage({
      type: 'ERROR',
      id: requestId,
      error: {
        code: 'PDF_MERGER_FAILED',
        message: 'Failed to merge PDF files',
        details: error.message || 'Unknown error occurred',
        recoverable: true,
      }
    });
  }
}

// Handle worker errors
self.onerror = function(error) {
  self.postMessage({
    type: 'ERROR',
    error: {
      code: 'WORKER_RUNTIME_ERROR',
      message: 'PDF merger worker runtime error',
      details: error.message || 'Unknown runtime error',
      recoverable: false,
    }
  });
};
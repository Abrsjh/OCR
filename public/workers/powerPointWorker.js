// PowerPoint to PDF Converter Web Worker
// Uses JSZip to parse PPTX files and pdf-lib to generate PDFs

// Import JSZip and pdf-lib
importScripts('https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js');
importScripts('https://unpkg.com/pdf-lib@1.17.1/dist/pdf-lib.min.js');

let isProcessing = false;

self.onmessage = async function(e) {
  const { type, file, options } = e.data;

  if (type === 'CONVERT_POWERPOINT' && !isProcessing) {
    isProcessing = true;
    
    try {
      await convertPowerPointToPDF(file, options);
    } catch (error) {
      self.postMessage({
        type: 'ERROR',
        error: {
          code: 'POWERPOINT_CONVERSION_FAILED',
          message: 'PowerPoint to PDF conversion failed',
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

async function convertPowerPointToPDF(file, options) {
  try {
    // Send progress update
    self.postMessage({
      type: 'PROGRESS',
      data: {
        progress: {
          stage: 'processing',
          percentage: 10,
          message: 'Loading PowerPoint file...',
        }
      }
    });

    // Check if JSZip is available
    if (!self.JSZip) {
      throw new Error('JSZip library is not available');
    }

    if (!self.PDFLib) {
      throw new Error('pdf-lib library is not available');
    }

    self.postMessage({
      type: 'PROGRESS',
      data: {
        progress: {
          stage: 'processing',
          percentage: 20,
          message: 'Parsing PowerPoint structure...',
        }
      }
    });

    // Load the PPTX file as a ZIP archive
    const zip = new JSZip();
    const zipData = await zip.loadAsync(file);
    
    self.postMessage({
      type: 'PROGRESS',
      data: {
        progress: {
          stage: 'processing',
          percentage: 30,
          message: 'Extracting slides...',
        }
      }
    });
    
    // Get slide files from the ZIP archive
    const slideFiles = Object.keys(zipData.files)
      .filter(filename => 
        filename.startsWith('ppt/slides/slide') && 
        filename.endsWith('.xml')
      )
      .sort((a, b) => {
        // Sort slides by number
        const aNum = parseInt(a.match(/slide(\d+)\.xml/)?.[1] || '0');
        const bNum = parseInt(b.match(/slide(\d+)\.xml/)?.[1] || '0');
        return aNum - bNum;
      });

    if (slideFiles.length === 0) {
      throw new Error('No slides found in PowerPoint file');
    }

    self.postMessage({
      type: 'PROGRESS',
      data: {
        progress: {
          stage: 'processing',
          percentage: 40,
          message: `Processing ${slideFiles.length} slides...`,
        }
      }
    });

    // Create PDF document
    const pdfDoc = await PDFLib.PDFDocument.create();
    const font = await pdfDoc.embedFont(PDFLib.StandardFonts.Helvetica);
    const boldFont = await pdfDoc.embedFont(PDFLib.StandardFonts.HelveticaBold);
    
    // Process each slide
    let processedSlides = 0;
    for (let i = 0; i < slideFiles.length; i++) {
      const slideFile = slideFiles[i];
      const slideNumber = i + 1;
      
      try {
        const slideContent = await zipData.files[slideFile].async('string');
        
        // Extract text content from XML
        const slideData = extractSlideContent(slideContent, slideNumber);
        
        // Create PDF page for this slide
        const page = pdfDoc.addPage([720, 540]); // Standard slide dimensions (10x7.5 inches at 72 DPI)
        const { width, height } = page.getSize();
        
        let yPosition = height - 80;
        
        // Add slide title
        if (slideData.title) {
          page.drawText(slideData.title, {
            x: 50,
            y: yPosition,
            size: 24,
            font: boldFont,
            color: PDFLib.rgb(0, 0, 0),
          });
          yPosition -= 50;
        }
        
        // Add slide content
        if (slideData.content.length > 0) {
          for (const text of slideData.content) {
            if (yPosition > 50 && text.length > 0) {
              // Wrap long lines to fit page width
              const maxCharsPerLine = 80;
              const lines = wrapText(text, maxCharsPerLine);
              
              for (const line of lines) {
                if (yPosition > 50) {
                  page.drawText(line, {
                    x: 50,
                    y: yPosition,
                    size: 16,
                    font: font,
                    color: PDFLib.rgb(0.2, 0.2, 0.2),
                  });
                  yPosition -= 25;
                }
              }
            }
          }
        }
        
        // Add slide number
        page.drawText(`Slide ${slideNumber} of ${slideFiles.length}`, {
          x: width - 150,
          y: 30,
          size: 12,
          font: font,
          color: PDFLib.rgb(0.7, 0.7, 0.7),
        });
        
        processedSlides++;
        
        // Update progress
        const progress = 40 + (processedSlides / slideFiles.length) * 40;
        self.postMessage({
          type: 'PROGRESS',
          data: {
            progress: {
              stage: 'processing',
              percentage: progress,
              message: `Processed slide ${slideNumber} of ${slideFiles.length}...`,
            }
          }
        });
        
      } catch (slideError) {
        console.warn(`Failed to process slide ${slideNumber}:`, slideError);
        
        // Create a placeholder slide for failed parsing
        const page = pdfDoc.addPage([720, 540]);
        const { width, height } = page.getSize();
        
        page.drawText(`Slide ${slideNumber}`, {
          x: 50,
          y: height - 80,
          size: 24,
          font: boldFont,
          color: PDFLib.rgb(0, 0, 0),
        });
        
        page.drawText('Failed to parse slide content', {
          x: 50,
          y: height - 130,
          size: 16,
          font: font,
          color: PDFLib.rgb(0.5, 0.5, 0.5),
        });
        
        page.drawText(`Slide ${slideNumber} of ${slideFiles.length}`, {
          x: width - 150,
          y: 30,
          size: 12,
          font: font,
          color: PDFLib.rgb(0.7, 0.7, 0.7),
        });
        
        processedSlides++;
      }
    }

    self.postMessage({
      type: 'PROGRESS',
      data: {
        progress: {
          stage: 'generation',
          percentage: 85,
          message: 'Generating PDF...',
        }
      }
    });

    // Add metadata
    pdfDoc.setTitle(`${file.name.replace(/\.(pptx?|PPTX?)$/i, '')} - Converted to PDF`);
    pdfDoc.setAuthor('PowerPoint to PDF Converter');
    pdfDoc.setCreator('Everything-to-PDF Converter');
    pdfDoc.setProducer('PDF-lib PowerPoint Converter');
    pdfDoc.setCreationDate(new Date());

    const pdfBytes = await pdfDoc.save();
    
    self.postMessage({
      type: 'PROGRESS',
      data: {
        progress: {
          stage: 'generation',
          percentage: 95,
          message: 'Finalizing PDF...',
        }
      }
    });

    // Send success result
    self.postMessage({
      type: 'SUCCESS',
      data: {
        pdfData: new Uint8Array(pdfBytes),
        slidesProcessed: processedSlides,
      }
    });

  } catch (error) {
    console.error('PowerPoint conversion error:', error);
    throw error;
  }
}

function extractSlideContent(slideXml, slideNumber) {
  try {
    // Extract text from <a:t> tags (text runs)
    const textMatches = slideXml.match(/<a:t>([^<]+)<\/a:t>/g);
    const allTexts = textMatches ? 
      textMatches.map(match => match.replace(/<\/?a:t>/g, '').trim()) : [];
    
    // Filter out empty texts
    const filteredTexts = allTexts.filter(text => text.length > 0);
    
    if (filteredTexts.length === 0) {
      return {
        title: `Slide ${slideNumber}`,
        content: ['No text content found'],
      };
    }
    
    // First text is usually the title, rest is content
    const title = filteredTexts[0] || `Slide ${slideNumber}`;
    const content = filteredTexts.length > 1 ? filteredTexts.slice(1) : [];
    
    return {
      title,
      content,
    };
    
  } catch (error) {
    return {
      title: `Slide ${slideNumber}`,
      content: ['Failed to extract text content'],
    };
  }
}

function wrapText(text, maxCharsPerLine) {
  if (text.length <= maxCharsPerLine) {
    return [text];
  }
  
  const words = text.split(' ');
  const lines = [];
  let currentLine = '';
  
  for (const word of words) {
    if ((currentLine + ' ' + word).length <= maxCharsPerLine) {
      currentLine = currentLine ? currentLine + ' ' + word : word;
    } else {
      if (currentLine) {
        lines.push(currentLine);
        currentLine = word;
      } else {
        // Word is longer than max line length, just add it
        lines.push(word);
      }
    }
  }
  
  if (currentLine) {
    lines.push(currentLine);
  }
  
  return lines;
}

// Handle worker errors
self.onerror = function(error) {
  self.postMessage({
    type: 'ERROR',
    error: {
      code: 'WORKER_RUNTIME_ERROR',
      message: 'PowerPoint worker runtime error',
      details: error.message || 'Unknown runtime error',
      recoverable: false,
    }
  });
};
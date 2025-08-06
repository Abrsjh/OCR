import type { Metadata } from 'next';
import { Poppins, Playfair_Display } from 'next/font/google';
import './globals.css';

const poppins = Poppins({ 
  subsets: ['latin'],
  weight: ['300', '400', '500', '600', '700']
});

const playfair = Playfair_Display({ 
  subsets: ['latin'],
  weight: ['400', '500', '600', '700']
});

export const metadata: Metadata = {
  title: 'PDF Converter - Document Processing Tools',
  description: 'Convert documents to PDF or extract text with OCR. Beautiful, secure, browser-based processing.',
  keywords: ['PDF converter', 'Word to PDF', 'Image to PDF', 'OCR', 'document conversion'],
  authors: [{ name: 'PDF Converter Team' }],
  viewport: 'width=device-width, initial-scale=1',
  themeColor: '#2563eb',
  robots: 'index, follow',
  openGraph: {
    title: 'PDF Converter - Document Processing Tools',
    description: 'Convert documents to PDF or extract text with OCR. Beautiful, secure, browser-based processing.',
    type: 'website',
    locale: 'en_US',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'PDF Converter - Document Processing Tools',
    description: 'Convert documents to PDF or extract text with OCR. Beautiful, secure, browser-based processing.',
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className="h-full">
      <head>
        <link rel="icon" href="/favicon.ico" />
      </head>
      <body className={`${poppins.className} h-full antialiased`}>
        <div id="root" className="min-h-full" style={{'--font-heading': playfair.style.fontFamily} as React.CSSProperties}>
          {children}
        </div>
      </body>
    </html>
  );
}
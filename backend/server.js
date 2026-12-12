import express from 'express';
import path from 'path';
import { fileURLToPath, pathToFileURL } from 'url';
import os from 'node:os';
import cors from 'cors';
import helmet from 'helmet';
import compression from 'compression';
import rateLimit from 'express-rate-limit';
import multer from 'multer';
import { v4 as uuidv4 } from 'uuid';
import { execFile } from 'child_process';
import util from 'util';
import fs from 'fs';
import dotenv from 'dotenv';
import { PDFDocument } from 'pdf-lib';
import { marked } from 'marked';
import { getFileHash, getFileHashStream, encryptPassword, decryptPassword, hashUserPassword, verifyUserPassword } from './cryptoHelper.js';

// Load environment variables for local development
dotenv.config();

// Helper to sanitize filenames for HTTP headers to prevent CRLF injection
function sanitizeFilename(filename) {
  return filename.replace(/[^a-zA-Z0-9_.-]/g, '_');
}

// Global exception and promise rejection handlers to prevent crashes
process.on('uncaughtException', (err) => {
  console.error('CRITICAL: Uncaught Exception:', err.stack || err);
});

process.on('unhandledRejection', (reason, promise) => {
  console.error('CRITICAL: Unhandled Rejection at:', promise, 'reason:', reason);
});

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const execFilePromise = util.promisify(execFile);
const qpdfPath =
  process.platform === "win32"
    ? path.join(
        __dirname,
        "bin",
        "qpdf-12.3.2-msvc64",
        "bin",
        "qpdf.exe"
      )
    : "qpdf";

function getSofficePath() {
  if (process.platform === 'win32') {
    const commonPaths = [
      'C:\\Program Files\\LibreOffice\\program\\soffice.exe',
      'C:\\Program Files (x86)\\LibreOffice\\program\\soffice.exe',
      'C:\\Program Files\\LibreOffice 7\\program\\soffice.exe',
      'C:\\Program Files\\LibreOffice 24\\program\\soffice.exe',
      path.join(process.env.LOCALAPPDATA || '', 'Programs', 'LibreOffice', 'program', 'soffice.exe')
    ];
    for (const p of commonPaths) {
      if (fs.existsSync(p)) return p;
    }
    return 'soffice';
  }
  return 'soffice';
}

const sofficePath = getSofficePath();

// Conversion Helper for Images (JPG, JPEG, PNG)
async function convertImageToPDF(inputPath, outputPath, ext) {
  const pdfDoc = await PDFDocument.create();
  const imgBytes = fs.readFileSync(inputPath);
  let image;
  if (ext === '.png') {
    image = await pdfDoc.embedPng(imgBytes);
  } else {
    image = await pdfDoc.embedJpg(imgBytes);
  }
  
  const page = pdfDoc.addPage([image.width, image.height]);
  page.drawImage(image, {
    x: 0,
    y: 0,
    width: image.width,
    height: image.height,
  });

  const pdfBytes = await pdfDoc.save();
  fs.writeFileSync(outputPath, pdfBytes);
}

// Conversion Helper for Plain Text (.txt)
async function convertTextToPDF(inputPath, outputPath) {
  const text = fs.readFileSync(inputPath, 'utf-8');
  const pdfDoc = await PDFDocument.create();
  const pageMargin = 50;
  const fontSize = 12;
  const lineHeight = 16;
  const pageWidth = 595.28; // A4 width
  const pageHeight = 841.89; // A4 height
  const printableWidth = pageWidth - pageMargin * 2;

  const lines = text.split(/\r?\n/);
  let currentPage = pdfDoc.addPage([pageWidth, pageHeight]);
  let currentY = pageHeight - pageMargin;

  for (let line of lines) {
    const maxCharsPerLine = Math.floor(printableWidth / 6.8);
    const subLines = line.match(new RegExp(`.{1,${maxCharsPerLine}}`, 'g')) || [''];

    for (let subLine of subLines) {
      if (currentY - lineHeight < pageMargin) {
        currentPage = pdfDoc.addPage([pageWidth, pageHeight]);
        currentY = pageHeight - pageMargin;
      }
      currentPage.drawText(subLine, {
        x: pageMargin,
        y: currentY - fontSize,
        size: fontSize,
      });
      currentY -= lineHeight;
    }
  }

  const pdfBytes = await pdfDoc.save();
  fs.writeFileSync(outputPath, pdfBytes);
}

// High-Fidelity Remote LibreOffice DOCX Rendering Service Fallback
async function convertDocxViaRemoteService(inputPath, outputPath) {
  const remoteServiceUrl = process.env.GOTENBERG_URL || process.env.DOCX_CONVERTER_API_URL;
  if (!remoteServiceUrl) {
    throw new Error('High-fidelity DOCX rendering requires local LibreOffice Writer or a remote LibreOffice rendering service (set GOTENBERG_URL).');
  }

  const formData = new FormData();
  const fileBuffer = fs.readFileSync(inputPath);
  const blob = new Blob([fileBuffer], { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' });
  formData.append('files', blob, path.basename(inputPath));

  const response = await fetch(`${remoteServiceUrl}/forms/libreoffice/convert`, {
    method: 'POST',
    body: formData
  });

  if (!response.ok) {
    throw new Error(`Remote DOCX rendering service error (${response.status}): ${response.statusText}`);
  }

  const arrayBuffer = await response.arrayBuffer();
  fs.writeFileSync(outputPath, Buffer.from(arrayBuffer));
}

// Conversion Helper for Markdown (.md)
async function convertMarkdownToHTMLFile(inputPath) {
  const mdContent = fs.readFileSync(inputPath, 'utf-8');
  const htmlBody = await marked.parse(mdContent);
  const fullHtml = `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <style>
    body { font-family: sans-serif; padding: 40px; line-height: 1.6; color: #111; max-width: 800px; margin: 0 auto; }
    h1, h2, h3, h4 { margin-top: 1.5em; margin-bottom: 0.5em; border-bottom: 1px solid #eaeaea; padding-bottom: 0.3em; }
    code { background: #f4f4f4; padding: 2px 5px; border-radius: 3px; font-family: monospace; }
    pre { background: #f4f4f4; padding: 15px; border-radius: 5px; overflow-x: auto; }
    blockquote { border-left: 4px solid #ddd; margin: 0; padding-left: 15px; color: #666; }
    table { border-collapse: collapse; width: 100%; margin: 1em 0; }
    th, td { border: 1px solid #ddd; padding: 8px 12px; text-align: left; }
    th { background: #f8f9fa; }
  </style>
</head>
<body>
  ${htmlBody}
</body>
</html>`;
  const tempHtmlPath = inputPath + '.html';
  fs.writeFileSync(tempHtmlPath, fullHtml, 'utf-8');
  return tempHtmlPath;
}

const app = express();
const PORT = process.env.PORT || 3000;

// High-Performance Compression & Security Headers
app.use(compression());
app.use(helmet({
  contentSecurityPolicy: false, // Allows cross-origin static frontend assets
  crossOriginEmbedderPolicy: false,
}));

// CORS Configuration
app.use(cors());
app.use(express.json());

// Rate Limiting Protection
const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 100, // Limit each IP to 100 API requests per window
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many requests from this IP, please try again in 15 minutes.' }
});

const uploadLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 30, // Limit each IP to 30 file uploads per 15 minutes
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Upload limit exceeded. Please wait a few minutes before trying again.' }
});

app.use('/api/', apiLimiter);

// Healthcheck & Pre-Warm endpoint to wake up cold-started cloud instances instantly
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', timestamp: Date.now() });
});

// Setup storage folders
const uploadsDir = path.join(__dirname, 'uploads');
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir);
}

// Clear any leftover uploads on startup
try {
  fs.readdirSync(uploadsDir).forEach(file => {
    fs.unlinkSync(path.join(uploadsDir, file));
  });
  console.log('Cleared uploads directory on startup.');
} catch (err) {
  console.error('Error clearing uploads directory:', err);
}

const upload = multer({ 
  dest: uploadsDir,
  limits: { fileSize: 100 * 1024 * 1024 } // Strict 100MB file limit
});
const filesDb = new Map(); // fileId -> { path, originalname, uploadTime, encrypted, pdfHash }

// ---------------------------------
// 3. CORE UPLOAD & PROCESSING ENDPOINTS
// ---------------------------------

// API 1: Upload endpoint
app.post('/api/upload', uploadLimiter, upload.single('file'), async (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: 'No file uploaded.' });
  }

  const fileId = uuidv4();
  const filePath = req.file.path;
  const originalName = req.file.originalname;

  try {
    // Ultra-fast 5-byte header check (does not load 100MB into memory)
    const fd = fs.openSync(filePath, 'r');
    const headerBuf = Buffer.alloc(5);
    fs.readSync(fd, headerBuf, 0, 5, 0);
    fs.closeSync(fd);

    if (headerBuf.toString('utf-8') !== '%PDF-') {
      try { fs.unlinkSync(filePath); } catch (e) {}
      return res.status(400).json({ error: 'Invalid file content. Uploaded file is not a valid PDF document.' });
    }

    const [fileHash, encrypted] = await Promise.all([
      getFileHashStream(filePath),
      (async () => {
        try {
          // Inspect encryption while the hash stream reads the same file.
          const { stdout } = await execFilePromise(qpdfPath, ['--show-encryption', '--', filePath]);
          return !stdout.includes('File is not encrypted');
        } catch (err) {
          const isEncrypted = err.code === 3 || err.message.includes('password') || err.message.includes('encrypted');
          if (isEncrypted) {
            return true;
          }
          throw err;
        }
      })()
    ]);

    let autoDecrypted = false;

    let actuallyLocked = encrypted;

    if (encrypted) {
      const tempDecryptedPath = filePath + '.decrypted';
      try {
        // Try decrypting with empty password (works for restricted/owner-password-only PDFs)
        await execFilePromise(qpdfPath, ['--decrypt', '--password=', '--', filePath, tempDecryptedPath]);
        fs.renameSync(tempDecryptedPath, filePath);
        actuallyLocked = false;
        autoDecrypted = true;
        console.log(`Auto-unlocked restricted PDF (ID: ${fileId}) on upload.`);
      } catch (decryptErr) {
        actuallyLocked = true;
        if (fs.existsSync(tempDecryptedPath)) {
          try { fs.unlinkSync(tempDecryptedPath); } catch (e) {}
        }
      }
    }

    filesDb.set(fileId, {
      path: filePath,
      originalname: originalName,
      uploadTime: Date.now(),
      encrypted: actuallyLocked,
      pdfHash: fileHash
    });

    res.json({
      id: fileId,
      encrypted: actuallyLocked,
      autoDecrypted: autoDecrypted,
      pdfHash: fileHash
    });
  } catch (err) {
    console.error('Error processing uploaded file:', err);
    if (fs.existsSync(filePath)) {
      try { fs.unlinkSync(filePath); } catch (e) {}
    }
    res.status(500).json({ error: 'Failed to parse file metrics.' });
  }
});

// API 2: Decrypt / Unlock endpoint
app.post('/api/unlock', async (req, res) => {
  const { id, password } = req.body;

  if (!id) {
    return res.status(400).json({ error: 'Missing document identity parameters.' });
  }

  const fileMeta = filesDb.get(id);
  if (!fileMeta) {
    return res.status(404).json({ error: 'Document expired or not found. Please upload again.' });
  }

  let decryptPass = password || '';
  const tempOutputPath = fileMeta.path + '.unlocked';

  try {
    const encrypted = fileMeta.encrypted;

    if (encrypted) {
      // Perform decryption with provided password
      await execFilePromise(qpdfPath, [
        '--decrypt',
        '--password=' + decryptPass,
        '--',
        fileMeta.path,
        tempOutputPath
      ]);
    } else {
      // Copy directly
      fs.copyFileSync(fileMeta.path, tempOutputPath);
    }

    // Stream binary PDF directly to browser (0ms RAM buffer wait)
    const safeBaseName = sanitizeFilename(fileMeta.originalname.replace(/\.pdf$/i, ''));
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${safeBaseName}_unlocked.pdf"`);
    
    const readStream = fs.createReadStream(tempOutputPath);
    readStream.pipe(res);
    readStream.on('end', () => {
      try { fs.unlinkSync(tempOutputPath); } catch (e) {}
    });
    readStream.on('error', () => {
      try { fs.unlinkSync(tempOutputPath); } catch (e) {}
    });
  } catch (err) {
    console.error('PDF decryption error:', err);
    if (fs.existsSync(tempOutputPath)) {
      try { fs.unlinkSync(tempOutputPath); } catch (e) {}
    }
    
    res.status(401).json({ error: 'Incorrect password' });
  }
});

// API 3: Encrypt / Lock endpoint
app.post('/api/lock', async (req, res) => {
  const { id, password, saveToVault, hint, token } = req.body;
  if (!id || !password) {
    return res.status(400).json({ error: 'Missing document parameters or password.' });
  }

  const fileMeta = filesDb.get(id);
  if (!fileMeta) {
    return res.status(404).json({ error: 'Document expired or not found. Please upload again.' });
  }

  const tempOutputPath = fileMeta.path + '.locked';

  try {
    // Encrypt with qpdf using AES-256
    // Syntax: qpdf --encrypt user-password owner-password key-length --input-file output-file
    // We set user password to password, owner password to a random UUID to prevent easy removal, and key-length to 256.
    const randomOwnerPass = uuidv4();
    await execFilePromise(qpdfPath, [
      '--encrypt',
      password,
      randomOwnerPass,
      '256',
      '--',
      fileMeta.path,
      tempOutputPath
    ]);

    // Overwrite the original cached file with the encrypted version
    fs.copyFileSync(tempOutputPath, fileMeta.path);
    try { fs.unlinkSync(tempOutputPath); } catch (e) {}

    // Mark the file metadata as encrypted
    fileMeta.encrypted = true;
    filesDb.set(id, fileMeta);

    const lockedHash = await getFileHashStream(fileMeta.path);

    const safeBaseName = sanitizeFilename(fileMeta.originalname.replace(/\.pdf$/i, ''));
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${safeBaseName}_locked.pdf"`);
    res.setHeader('Access-Control-Expose-Headers', 'X-PDF-Hash, X-PDF-Hint');
    res.setHeader('X-PDF-Hash', lockedHash);
    if (hint) {
      res.setHeader('X-PDF-Hint', encodeURIComponent(hint));
    }

    const readStream = fs.createReadStream(fileMeta.path);
    readStream.pipe(res);
  } catch (err) {
    console.error('Error locking PDF:', err);
    if (fs.existsSync(tempOutputPath)) {
      try { fs.unlinkSync(tempOutputPath); } catch (e) {}
    }
    res.status(500).json({ error: 'Failed to encrypt document.' });
  }
});

// API 3.5: Multi-Format Document to PDF Conversion
const ALLOWED_CONVERT_EXTENSIONS = [
  '.doc', '.docx', '.xls', '.xlsx', '.ppt', '.pptx',
  '.jpg', '.jpeg', '.png', '.txt', '.csv', '.html', '.htm', '.md',
  '.rtf', '.odt', '.ods', '.odp', '.pdf'
];

app.post('/api/convert', uploadLimiter, upload.single('file'), async (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: 'No file uploaded.' });
  }

  const fileId = uuidv4();
  const rawInputPath = req.file.path;
  const originalName = req.file.originalname;
  const ext = path.extname(originalName).toLowerCase();
  const operation = req.body.operation;

  if (!ALLOWED_CONVERT_EXTENSIONS.includes(ext) ||
      (ext === '.pdf' && !['repair', 'ocr', 'pdfa'].includes(operation))) {
    try { fs.unlinkSync(rawInputPath); } catch (e) {}
    return res.status(400).json({
      error: `Unsupported file format or operation for '${ext}'.`
    });
  }

  // Rename raw upload file to include proper extension on disk so LibreOffice auto-detects filter format
  const inputFilePath = `${rawInputPath}${ext}`;
  try {
    fs.renameSync(rawInputPath, inputFilePath);
  } catch (renameErr) {
    // If rename fails, fallback to rawInputPath
  }

  const outputPdfPath = path.join(uploadsDir, `${fileId}.pdf`);

  try {
    if (ext === '.pdf' && operation !== 'repair') {
      const ocrArgs = operation === 'pdfa'
        ? ['--output-type', 'pdfa-2', '--tesseract-timeout', '0']
        : ['--output-type', 'pdf', '-l', 'eng'];
      try {
        await execFilePromise('ocrmypdf', ['--skip-text', '--jobs', '1', '--optimize', '0', ...ocrArgs, path.resolve(inputFilePath), path.resolve(outputPdfPath)], {timeout: 300000});
        await execFilePromise(qpdfPath, ['--check', '--', outputPdfPath], {timeout: 30000});
      } catch (error) {
        if (error.code === 'ENOENT') throw new Error('Install OCRmyPDF on the conversion server to use this tool.');
        throw new Error(operation === 'pdfa' ? 'This document could not be converted to PDF/A-2b.' : 'OCR could not complete for this document.');
      }
    } else if (ext === '.pdf') {
      try {
        await execFilePromise(qpdfPath, ['--warning-exit-0', '--', inputFilePath, outputPdfPath], {timeout: 90000});
        await execFilePromise(qpdfPath, ['--check', '--', outputPdfPath], {timeout: 30000});
      } catch {
        throw new Error('This PDF could not be repaired. Unlock encrypted PDFs first.');
      }
    } else if (ext === '.jpg' || ext === '.jpeg' || ext === '.png') {
      await convertImageToPDF(inputFilePath, outputPdfPath, ext);
    } else if (ext === '.txt') {
      try {
        await convertTextToPDF(inputFilePath, outputPdfPath);
      } catch (txtErr) {
        await execFilePromise(sofficePath, ['--headless', '--convert-to', 'pdf', '--outdir', uploadsDir, '--', inputFilePath]);
        const baseNameNoExt = path.basename(inputFilePath, path.extname(inputFilePath));
        const generatedPdf = path.join(uploadsDir, `${baseNameNoExt}.pdf`);
        if (fs.existsSync(generatedPdf) && generatedPdf !== outputPdfPath) {
          fs.renameSync(generatedPdf, outputPdfPath);
        }
      }
    } else {
      let fileToConvertPath = inputFilePath;
      let cleanTempHtml = false;

      if (ext === '.md') {
        fileToConvertPath = await convertMarkdownToHTMLFile(inputFilePath);
        cleanTempHtml = true;
      }

      const absInputPath = path.resolve(fileToConvertPath);
      const absOutputDir = path.resolve(uploadsDir);
      const tempUserEnvDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pdf-final-boss-'));

      const sofficeArgs = [
        '--headless',
        '--invisible',
        '--nocrashreport',
        '--nodefault',
        '--nofirststartwizard',
        '--norestore',
        `-env:UserInstallation=${pathToFileURL(tempUserEnvDir).href}`,
        '--convert-to', 'pdf',
        '--outdir', absOutputDir,
        absInputPath
      ];

      try {
        await execFilePromise(sofficePath, sofficeArgs, {
          cwd: absOutputDir,
          timeout: 90000,
          maxBuffer: 25 * 1024 * 1024
        });
        
        const baseNameNoExt = path.basename(absInputPath, path.extname(absInputPath));
        const generatedPdf = path.join(absOutputDir, `${baseNameNoExt}.pdf`);

        if (fs.existsSync(generatedPdf)) {
          if (generatedPdf !== outputPdfPath) {
            fs.renameSync(generatedPdf, outputPdfPath);
          }
        } else {
          if (!fs.existsSync(outputPdfPath)) {
            throw new Error('Converted PDF file was not generated.');
          }
        }
      } catch (execErr) {
        console.error('LibreOffice conversion failed:', execErr.message || execErr);

        if (cleanTempHtml && fs.existsSync(fileToConvertPath)) {
          try { fs.unlinkSync(fileToConvertPath); } catch (e) {}
        }
        
        if (!operation && (ext === '.docx' || ext === '.doc')) {
          console.log('Local LibreOffice process unavailable. Invoking high-fidelity remote DOCX rendering service...');
          await convertDocxViaRemoteService(inputFilePath, outputPdfPath);
        } else {
          throw new Error('Document conversion failed. Unable to render format.');
        }
      } finally {
        if (fs.existsSync(tempUserEnvDir)) {
          try { fs.rmSync(tempUserEnvDir, { recursive: true, force: true }); } catch (e) {}
        }
      }

      if (cleanTempHtml && fs.existsSync(fileToConvertPath)) {
        try { fs.unlinkSync(fileToConvertPath); } catch (e) {}
      }
    }

    // Clean up input files
    if (fs.existsSync(inputFilePath)) {
      try { fs.unlinkSync(inputFilePath); } catch (e) {}
    }
    if (fs.existsSync(rawInputPath)) {
      try { fs.unlinkSync(rawInputPath); } catch (e) {}
    }

    const fileHash = await getFileHashStream(outputPdfPath);
    const convertedName = originalName.substring(0, originalName.lastIndexOf('.')) + '.pdf';

    filesDb.set(fileId, {
      path: outputPdfPath,
      originalname: convertedName,
      uploadTime: Date.now(),
      encrypted: false,
      pdfHash: fileHash
    });

    res.json({
      id: fileId,
      originalname: convertedName,
      message: 'File converted to PDF successfully.',
      pdfHash: fileHash
    });
  } catch (err) {
    console.error('Error converting file to PDF:', err);
    if (fs.existsSync(inputFilePath)) {
      try { fs.unlinkSync(inputFilePath); } catch (e) {}
    }
    if (fs.existsSync(rawInputPath)) {
      try { fs.unlinkSync(rawInputPath); } catch (e) {}
    }
    if (fs.existsSync(outputPdfPath)) {
      try { fs.unlinkSync(outputPdfPath); } catch (e) {}
    }
    res.status(500).json({ error: err.message || 'Failed to convert file to PDF.' });
  }
});

// API 3.6: Download Converted PDF endpoint
app.post('/api/download-converted', async (req, res) => {
  const { id } = req.body;
  if (!id) {
    return res.status(400).json({ error: 'Missing document identity parameters.' });
  }

  const fileMeta = filesDb.get(id);
  if (!fileMeta || !fs.existsSync(fileMeta.path)) {
    return res.status(404).json({ error: 'Document expired or not found. Please upload again.' });
  }

  const safeBaseName = sanitizeFilename(fileMeta.originalname);
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="${safeBaseName}"`);

  const readStream = fs.createReadStream(fileMeta.path);
  readStream.pipe(res);
});

// Serve frontend build/files statically
const distPath = path.join(__dirname, '../frontend/dist');
const rawPath = path.join(__dirname, '../frontend');
const frontendPath = fs.existsSync(distPath) ? distPath : rawPath;
app.use(express.static(frontendPath, {
  maxAge: process.env.NODE_ENV === 'production' ? '1d' : 0,
  setHeaders: (res, filePath) => {
    if (filePath.endsWith('.html')) {
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    }
  }
}));

// Fallback to index.html for SPA routing
app.get('*', (req, res) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
  res.sendFile(path.join(frontendPath, 'index.html'));
});

// Periodic Cache Cleanup: Delete uploads older than 24 hours (1 day)
setInterval(() => {
  const now = Date.now();
  const expiryDuration = 24 * 60 * 60 * 1000; // 24 hours in ms

  for (const [id, meta] of filesDb.entries()) {
    if (now - meta.uploadTime > expiryDuration) {
      try {
        if (fs.existsSync(meta.path)) {
          fs.unlinkSync(meta.path);
        }
        filesDb.delete(id);
        console.log(`Auto-cleaned expired file ID: ${id}`);
      } catch (err) {
        console.error(`Failed to clean file ${meta.path}:`, err);
      }
    }
  }
}, 15 * 60 * 1000); // Check every 15 minutes

// Global error handling middleware for Express routes
app.use((err, req, res, next) => {
  console.error('Unhandled Route Error:', err.stack || err);
  res.status(500).json({ error: 'Internal Server Error' });
});

// Launch integrated Express server
app.listen(PORT, () => {
  console.log(`Server is running at http://localhost:${PORT}`);
  console.log(`Serving frontend static files from: ${frontendPath}`);
});

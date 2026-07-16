const express = require('express');
const multer = require('multer');
const ffmpegPath = require('ffmpeg-static');
const { spawn } = require('child_process');
const fs = require('fs');
const fsp = require('fs/promises');
const path = require('path');
const crypto = require('crypto');

const app = express();
const uploadsDir = path.join(__dirname, 'uploads');
const outputDir = path.join(__dirname, 'outputs');
const allowedFormats = new Set(['mp4','avi','mkv','mov','wmv','flv','webm','mpeg','mpg','m4v','3gp','ts','vob','ogv','mp3','wav','aac','flac','ogg','m4a','wma','aiff','opus','amr','jpg','jpeg','png','webp','gif','bmp','tiff','ico','avif']);

for (const dir of [uploadsDir, outputDir]) fs.mkdirSync(dir, { recursive: true });
const storage = multer.diskStorage({ destination: uploadsDir, filename: (_req, file, cb) => cb(null, `${crypto.randomUUID()}${path.extname(file.originalname).toLowerCase()}`) });
const upload = multer({ storage, limits: { fileSize: 500 * 1024 * 1024 } });
app.use(express.static(__dirname));
app.post('/convert', upload.single('file'), async (req, res) => {
  const input = req.file?.path;
  const format = String(req.body.format || '').toLowerCase();
  if (!input || !allowedFormats.has(format)) return res.status(400).send('Archivo o formato no válido.');
  const output = path.join(outputDir, `${crypto.randomUUID()}.${format}`);
  const args = ['-y', '-i', input];
  if (format === 'mp4' || format === 'm4v') args.push('-c:v', 'libx264', '-c:a', 'aac');
  if (format === 'webm') args.push('-c:v', 'libvpx-vp9', '-c:a', 'libopus');
  args.push(output);
  try {
    await new Promise((resolve, reject) => { const process = spawn(ffmpegPath, args, { windowsHide: true }); let error = ''; process.stderr.on('data', data => { error += data; }); process.on('error', reject); process.on('close', code => code === 0 ? resolve() : reject(new Error(error.slice(-500) || 'FFmpeg no pudo procesar este archivo.'))); });
    const baseName = path.basename(req.file.originalname, path.extname(req.file.originalname));
    res.download(output, `${baseName}.${format}`, async () => { await Promise.allSettled([fsp.unlink(input), fsp.unlink(output)]); });
  } catch (error) { await Promise.allSettled([fsp.unlink(input), fsp.unlink(output)]); res.status(422).send('FFmpeg no pudo convertir este archivo a ese formato.'); }
});
app.use((error, _req, res, _next) => res.status(400).send(error.code === 'LIMIT_FILE_SIZE' ? 'El archivo supera el límite de 500 MB.' : 'Error al recibir el archivo.'));
app.listen(3000, () => console.log('FluxConvert listo en http://localhost:3000'));

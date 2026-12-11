import sharp from 'sharp';

/**
 * Join images into one PDF, one image per page, for a LinkedIn "document" post (the swipeable carousel).
 * Every page takes the shape of the first image; other images are fitted inside it on white, so slides line up.
 * The PDF is written by hand: each page is one JPEG (DCTDecode), so no PDF library is needed.
 */
export async function imagesToPdf(buffers, { maxSide = 2000, quality = 88 } = {}) {
  if (!buffers.length) throw new Error('No images to put in the PDF');
  const first = await sharp(buffers[0]).rotate().metadata();
  // .rotate() applies EXIF orientation, which swaps the sides for orientations 5-8
  const [fw, fh] = (first.orientation || 1) >= 5 ? [first.height, first.width] : [first.width, first.height];
  const scale = Math.min(1, maxSide / Math.max(fw, fh));
  const width = Math.max(1, Math.round(fw * scale));
  const height = Math.max(1, Math.round(fh * scale));

  const pages = [];
  for (const buf of buffers) {
    const { data, info } = await sharp(buf).rotate()
      .resize(width, height, { fit: 'contain', background: '#ffffff' })
      .flatten({ background: '#ffffff' })
      .toColourspace('srgb')
      .jpeg({ quality, progressive: false, chromaSubsampling: '4:2:0' })
      .toBuffer({ resolveWithObject: true });
    pages.push({ data, gray: info.channels === 1 });
  }

  // Page size in points, 72 per inch, at a nominal 144 px per inch
  const pw = +(width / 2).toFixed(2);
  const ph = +(height / 2).toFixed(2);
  const chunks = [];
  const offsets = [];
  let length = 0;
  const push = (part) => { const b = Buffer.isBuffer(part) ? part : Buffer.from(part, 'latin1'); chunks.push(b); length += b.length; };
  const object = (n, body, stream = null) => {
    offsets[n] = length;
    push(`${n} 0 obj\n${body}\n`);
    if (stream) { push('stream\n'); push(stream); push('\nendstream\n'); }
    push('endobj\n');
  };

  push('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');
  // Objects: 1 catalog, 2 page tree, then per page: page (3+3i), contents (4+3i), image (5+3i)
  object(1, '<< /Type /Catalog /Pages 2 0 R >>');
  object(2, `<< /Type /Pages /Count ${pages.length} /Kids [${pages.map((_, i) => `${3 + 3 * i} 0 R`).join(' ')}] >>`);
  pages.forEach((p, i) => {
    const [page, contents, image] = [3 + 3 * i, 4 + 3 * i, 5 + 3 * i];
    const draw = `q ${pw} 0 0 ${ph} 0 0 cm /Im0 Do Q`;
    object(page, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pw} ${ph}] /Resources << /XObject << /Im0 ${image} 0 R >> >> /Contents ${contents} 0 R >>`);
    object(contents, `<< /Length ${draw.length} >>`, draw);
    object(image, `<< /Type /XObject /Subtype /Image /Width ${width} /Height ${height} /ColorSpace ${p.gray ? '/DeviceGray' : '/DeviceRGB'} /BitsPerComponent 8 /Filter /DCTDecode /Length ${p.data.length} >>`, p.data);
  });

  const count = 3 + 3 * pages.length;
  const xref = length;
  push(`xref\n0 ${count}\n0000000000 65535 f \n`);
  for (let n = 1; n < count; n += 1) push(`${String(offsets[n]).padStart(10, '0')} 00000 n \n`);
  push(`trailer\n<< /Size ${count} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  return Buffer.concat(chunks);
}

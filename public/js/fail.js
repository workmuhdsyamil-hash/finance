// Kecilkan gambar resit di browser (maks 1600px, sasaran 300 KB). PDF dihantar seadanya (maks 1 MB).
export const SASARAN = 300 * 1024;
export const HAD_PDF = 1024 * 1024;
export const HAD_GAMBAR_KERAS = 780 * 1024;

export async function sediakanFail(fail) {
  if (!fail) throw new Error('Tiada fail dipilih');
  if (fail.type === 'application/pdf' || /\.pdf$/i.test(fail.name)) {
    if (fail.size > HAD_PDF) throw new Error(`PDF terlalu besar (${Math.round(fail.size / 1024)} KB). Had 1 MB. Cuba ambil gambar resit sebaliknya.`);
    return { blob: fail, jenis: 'application/pdf', nama: 'resit.pdf' };
  }
  if (!/^image\/(jpeg|png|webp|heic|heif)?/.test(fail.type) && fail.type) throw new Error('Jenis fail tidak disokong. Gunakan gambar (JPG/PNG) atau PDF.');
  let bmp;
  try { bmp = await createImageBitmap(fail); } catch { throw new Error('Gambar tidak dapat dibaca. Cuba ambil semula, atau guna tangkap skrin (JPG/PNG).'); }
  let skala = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
  let kualiti = 0.85;
  for (let cuba = 0; cuba < 12; cuba++) {
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(bmp.width * skala)); c.height = Math.max(1, Math.round(bmp.height * skala));
    const g = c.getContext('2d');
    g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(bmp, 0, 0, c.width, c.height);
    const blob = await new Promise((r) => c.toBlob(r, 'image/jpeg', kualiti));
    if (blob && blob.size <= SASARAN) { bmp.close?.(); return { blob, jenis: 'image/jpeg', nama: 'resit.jpg' }; }
    if (blob && cuba >= 8 && blob.size <= HAD_GAMBAR_KERAS) { bmp.close?.(); return { blob, jenis: 'image/jpeg', nama: 'resit.jpg' }; }
    if (kualiti > 0.5) kualiti -= 0.1; else skala *= 0.8;
  }
  throw new Error('Gambar masih terlalu besar selepas dikecilkan. Cuba gambar yang lebih ringkas.');
}

export const fmtSaiz = (b) => (b >= 1048576 ? `${(b / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`);

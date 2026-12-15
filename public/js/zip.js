// ZIP tanpa mampatan (store). Cukup untuk bundle gambar/PDF resit yang sudah dimampat.
const JADUAL = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
function crc32(u8) { let c = 0xFFFFFFFF; for (let i = 0; i < u8.length; i++) c = JADUAL[(c ^ u8[i]) & 0xFF] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }

export function binaZip(fail) {
  const enc = new TextEncoder();
  const d = new Date();
  const masa = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1);
  const tarikh = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
  const bahagian = [], pusat = [];
  let ofset = 0;
  for (const f of fail) {
    const nama = enc.encode(f.nama), data = f.data, crc = crc32(data);
    const lh = new DataView(new ArrayBuffer(30));
    lh.setUint32(0, 0x04034b50, true); lh.setUint16(4, 20, true); lh.setUint16(6, 0x0800, true); lh.setUint16(8, 0, true);
    lh.setUint16(10, masa, true); lh.setUint16(12, tarikh, true); lh.setUint32(14, crc, true);
    lh.setUint32(18, data.length, true); lh.setUint32(22, data.length, true); lh.setUint16(26, nama.length, true); lh.setUint16(28, 0, true);
    bahagian.push(new Uint8Array(lh.buffer), nama, data);
    const ch = new DataView(new ArrayBuffer(46));
    ch.setUint32(0, 0x02014b50, true); ch.setUint16(4, 20, true); ch.setUint16(6, 20, true); ch.setUint16(8, 0x0800, true); ch.setUint16(10, 0, true);
    ch.setUint16(12, masa, true); ch.setUint16(14, tarikh, true); ch.setUint32(16, crc, true);
    ch.setUint32(20, data.length, true); ch.setUint32(24, data.length, true); ch.setUint16(28, nama.length, true);
    ch.setUint32(42, ofset, true);
    pusat.push(new Uint8Array(ch.buffer), nama);
    ofset += 30 + nama.length + data.length;
  }
  const saizPusat = pusat.reduce((s, x) => s + x.length, 0);
  const e = new DataView(new ArrayBuffer(22));
  e.setUint32(0, 0x06054b50, true); e.setUint16(8, fail.length, true); e.setUint16(10, fail.length, true);
  e.setUint32(12, saizPusat, true); e.setUint32(16, ofset, true);
  return new Blob([...bahagian, ...pusat, new Uint8Array(e.buffer)], { type: 'application/zip' });
}
export function muatTurunBlob(blob, nama) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = nama; document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

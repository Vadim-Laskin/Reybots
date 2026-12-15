/* Чтение тегов mp3 в браузере: название, исполнитель, обложка.
   Понимает ID3v2.2 / 2.3 / 2.4 и старый ID3v1. Русские теги в старой кодировке (windows-1251) распознаёт.
   Работает и в браузере, и в Node (для проверки): ReyId3.read(blob) -> {title, artist, album, cover: {mime, bytes}|null}. */
(function (root) {
  "use strict";

  var td = function (label, bytes) {
    try { return new TextDecoder(label).decode(bytes); } catch (e) { return ""; }
  };
  var clean = function (s) { return String(s || "").replace(/\0+/g, " ").replace(/[\u0001-\u001f]+/g, " ").replace(/\s+/g, " ").trim(); };
  var hasCyr = function (s) { return /[Ѐ-ӿ]/.test(s); };

  // кодировка 0 по стандарту latin1, но у русских файлов там чаще windows-1251
  function legacy(bytes) {
    var hi = false, i;
    for (i = 0; i < bytes.length; i++) if (bytes[i] >= 0x80) { hi = true; break; }
    if (!hi) return td("latin1", bytes);
    var w = td("windows-1251", bytes);
    return hasCyr(w) ? w : td("latin1", bytes);
  }

  // enc: 0 latin1/1251, 1 UTF-16 с BOM, 2 UTF-16BE, 3 UTF-8
  function decode(enc, bytes) {
    if (enc === 1) {
      if (bytes.length >= 2 && bytes[0] === 0xff && bytes[1] === 0xfe) return td("utf-16le", bytes.subarray(2));
      if (bytes.length >= 2 && bytes[0] === 0xfe && bytes[1] === 0xff) return td("utf-16be", bytes.subarray(2));
      return td("utf-16le", bytes);
    }
    if (enc === 2) return td("utf-16be", bytes);
    if (enc === 3) return td("utf-8", bytes);
    return legacy(bytes);
  }

  // индекс конца строки с учётом ширины символа
  function termIndex(bytes, from, enc) {
    var wide = enc === 1 || enc === 2, i;
    if (wide) {
      for (i = from; i + 1 < bytes.length; i += 2) if (bytes[i] === 0 && bytes[i + 1] === 0) return i;
      return bytes.length;
    }
    for (i = from; i < bytes.length; i++) if (bytes[i] === 0) return i;
    return bytes.length;
  }

  function textFrame(data) {
    if (!data.length) return "";
    return clean(decode(data[0], data.subarray(1)));
  }

  function pictureFrame(data, v22) {
    if (data.length < 8) return null;
    var enc = data[0], p = 1, mime;
    if (v22) {
      mime = "image/" + (td("latin1", data.subarray(1, 4)).toLowerCase() === "png" ? "png" : "jpeg");
      p = 4;
    } else {
      var e = termIndex(data, 1, 0);
      mime = td("latin1", data.subarray(1, e)).toLowerCase();
      p = e + 1;
    }
    p += 1; // тип картинки
    var d = termIndex(data, p, enc);
    p = d + (enc === 1 || enc === 2 ? 2 : 1); // описание
    var bytes = data.subarray(p);
    if (bytes.length < 16) return null;
    if (!/^image\//.test(mime) || mime === "image/") {
      // MIME бывает пустым или «-->»: определяем по началу файла
      mime = bytes[0] === 0x89 && bytes[1] === 0x50 ? "image/png" : "image/jpeg";
    }
    if (mime === "image/jpg") mime = "image/jpeg";
    return { mime: mime, bytes: bytes };
  }

  var syncsafe = function (b, o) { return ((b[o] & 0x7f) << 21) | ((b[o + 1] & 0x7f) << 14) | ((b[o + 2] & 0x7f) << 7) | (b[o + 3] & 0x7f); };
  var be32 = function (b, o) { return b[o] * 16777216 + ((b[o + 1] << 16) | (b[o + 2] << 8) | b[o + 3]); };

  // снимает «несинхронизацию» (FF 00 -> FF), если она включена в заголовке
  function unsync(b) {
    var out = new Uint8Array(b.length), j = 0, i;
    for (i = 0; i < b.length; i++) {
      out[j++] = b[i];
      if (b[i] === 0xff && b[i + 1] === 0) i++;
    }
    return out.subarray(0, j);
  }

  function parseV2(b) {
    var ver = b[3], flags = b[5], size = syncsafe(b, 6), r = { title: "", artist: "", album: "", cover: null };
    var end = Math.min(b.length, 10 + size), p = 10, tag = b.subarray(10, end);
    if (flags & 0x80 && ver < 4) tag = unsync(tag); // для 2.4 «несинхронизация» стоит на каждом кадре
    p = 0;
    if (flags & 0x40 && ver >= 3) { // расширенный заголовок
      var ext = ver === 4 ? syncsafe(tag, 0) : be32(tag, 0) + 4;
      p = ext;
    }
    var v22 = ver === 2, hl = v22 ? 6 : 10;
    while (p + hl <= tag.length) {
      var id = td("latin1", tag.subarray(p, p + (v22 ? 3 : 4)));
      if (!/^[A-Z0-9]{3,4}$/.test(id)) break; // дальше пустота
      var sz = v22 ? (tag[p + 3] << 16) | (tag[p + 4] << 8) | tag[p + 5] : ver === 4 ? syncsafe(tag, p + 4) : be32(tag, p + 4);
      var fl = v22 ? 0 : tag[p + 9];
      var start = p + hl, stop = start + sz;
      if (sz <= 0 || stop > tag.length) break;
      var data = tag.subarray(start, stop);
      if (ver === 4) {
        if (fl & 0x01) data = data.subarray(4); // индикатор длины данных
        if (fl & 0x02) data = unsync(data);
      }
      if (!(ver >= 3 && fl & 0x0c)) { // сжатые или зашифрованные кадры пропускаем
        if (id === "TIT2" || id === "TT2") r.title = r.title || textFrame(data);
        else if (id === "TPE1" || id === "TP1") r.artist = r.artist || textFrame(data);
        else if (id === "TPE2" || id === "TP2") r.band = r.band || textFrame(data);
        else if (id === "TALB" || id === "TAL") r.album = r.album || textFrame(data);
        else if ((id === "APIC" || id === "PIC") && !r.cover) r.cover = pictureFrame(data, v22);
      }
      p = stop;
    }
    if (!r.artist && r.band) r.artist = r.band;
    delete r.band;
    return r;
  }

  function parseV1(b) {
    if (b.length < 128) return null;
    var t = b.subarray(b.length - 128);
    if (td("latin1", t.subarray(0, 3)) !== "TAG") return null;
    return { title: clean(legacy(t.subarray(3, 33))), artist: clean(legacy(t.subarray(33, 63))), album: clean(legacy(t.subarray(63, 93))), cover: null };
  }

  // blob: File или Blob; в Node — Buffer/Uint8Array
  async function read(blob) {
    var head, tail = null;
    if (blob instanceof Uint8Array) {
      head = blob;
      tail = blob.subarray(Math.max(0, blob.length - 128));
    } else {
      head = new Uint8Array(await blob.slice(0, 10).arrayBuffer());
      tail = new Uint8Array(await blob.slice(Math.max(0, blob.size - 128)).arrayBuffer());
    }
    var res = { title: "", artist: "", album: "", cover: null };
    if (head.length >= 10 && td("latin1", head.subarray(0, 3)) === "ID3" && head[3] >= 2 && head[3] <= 4) {
      var size = 10 + syncsafe(head, 6);
      if (size > 32 * 1024 * 1024) size = 32 * 1024 * 1024; // защита от битых заголовков
      var full = blob instanceof Uint8Array ? blob.subarray(0, size) : new Uint8Array(await blob.slice(0, size).arrayBuffer());
      try { res = parseV2(full); } catch (e) { /* битый тег: пробуем ID3v1 */ }
    }
    if (!res.title || !res.artist) {
      var v1 = parseV1(tail || head);
      if (v1) {
        res.title = res.title || v1.title;
        res.artist = res.artist || v1.artist;
        res.album = res.album || v1.album;
      }
    }
    return res;
  }

  var api = { read: read };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.ReyId3 = api;
})(typeof window !== "undefined" ? window : globalThis);

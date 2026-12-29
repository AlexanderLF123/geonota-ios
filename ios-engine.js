/**
 * ============================================================================
 * GeoNota iOS PWA — Motor Sin Servidor (IndexedDB + GPS Kalman + UTM + KMZ + Drive)
 * ============================================================================
 * Diseñado específicamente para Safari iOS (iPhone / iPad) y GitHub Pages:
 * - 100% gratis, sin servidor intermedio (sube directo a Google Apps Script v2.0)
 * - Almacenamiento offline real en IndexedDB (soporta cientos de MB de fotos)
 * - Filtro Kalman 2D adaptativo + UTM exacto WGS84 a 3 decimales
 * - Estampado translúcido personalizable (vertical y horizontal) + logotipo
 * - Generador .KMZ offline con JSZip + Share Sheet nativo de iOS
 * ============================================================================
 */
(function (global) {
  'use strict';

  const PREFS_KEY = 'geonota_ios_prefs_v1';
  const DB_NAME = 'geonota_ios_photos_db';
  const DB_VERSION = 1;
  const STORE_NAME = 'photos';

  // --------------------------------------------------------------------------
  // 1. PREFERENCIAS Y CONFIGURACIÓN (DRIVE + MARCA DE AGUA + ENLACE/QR)
  // --------------------------------------------------------------------------
  function getDefaultPrefs() {
    const fileCfg = (global.GEONOTA_DRIVE_CONFIG && typeof global.GEONOTA_DRIVE_CONFIG === 'object')
      ? global.GEONOTA_DRIVE_CONFIG
      : {};
    return {
      scriptUrl: String(fileCfg.scriptUrl || '').trim(),
      teamCode: String(fileCfg.teamCode || '').trim(),
      author: 'Técnico Campo',
      project: 'JUSHMRCB',
      autoSync: true,
      defaultKmz: false,
      qualityMode: 'hd', // 'hd' (3840px q=0.94) | 'fast3g' (1920px q=0.84)
      showUtm: true,
      showWgs84: true,
      showAltitude: true,
      showCompass: true,
      showAddress: true,
      showAuthor: true,
      showLogo: true,
      customLogoDataUrl: ''
    };
  }

  function loadPrefs() {
    const def = getDefaultPrefs();
    try {
      const saved = JSON.parse(localStorage.getItem(PREFS_KEY) || '{}');
      const merged = { ...def, ...saved };
      if (!merged.scriptUrl && def.scriptUrl) merged.scriptUrl = def.scriptUrl;
      return merged;
    } catch {
      return def;
    }
  }

  function savePrefs(patch) {
    const next = { ...loadPrefs(), ...patch };
    localStorage.setItem(PREFS_KEY, JSON.stringify(next));
    // Sincronizar también el override que lee GEO_UBI si el usuario cambió el scriptUrl
    if (next.scriptUrl && next.teamCode) {
      localStorage.setItem('geoubi_drive_override_v1', JSON.stringify({
        scriptUrl: next.scriptUrl,
        teamCode: next.teamCode
      }));
    }
    return next;
  }

  function applyUrlAutoConfig() {
    try {
      const params = new URLSearchParams(global.location.search);
      const patch = {};
      if (params.get('script')) patch.scriptUrl = normalizeScriptUrl(params.get('script'));
      if (params.get('code')) patch.teamCode = params.get('code').trim();
      if (params.get('project')) patch.project = params.get('project').trim();
      if (params.get('author')) patch.author = params.get('author').trim();
      if (Object.keys(patch).length > 0) {
        savePrefs(patch);
        // Limpiar query para no exponer parámetros en la barra
        if (global.history && global.history.replaceState) {
          global.history.replaceState({}, document.title, global.location.pathname);
        }
        return true;
      }
    } catch {}
    return false;
  }

  function normalizeScriptUrl(raw) {
    let u = String(raw || '').trim().replace(/\s+/g, '');
    if (u.startsWith('http://script.google.com')) {
      u = 'https://' + u.slice('http://'.length);
    }
    return u;
  }

  // --------------------------------------------------------------------------
  // 2. MATEMÁTICA WGS84 -> UTM EXACTO (SNYDER, 3 DECIMALES) + BRÚJULA
  // --------------------------------------------------------------------------
  function getUtmBandLetter(lat) {
    const bands = 'CDEFGHJKLMNPQRSTUVWX';
    if (lat < -80 || lat > 84) return lat < 0 ? 'S' : 'N';
    const idx = Math.min(bands.length - 1, Math.max(0, Math.floor((lat + 80) / 8)));
    return bands[idx];
  }

  function wgs84ToUtm(lat, lon) {
    const a = 6378137.0;
    const f = 1 / 298.257223563;
    const k0 = 0.9996;
    const eSq = 2 * f - f * f;
    const ePrimeSq = eSq / (1 - eSq);

    const zone = Math.floor((lon + 180) / 6) + 1;
    const lonOrigin = (zone - 1) * 6 - 180 + 3;
    const latRad = (lat * Math.PI) / 180;
    const lonRad = (lon * Math.PI) / 180;
    const lonOriginRad = (lonOrigin * Math.PI) / 180;

    const sinLat = Math.sin(latRad);
    const cosLat = Math.cos(latRad);
    const tanLat = Math.tan(latRad);

    const N = a / Math.sqrt(1 - eSq * sinLat * sinLat);
    const T = tanLat * tanLat;
    const C = ePrimeSq * cosLat * cosLat;
    const A = cosLat * (lonRad - lonOriginRad);

    const M =
      a *
      ((1 - eSq / 4 - (3 * eSq * eSq) / 64 - (5 * eSq * eSq * eSq) / 256) * latRad -
        ((3 * eSq) / 8 + (3 * eSq * eSq) / 32 + (45 * eSq * eSq * eSq) / 1024) * Math.sin(2 * latRad) +
        ((15 * eSq * eSq) / 256 + (45 * eSq * eSq * eSq) / 1024) * Math.sin(4 * latRad) -
        ((35 * eSq * eSq * eSq) / 3072) * Math.sin(6 * latRad));

    const easting =
      k0 *
        N *
        (A +
          ((1 - T + C) * A * A * A) / 6 +
          ((5 - 18 * T + T * T + 72 * C - 58 * ePrimeSq) * Math.pow(A, 5)) / 120) +
      500000.0;

    let northing =
      k0 *
      (M +
        N *
          tanLat *
          ((A * A) / 2 +
            ((5 - T + 9 * C + 4 * C * C) * Math.pow(A, 4)) / 24 +
            ((61 - 58 * T + T * T + 600 * C - 330 * ePrimeSq) * Math.pow(A, 6)) / 720));

    if (lat < 0) northing += 10000000.0;

    const band = getUtmBandLetter(lat);
    return {
      zone,
      band,
      easting,
      northing,
      formatted: `${zone}${band} ${easting.toFixed(3)}E ${northing.toFixed(3)}N`
    };
  }

  function headingToCardinalEs(deg) {
    const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SO', 'O', 'NO'];
    const idx = Math.round((((deg % 360) + 360) % 360) / 45) % 8;
    return dirs[idx];
  }

  function haversineMeters(lat1, lon1, lat2, lon2) {
    const R = 6371008.8;
    const dLat = ((lat2 - lat1) * Math.PI) / 180;
    const dLon = ((lon2 - lon1) * Math.PI) / 180;
    const a =
      Math.sin(dLat / 2) ** 2 +
      Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLon / 2) ** 2;
    return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  }

  // --------------------------------------------------------------------------
  // 3. FILTRO KALMAN 2D ADAPTATIVO PARA GPS DE CÁMARA iOS
  // --------------------------------------------------------------------------
  function createGpsKalmanFilter() {
    const state = {
      initialized: false,
      lat: 0,
      lon: 0,
      variance: -1,
      lastTime: 0,
      bestAcc: 999
    };

    return function filter(rawLat, rawLon, rawAcc, rawSpeed, nowMs) {
      const acc = Math.max(1.8, Number.isFinite(rawAcc) && rawAcc > 0 ? rawAcc : 20.0);
      const speed = Number.isFinite(rawSpeed) && rawSpeed >= 0 ? rawSpeed : 0;
      const now = nowMs || Date.now();

      if (!state.initialized) {
        state.initialized = true;
        state.lat = rawLat;
        state.lon = rawLon;
        state.variance = acc * acc;
        state.lastTime = now;
        state.bestAcc = acc;
        return { lat: rawLat, lon: rawLon, acc, speed, moving: false };
      }

      const dtSec = Math.max(0.1, Math.min(30, (now - state.lastTime) / 1000));
      const distM = haversineMeters(state.lat, state.lon, rawLat, rawLon);

      // Descartar saltos ruidosos cuando ya tenemos buena fijación satelital
      if (acc > 35 && state.bestAcc <= 15 && dtSec < 12) return null;
      if (acc > state.bestAcc * 2.6 && acc > 18 && dtSec < 8) return null;

      const impliedSpeed = distM / dtSec;
      const moving = speed >= 0.85 || (distM >= Math.max(6.0, acc * 0.7) && impliedSpeed >= 0.7);
      const qSpeed = moving ? Math.max(2.2, speed * 1.4, Math.min(impliedSpeed, 25)) : 0.15;
      state.variance += dtSec * qSpeed * qSpeed;

      let k = state.variance / (state.variance + acc * acc);
      if (!moving && distM < Math.max(4.5, acc * 0.5)) k = Math.min(k, 0.16);
      else if (moving) k = Math.max(k, 0.62);

      state.lat += k * (rawLat - state.lat);
      state.lon += k * (rawLon - state.lon);
      state.variance = (1 - k) * state.variance;
      state.lastTime = now;
      state.bestAcc = Math.min(state.bestAcc * 1.02, acc);

      const filteredAcc = Math.max(1.8, Math.min(acc, Math.sqrt(Math.max(1, state.variance)) * 1.15));
      return { lat: state.lat, lon: state.lon, acc: filteredAcc, speed, moving };
    };
  }

  // --------------------------------------------------------------------------
  // 4. INDEXEDDB PARA COLA OFFLINE DE FOTOS EN iOS (SIN LÍMITE DE 5 MB)
  // --------------------------------------------------------------------------
  function openPhotosDb() {
    return new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = (e) => {
        const db = e.target.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          const os = db.createObjectStore(STORE_NAME, { keyPath: 'id' });
          os.createIndex('capturedAtMs', 'capturedAtMs', { unique: false });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  async function savePhotoRecord(record) {
    const db = await openPhotosDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(record);
      tx.oncomplete = () => resolve(record);
      tx.onerror = () => reject(tx.error);
    });
  }

  async function getAllPhotoRecords() {
    const db = await openPhotosDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).getAll();
      req.onsuccess = () => {
        const list = (req.result || []).sort((a, b) => (b.capturedAtMs || 0) - (a.capturedAtMs || 0));
        resolve(list);
      };
      req.onerror = () => reject(req.error);
    });
  }

  async function getPhotoRecord(id) {
    const db = await openPhotosDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(id);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error);
    });
  }

  async function deletePhotoRecord(id) {
    const db = await openPhotosDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  // --------------------------------------------------------------------------
  // 5. ESTAMPADO DE MARCA DE AGUA TRANSLÚCIDA + LOGOTIPO (VERTICAL Y HORIZONTAL)
  // --------------------------------------------------------------------------
  function loadImageFromSrc(src) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('No se pudo cargar imagen: ' + src));
      img.src = src;
    });
  }

  async function decodeSourceImage(source) {
    // Video en vivo
    if (source instanceof HTMLVideoElement) {
      return { drawable: source, width: source.videoWidth, height: source.videoHeight, cleanup: () => {} };
    }
    // Archivo de cámara nativa iPhone (File / Blob) respetando EXIF orientation
    if (source instanceof Blob) {
      if (typeof createImageBitmap === 'function') {
        try {
          const bmp = await createImageBitmap(source, { imageOrientation: 'from-image' });
          return { drawable: bmp, width: bmp.width, height: bmp.height, cleanup: () => bmp.close() };
        } catch {}
      }
      const url = URL.createObjectURL(source);
      const img = await loadImageFromSrc(url);
      return { drawable: img, width: img.naturalWidth, height: img.naturalHeight, cleanup: () => URL.revokeObjectURL(url) };
    }
    throw new Error('Fuente de imagen no soportada.');
  }

  function roundRectPath(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  async function stampPhotoBlob(source, meta, prefs) {
    const decoded = await decodeSourceImage(source);
    try {
      const maxDim = prefs.qualityMode === 'fast3g' ? 1920 : 3840;
      const jpegQ = prefs.qualityMode === 'fast3g' ? 0.84 : 0.94;
      const scale = Math.min(1, maxDim / Math.max(decoded.width, decoded.height));
      const width = Math.max(1, Math.round(decoded.width * scale));
      const height = Math.max(1, Math.round(decoded.height * scale));

      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(decoded.drawable, 0, 0, width, height);

      const minSide = Math.min(width, height);
      const pad = Math.max(16, minSide * 0.026);
      const fontSize = Math.max(18, minSide * 0.025);
      const lineH = fontSize * 1.38;

      // 1) Logotipo opcional en esquina superior derecha
      if (prefs.showLogo) {
        try {
          const logoSrc = prefs.customLogoDataUrl || './icons/icon-192.png';
          const logoImg = await loadImageFromSrc(logoSrc);
          const logoMax = Math.max(72, minSide * 0.135);
          const aspect = logoImg.width / Math.max(1, logoImg.height);
          const dstW = aspect >= 1 ? logoMax : logoMax * aspect;
          const dstH = aspect >= 1 ? logoMax / aspect : logoMax;
          const bgPad = Math.max(6, minSide * 0.01);
          const bx = width - pad - dstW - bgPad * 2;
          const by = pad;
          const bw = dstW + bgPad * 2;
          const bh = dstH + bgPad * 2;

          ctx.save();
          ctx.fillStyle = 'rgba(255,255,255,0.88)';
          roundRectPath(ctx, bx, by, bw, bh, 12);
          ctx.fill();
          ctx.drawImage(logoImg, bx + bgPad, by + bgPad, dstW, dstH);
          ctx.restore();
        } catch {}
      }

      // 2) Líneas según visibilidad elegida por el usuario
      const lines = [];
      lines.push({ text: `${meta.project}   |   ${meta.capturedAtDisplay}`, color: '#F5B301', bold: true, mono: false, small: false });
      if (meta.note) lines.push({ text: `Nota: ${meta.note}`, color: '#FFFFFF', bold: true, mono: false, small: false });
      if (prefs.showUtm) lines.push({ text: `UTM: ${meta.utmFormatted}`, color: '#FFFFFF', bold: false, mono: true, small: false });
      if (prefs.showWgs84) {
        const accStr = Number.isFinite(meta.accuracy)
          ? (meta.accuracy < 10 ? ` (±${meta.accuracy.toFixed(1)}m)` : ` (±${Math.round(meta.accuracy)}m)`)
          : '';
        const wgs = (Number.isFinite(meta.latitude) && Number.isFinite(meta.longitude))
          ? `${meta.latitude.toFixed(6)}, ${meta.longitude.toFixed(6)}${accStr}`
          : 'Sin GPS';
        lines.push({ text: `WGS84: ${wgs}`, color: '#FFFFFF', bold: false, mono: true, small: false });
      }
      if (prefs.showAltitude || prefs.showCompass) {
        const parts = [];
        if (prefs.showAltitude) parts.push(`Altitud: ${Number.isFinite(meta.altitude) ? meta.altitude.toFixed(1) + ' m s.n.m.' : 'N/D'}`);
        if (prefs.showCompass) parts.push(`Brújula: ${Number.isFinite(meta.compassDeg) ? Math.round(meta.compassDeg) + '° ' + (meta.compassCardinal || '') : 'N/D'}`);
        lines.push({ text: parts.join('   |   '), color: '#DCE7F5', bold: false, mono: false, small: false });
      }
      if (prefs.showAddress && meta.address) {
        lines.push({ text: `Dir: ${meta.address}`, color: '#DCE7F5', bold: false, mono: false, small: false });
      }
      if (prefs.showAuthor) {
        lines.push({ text: `Técnico: ${meta.author} · GeoNota`, color: '#9CB2C9', bold: false, mono: false, small: true });
      }

      const boxH = lines.length * lineH + pad * 1.25;
      const isLandscape = width > height;
      const boxW = isLandscape ? Math.min(width - pad * 2, width * 0.68) : (width - pad * 2);
      const boxX = pad;
      const boxY = height - boxH - pad;

      // Caja translúcida con borde sutil + barra lateral ámbar
      ctx.save();
      ctx.fillStyle = 'rgba(8, 12, 20, 0.48)';
      roundRectPath(ctx, boxX, boxY, boxW, boxH, 12);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
      ctx.lineWidth = Math.max(1.2, minSide * 0.0014);
      ctx.stroke();

      const barW = Math.max(6, pad * 0.28);
      ctx.fillStyle = '#F5B301';
      roundRectPath(ctx, boxX, boxY, barW, boxH, 6);
      ctx.fill();

      ctx.shadowColor = 'rgba(0,0,0,0.85)';
      ctx.shadowBlur = 4;
      ctx.shadowOffsetY = 1.5;

      const textX = boxX + barW + pad * 0.55;
      const maxTextW = boxW - barW - pad * 1.0;
      let y = boxY + pad * 0.65 + fontSize * 0.85;

      for (const ln of lines) {
        const sz = ln.small ? fontSize * 0.84 : fontSize;
        const family = ln.mono ? 'ui-monospace, Menlo, monospace' : '-apple-system, BlinkMacSystemFont, sans-serif';
        ctx.font = `${ln.bold ? '700 ' : '500 '}${sz}px ${family}`;
        let drawSize = sz;
        const measured = ctx.measureText(ln.text).width;
        if (measured > maxTextW && maxTextW > 0) {
          drawSize = Math.max(12, sz * (maxTextW / measured));
          ctx.font = `${ln.bold ? '700 ' : '500 '}${drawSize}px ${family}`;
        }
        ctx.fillStyle = ln.color;
        ctx.fillText(ln.text, textX, y);
        y += lineH;
      }
      ctx.restore();

      const jpegBlob = await new Promise((resolve, reject) => {
        canvas.toBlob(b => (b ? resolve(b) : reject(new Error('Error generando JPEG'))), 'image/jpeg', jpegQ);
      });

      // Generar también miniatura ligera para la galería
      const thumbScale = Math.min(1, 320 / Math.max(width, height));
      const tCanvas = document.createElement('canvas');
      tCanvas.width = Math.max(1, Math.round(width * thumbScale));
      tCanvas.height = Math.max(1, Math.round(height * thumbScale));
      tCanvas.getContext('2d').drawImage(canvas, 0, 0, tCanvas.width, tCanvas.height);
      const thumbDataUrl = tCanvas.toDataURL('image/jpeg', 0.78);

      return { jpegBlob, thumbDataUrl, width, height };
    } finally {
      decoded.cleanup();
    }
  }

  // --------------------------------------------------------------------------
  // 6. GENERADOR .KMZ OFFLINE EN iOS (JSZip)
  // --------------------------------------------------------------------------
  function escXml(s) {
    return String(s || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&apos;');
  }

  async function buildPhotoKmzBlob(record) {
    if (typeof JSZip === 'undefined') throw new Error('JSZip no disponible.');
    if (!Number.isFinite(record.latitude) || !Number.isFinite(record.longitude)) {
      throw new Error('Esta foto no tiene coordenadas GPS para crear KMZ.');
    }
    const zip = new JSZip();
    zip.file('files/photo.jpg', record.jpegBlob);

    const desc = `<p><img src="files/photo.jpg" style="max-width:480px;border-radius:8px"/></p>` +
      `<p><b>Proyecto:</b> ${escXml(record.project)}<br/>` +
      `<b>Nota:</b> ${escXml(record.note || '-')}<br/>` +
      `<b>UTM:</b> ${escXml(record.utmFormatted)}<br/>` +
      `<b>WGS84:</b> ${record.latitude.toFixed(6)}, ${record.longitude.toFixed(6)}<br/>` +
      `<b>Técnico:</b> ${escXml(record.author)} · ${escXml(record.capturedAtDisplay)}</p>`;

    const kml = `<?xml version="1.0" encoding="UTF-8"?>
<kml xmlns="http://www.opengis.net/kml/2.2">
  <Document>
    <name>${escXml(record.project)}</name>
    <Placemark>
      <name>${escXml(record.note || record.project)}</name>
      <description><![CDATA[${desc}]]></description>
      <Point>
        <coordinates>${record.longitude},${record.latitude},${Number.isFinite(record.altitude) ? record.altitude : 0}</coordinates>
      </Point>
    </Placemark>
  </Document>
</kml>`;

    zip.file('doc.kml', kml);
    return zip.generateAsync({ type: 'blob', mimeType: 'application/vnd.google-earth.kmz' });
  }

  async function buildMultiPhotoKmzBlob(records) {
    if (typeof JSZip === 'undefined') throw new Error('JSZip no disponible.');
    const valid = (records || []).filter(r => r && Number.isFinite(r.latitude) && Number.isFinite(r.longitude) && r.jpegBlob);
    if (valid.length === 0) throw new Error('Ninguna de las fotos seleccionadas tiene coordenadas GPS válidas.');
    if (valid.length === 1) return buildPhotoKmzBlob(valid[0]);

    const zip = new JSZip();
    let placemarks = '';
    valid.forEach((rec, idx) => {
      const n = idx + 1;
      const imgPath = `files/foto_${n}_${rec.id}.jpg`;
      zip.file(imgPath, rec.jpegBlob);
      const title = rec.note || `${rec.project} #${n}`;
      const desc = `<p><img src="${imgPath}" style="max-width:480px;border-radius:8px"/></p>` +
        `<p><b>Proyecto:</b> ${escXml(rec.project)}<br/>` +
        `<b>Nota:</b> ${escXml(rec.note || '-')}<br/>` +
        `<b>UTM:</b> ${escXml(rec.utmFormatted)}<br/>` +
        `<b>Técnico:</b> ${escXml(rec.author)} · ${escXml(rec.capturedAtDisplay)}</p>`;
      placemarks += `
    <Placemark>
      <name>${escXml(title)}</name>
      <description><![CDATA[${desc}]]></description>
      <Point><coordinates>${rec.longitude},${rec.latitude},${Number.isFinite(rec.altitude) ? rec.altitude : 0}</coordinates></Point>
    </Placemark>`;
    });

    const kml = `<?xml version="1.0" encoding="UTF-8"?>
<kml xmlns="http://www.opengis.net/kml/2.2">
  <Document>
    <name>GeoNota_Lote_${valid.length}_fotos</name>${placemarks}
  </Document>
</kml>`;
    zip.file('doc.kml', kml);
    return zip.generateAsync({ type: 'blob', mimeType: 'application/vnd.google-earth.kmz' });
  }

  // --------------------------------------------------------------------------
  // 7. SUBIDA DIRECTA A GOOGLE DRIVE VÍA APPS SCRIPT (SIN PREFLIGHT CORS)
  // --------------------------------------------------------------------------
  function blobToBase64(blob) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const res = String(reader.result || '');
        const idx = res.indexOf(',');
        resolve(idx >= 0 ? res.slice(idx + 1) : res);
      };
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(blob);
    });
  }

  async function testDriveConnection(scriptUrl) {
    const url = normalizeScriptUrl(scriptUrl);
    if (!url) throw new Error('Ingresa tu URL de Google Apps Script (/exec).');
    const res = await fetch(url, { method: 'GET', redirect: 'follow' });
    const txt = await res.text();
    let data;
    try {
      data = JSON.parse(txt);
    } catch {
      throw new Error('Google devolvió HTML en lugar de JSON. Verifica "Quién tiene acceso: Cualquier persona".');
    }
    if (!data || !data.ok) throw new Error((data && data.error) || 'Respuesta inválida del Script.');
    return data;
  }

  async function uploadRecordToDrive(record, prefs) {
    const url = normalizeScriptUrl(prefs.scriptUrl);
    if (!url || !prefs.teamCode) return { ok: false, error: 'Configura la URL de Drive y la clave privada en Ajustes.' };

    const photoBase64 = await blobToBase64(record.jpegBlob);
    let kmzBase64 = null;
    if (record.generateKmz && Number.isFinite(record.latitude) && Number.isFinite(record.longitude)) {
      const kmzBlob = record.kmzBlob || (await buildPhotoKmzBlob(record));
      kmzBase64 = await blobToBase64(kmzBlob);
    }

    const payload = {
      teamCode: prefs.teamCode,
      project: record.project,
      author: record.author,
      note: record.note,
      capturedAt: record.capturedAtIso,
      latitude: record.latitude,
      longitude: record.longitude,
      altitude: record.altitude,
      utmFormatted: record.utmFormatted,
      compassDeg: record.compassDeg,
      compassCardinal: record.compassCardinal,
      address: record.address,
      photoBase64,
      kmzBase64
    };

    // text/plain evita el preflight OPTIONS que Google Apps Script rechaza en navegadores
    const res = await fetch(url, {
      method: 'POST',
      redirect: 'follow',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(payload)
    });

    const txt = await res.text();
    let data;
    try {
      data = JSON.parse(txt);
    } catch {
      return { ok: false, error: 'Respuesta no JSON del Script (HTTP ' + res.status + ').' };
    }
    if (!data || !data.ok) {
      return { ok: false, error: (data && data.error) || 'Error al subir a Drive.' };
    }
    return {
      ok: true,
      driveWebLink: data.photo ? data.photo.driveWebLink : '',
      kmzDriveWebLink: data.photo ? data.photo.kmzDriveWebLink : ''
    };
  }

  // --------------------------------------------------------------------------
  // 8. GEOCODIFICACIÓN INVERSA GRATUITA (SIN API KEY)
  // --------------------------------------------------------------------------
  async function reverseGeocodeEs(lat, lon) {
    try {
      const r = await fetch(
        `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${lat.toFixed(6)}&longitude=${lon.toFixed(6)}&localityLanguage=es`
      );
      if (!r.ok) return '';
      const d = await r.json();
      const parts = [d.locality || d.city, d.principalSubdivision, d.countryName].filter(Boolean);
      return parts.join(', ');
    } catch {
      return '';
    }
  }

  global.GeoNotaIOS = {
    loadPrefs,
    savePrefs,
    applyUrlAutoConfig,
    normalizeScriptUrl,
    wgs84ToUtm,
    headingToCardinalEs,
    createGpsKalmanFilter,
    savePhotoRecord,
    getAllPhotoRecords,
    getPhotoRecord,
    deletePhotoRecord,
    stampPhotoBlob,
    buildPhotoKmzBlob,
    buildMultiPhotoKmzBlob,
    testDriveConnection,
    uploadRecordToDrive,
    reverseGeocodeEs
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = global.GeoNotaIOS;
  }
})(typeof window !== 'undefined' ? window : globalThis);

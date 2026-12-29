/**
 * ============================================================================
 * GEO_UBI — Google Earth Pro Suite (100% Gratuito · Offline + PC/Render)
 * ============================================================================
 * Incluye:
 *  1. Paleta oficial de pines estilo Google Earth Pro (chinchetas 8 colores,
 *     gotas con símbolos ◆ ● ■ ★ y gotas numeradas 1-10 / A-Z) en SVG offline
 *     + URLs oficiales KML de Google Earth.
 *  2. Regla de medición geodésica multi-tramo (distancia m/km + azimut ° + rumbo).
 *  3. Perfil de elevación y pendiente (%) sobre rutas (Open-Meteo / Open-Elevation).
 *  4. Rutas (polilíneas), polígonos y círculos buffer con color/grosor/opacidad
 *     editables y organizados en carpetas ("Mis Lugares"), exportables a KML/KMZ.
 *  5. Círculo geodésico de radio exacto (Buffer) con área m²/ha y anillo de 64 vértices.
 *  6. Cuadrícula UTM dinámica sobre el mapa (Ver -> Cuadrícula).
 *  7. Grabación de recorrido GPS en vivo (Track) exportable a KML / GPX.
 *  8. Carga masiva de coordenadas UTM desde Excel / CSV.
 *  9. Etiquetas fijas sobre pines + Escala gráfica + Rosa de los vientos + Vista impresión.
 * ============================================================================
 */
(function (global) {
  'use strict';

  const EARTH_RADIUS_M = 6371008.8; // IUGG mean Earth radius (m)
  const WGS84_A = 6378137.0;
  const WGS84_F = 1 / 298.257223563;
  const WGS84_B = WGS84_A * (1 - WGS84_F);

  // ==========================================================================
  // 1. MOTOR GEODÉSICO DE ALTA PRECISIÓN (WGS84 / VINCENTY + ESFÉRICO FALLBACK)
  // ==========================================================================

  /**
   * Distancia geodésica y azimut inicial exactos sobre el elipsoide WGS84 (Vincenty inverso).
   * Precisión submilimétrica en distancia y < 0.0001° en azimut.
   */
  function vincentyInverse(lat1, lon1, lat2, lon2) {
    if (![lat1, lon1, lat2, lon2].every(Number.isFinite)) return { distanceM: 0, azimuthDeg: 0 };
    if (Math.abs(lat1 - lat2) < 1e-12 && Math.abs(lon1 - lon2) < 1e-12) return { distanceM: 0, azimuthDeg: 0 };

    const phi1 = (lat1 * Math.PI) / 180;
    const phi2 = (lat2 * Math.PI) / 180;
    const L = ((lon2 - lon1) * Math.PI) / 180;

    const U1 = Math.atan((1 - WGS84_F) * Math.tan(phi1));
    const U2 = Math.atan((1 - WGS84_F) * Math.tan(phi2));
    const sinU1 = Math.sin(U1), cosU1 = Math.cos(U1);
    const sinU2 = Math.sin(U2), cosU2 = Math.cos(U2);

    let lambda = L;
    let sinLambda = 0, cosLambda = 1;
    let sinSigma = 0, cosSigma = 0, sigma = 0, sinAlpha = 0, cosSqAlpha = 0, cos2SigmaM = 0;
    let iterLimit = 100;
    let lambdaPrev;

    do {
      sinLambda = Math.sin(lambda);
      cosLambda = Math.cos(lambda);
      const t1 = cosU2 * sinLambda;
      const t2 = cosU1 * sinU2 - sinU1 * cosU2 * cosLambda;
      sinSigma = Math.sqrt(t1 * t1 + t2 * t2);
      if (sinSigma === 0) return { distanceM: 0, azimuthDeg: 0 };
      cosSigma = sinU1 * sinU2 + cosU1 * cosU2 * cosLambda;
      sigma = Math.atan2(sinSigma, cosSigma);
      sinAlpha = (cosU1 * cosU2 * sinLambda) / sinSigma;
      cosSqAlpha = 1 - sinAlpha * sinAlpha;
      cos2SigmaM = cosSqAlpha !== 0 ? cosSigma - (2 * sinU1 * sinU2) / cosSqAlpha : 0;
      const C = (WGS84_F / 16) * cosSqAlpha * (4 + WGS84_F * (4 - 3 * cosSqAlpha));
      lambdaPrev = lambda;
      lambda =
        L +
        (1 - C) *
          WGS84_F *
          sinAlpha *
          (sigma + C * sinSigma * (cos2SigmaM + C * cosSigma * (-1 + 2 * cos2SigmaM * cos2SigmaM)));
    } while (Math.abs(lambda - lambdaPrev) > 1e-12 && --iterLimit > 0);

    if (iterLimit === 0) {
      const dLat = phi2 - phi1;
      const a = Math.sin(dLat / 2) ** 2 + Math.cos(phi1) * Math.cos(phi2) * Math.sin(L / 2) ** 2;
      const dist = 2 * EARTH_RADIUS_M * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
      const y = Math.sin(L) * Math.cos(phi2);
      const x = Math.cos(phi1) * Math.sin(phi2) - Math.sin(phi1) * Math.cos(phi2) * Math.cos(L);
      return { distanceM: dist, azimuthDeg: ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360 };
    }

    const uSq = (cosSqAlpha * (WGS84_A * WGS84_A - WGS84_B * WGS84_B)) / (WGS84_B * WGS84_B);
    const A = 1 + (uSq / 16384) * (4096 + uSq * (-768 + uSq * (320 - 175 * uSq)));
    const B = (uSq / 1024) * (256 + uSq * (-128 + uSq * (74 - 47 * uSq)));
    const deltaSigma =
      B *
      sinSigma *
      (cos2SigmaM +
        (B / 4) *
          (cosSigma * (-1 + 2 * cos2SigmaM * cos2SigmaM) -
            (B / 6) * cos2SigmaM * (-3 + 4 * sinSigma * sinSigma) * (-3 + 4 * cos2SigmaM * cos2SigmaM)));

    const alpha1 = Math.atan2(cosU2 * sinLambda, cosU1 * sinU2 - sinU1 * cosU2 * cosLambda);
    return {
      distanceM: WGS84_B * A * (sigma - deltaSigma),
      azimuthDeg: ((alpha1 * 180) / Math.PI + 360) % 360
    };
  }

  function geodesicDistanceMeters(lat1, lon1, lat2, lon2) {
    return vincentyInverse(lat1, lon1, lat2, lon2).distanceM;
  }

  /**
   * Azimut inicial exacto sobre el elipsoide WGS84 en grados [0, 360).
   */
  function forwardAzimuthDeg(lat1, lon1, lat2, lon2) {
    return vincentyInverse(lat1, lon1, lat2, lon2).azimuthDeg;
  }

  function azimuthToCardinalEs(deg) {
    const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SO', 'O', 'NO'];
    const idx = Math.round((((deg % 360) + 360) % 360) / 45) % 8;
    return dirs[idx];
  }

  /**
   * Punto destino exacto dado origen (lat, lon), azimut (grados) y distancia (metros)
   * usando la fórmula directa de Vincenty sobre el elipsoide WGS84.
   */
  function destinationPoint(lat, lon, bearingDeg, distanceM) {
    if (distanceM === 0) return { lat, lon };
    const phi1 = (lat * Math.PI) / 180;
    const lambda1 = (lon * Math.PI) / 180;
    const alpha1 = (bearingDeg * Math.PI) / 180;
    const sinAlpha1 = Math.sin(alpha1);
    const cosAlpha1 = Math.cos(alpha1);

    const tanU1 = (1 - WGS84_F) * Math.tan(phi1);
    const cosU1 = 1 / Math.sqrt(1 + tanU1 * tanU1);
    const sinU1 = tanU1 * cosU1;
    const sigma1 = Math.atan2(tanU1, cosAlpha1);
    const sinAlpha = cosU1 * sinAlpha1;
    const cosSqAlpha = 1 - sinAlpha * sinAlpha;
    const uSq = (cosSqAlpha * (WGS84_A * WGS84_A - WGS84_B * WGS84_B)) / (WGS84_B * WGS84_B);
    const A = 1 + (uSq / 16384) * (4096 + uSq * (-768 + uSq * (320 - 175 * uSq)));
    const B = (uSq / 1024) * (256 + uSq * (-128 + uSq * (74 - 47 * uSq)));

    let sigma = distanceM / (WGS84_B * A);
    let sigmaPrev;
    let sinSigma, cosSigma, cos2SigmaM;
    let guard = 100;
    do {
      cos2SigmaM = Math.cos(2 * sigma1 + sigma);
      sinSigma = Math.sin(sigma);
      cosSigma = Math.cos(sigma);
      const deltaSigma =
        B *
        sinSigma *
        (cos2SigmaM +
          (B / 4) *
            (cosSigma * (-1 + 2 * cos2SigmaM * cos2SigmaM) -
              (B / 6) * cos2SigmaM * (-3 + 4 * sinSigma * sinSigma) * (-3 + 4 * cos2SigmaM * cos2SigmaM)));
      sigmaPrev = sigma;
      sigma = distanceM / (WGS84_B * A) + deltaSigma;
    } while (Math.abs(sigma - sigmaPrev) > 1e-12 && --guard > 0);

    const tmp = sinU1 * sinSigma - cosU1 * cosSigma * cosAlpha1;
    const phi2 = Math.atan2(
      sinU1 * cosSigma + cosU1 * sinSigma * cosAlpha1,
      (1 - WGS84_F) * Math.sqrt(sinAlpha * sinAlpha + tmp * tmp)
    );
    const lambda = Math.atan2(sinSigma * sinAlpha1, cosU1 * cosSigma - sinU1 * sinSigma * cosAlpha1);
    const C = (WGS84_F / 16) * cosSqAlpha * (4 + WGS84_F * (4 - 3 * cosSqAlpha));
    const L =
      lambda -
      (1 - C) *
        WGS84_F *
        sinAlpha *
        (sigma + C * sinSigma * (cos2SigmaM + C * cosSigma * (-1 + 2 * cos2SigmaM * cos2SigmaM)));

    let lon2 = ((lambda1 + L) * 180) / Math.PI;
    lon2 = ((lon2 + 540) % 360) - 180;
    return { lat: (phi2 * 180) / Math.PI, lon: lon2 };
  }

  /**
   * Genera un anillo geodésico cerrado de N vértices para un círculo buffer de radio exacto.
   */
  function buildGeodesicCircleRing(centerLat, centerLon, radiusM, segments = 64) {
    const ring = [];
    const n = Math.max(12, segments);
    for (let i = 0; i < n; i++) {
      const bearing = (i * 360) / n;
      const pt = destinationPoint(centerLat, centerLon, bearing, radiusM);
      ring.push([pt.lat, pt.lon]);
    }
    return ring;
  }

  /**
   * Remuestrea una polilínea [[lat, lon], ...] en N muestras equiespaciadas por distancia geodésica.
   */
  function resamplePolyline(coords, maxSamples = 36) {
    if (!coords || coords.length === 0) return [];
    if (coords.length === 1) {
      return [{ lat: coords[0][0], lon: coords[0][1], distM: 0 }];
    }

    const cum = [0];
    let total = 0;
    for (let i = 1; i < coords.length; i++) {
      total += geodesicDistanceMeters(coords[i - 1][0], coords[i - 1][1], coords[i][0], coords[i][1]);
      cum.push(total);
    }

    if (total === 0) {
      return [{ lat: coords[0][0], lon: coords[0][1], distM: 0 }];
    }

    const count = Math.max(2, Math.min(maxSamples, Math.max(coords.length, 24)));
    const samples = [];
    for (let s = 0; s < count; s++) {
      const target = (total * s) / (count - 1);
      let segIdx = 0;
      while (segIdx < cum.length - 2 && cum[segIdx + 1] < target) {
        segIdx++;
      }
      const d0 = cum[segIdx];
      const d1 = cum[segIdx + 1];
      const t = d1 > d0 ? Math.max(0, Math.min(1, (target - d0) / (d1 - d0))) : 0;
      const lat = coords[segIdx][0] + t * (coords[segIdx + 1][0] - coords[segIdx][0]);
      const lon = coords[segIdx][1] + t * (coords[segIdx + 1][1] - coords[segIdx][1]);
      samples.push({ lat, lon, distM: target });
    }
    return samples;
  }

  /**
   * Calcula estadísticas de elevación y pendiente (%) a partir de muestras [{distM, elevM}].
   */
  function computeElevationStats(samples) {
    if (!samples || samples.length === 0) {
      return { minM: 0, maxM: 0, startM: 0, endM: 0, netDeltaM: 0, gainM: 0, lossM: 0, totalDistM: 0, avgSlopePct: 0, maxSlopePct: 0 };
    }
    let minM = Infinity, maxM = -Infinity, gainM = 0, lossM = 0, maxSlopePct = 0;
    for (let i = 0; i < samples.length; i++) {
      const e = Number(samples[i].elevM);
      if (e < minM) minM = e;
      if (e > maxM) maxM = e;
      if (i > 0) {
        const de = e - Number(samples[i - 1].elevM);
        const dd = Number(samples[i].distM) - Number(samples[i - 1].distM);
        if (de > 0) gainM += de;
        else lossM += Math.abs(de);
        if (dd > 0.5) {
          const slope = (Math.abs(de) / dd) * 100;
          if (slope > maxSlopePct) maxSlopePct = slope;
        }
      }
    }
    const startM = Number(samples[0].elevM);
    const endM = Number(samples[samples.length - 1].elevM);
    const netDeltaM = endM - startM;
    const totalDistM = Number(samples[samples.length - 1].distM) || 0;
    const avgSlopePct = totalDistM > 0.5 ? (Math.abs(netDeltaM) / totalDistM) * 100 : 0;
    return { minM, maxM, startM, endM, netDeltaM, gainM, lossM, totalDistM, avgSlopePct, maxSlopePct };
  }

  /**
   * Convierte color CSS #RRGGBB + opacidad [0..1] a formato KML aabbggrr.
   */
  function cssHexToKmlColor(hex, opacity = 1) {
    const clean = String(hex || '#f59e0b').replace('#', '').trim();
    const full = clean.length === 3
      ? clean[0] + clean[0] + clean[1] + clean[1] + clean[2] + clean[2]
      : clean.padEnd(6, '0').slice(0, 6);
    const r = full.slice(0, 2);
    const g = full.slice(2, 4);
    const b = full.slice(4, 6);
    const a = Math.round(Math.max(0, Math.min(1, opacity)) * 255)
      .toString(16)
      .padStart(2, '0');
    return (a + b + g + r).toLowerCase();
  }

  /**
   * Parsea texto pegado desde Excel o archivo CSV con coordenadas UTM.
   * Soporta:
   *   - "Nombre<TAB>Este<TAB>Norte[<TAB>Zona]"
   *   - "Este<TAB>Norte" (auto-nombra Punto_1, Punto_2...)
   *   - Separadores: tabulador, punto y coma, coma (cuando no es decimal) o múltiples espacios.
   */
  function parseBulkUtmText(rawText, defaultZone = 18) {
    const lines = String(rawText || '')
      .split(/\r?\n/)
      .map(l => l.trim())
      .filter(Boolean);

    const parsed = [];
    const errors = [];

    function parseNumToken(tok) {
      if (tok === undefined || tok === null) return NaN;
      let s = String(tok).trim();
      if (!s) return NaN;
      // Si tiene coma y punto (ej. 285,123.45), quitar separador de miles
      if (s.includes(',') && s.includes('.')) {
        if (s.lastIndexOf(',') < s.lastIndexOf('.')) {
          s = s.replace(/,/g, '');
        } else {
          s = s.replace(/\./g, '').replace(',', '.');
        }
      } else if (s.includes(',') && !s.includes('.')) {
        s = s.replace(',', '.');
      }
      if (!/^-?\d+(\.\d+)?$/.test(s)) return NaN;
      return Number(s);
    }

    lines.forEach((line, idx) => {
      let cols;
      if (line.includes('\t')) cols = line.split('\t').map(s => s.trim());
      else if (line.includes(';')) cols = line.split(';').map(s => s.trim());
      else if (line.includes(',')) cols = line.split(',').map(s => s.trim());
      else cols = line.split(/\s+/);

      cols = cols.filter(c => c !== '');
      if (cols.length < 2) return;

      // Detectar encabezado (ej. "Nombre, Este, Norte")
      const lowerLine = line.toLowerCase();
      if (idx === 0 && (lowerLine.includes('este') || lowerLine.includes('norte') || lowerLine.includes('easting'))) {
        return;
      }

      let name = '';
      let east = NaN;
      let north = NaN;
      let zone = defaultZone;

      // Caso A: primeros 2 campos son números -> Este, Norte [, Zona]
      const n0 = parseNumToken(cols[0]);
      const n1 = parseNumToken(cols[1]);
      if (Number.isFinite(n0) && Number.isFinite(n1) && n0 >= 100000 && n0 <= 900000 && n1 >= 1000000 && n1 <= 10000000) {
        name = `Punto_${parsed.length + 1}`;
        east = n0;
        north = n1;
        if (cols[2]) {
          const z = parseInt(cols[2], 10);
          if (z >= 1 && z <= 60) zone = z;
        }
      } else if (cols.length >= 3) {
        // Caso B: Nombre, Este, Norte [, Zona]
        name = cols[0];
        east = parseNumToken(cols[1]);
        north = parseNumToken(cols[2]);
        if (cols[3]) {
          const z = parseInt(cols[3], 10);
          if (z >= 1 && z <= 60) zone = z;
        }
      }

      if (Number.isFinite(east) && Number.isFinite(north) && east >= 100000 && east <= 900000 && north >= 0 && north <= 10000000) {
        parsed.push({
          name: name || `Punto_${parsed.length + 1}`,
          east: Number(east.toFixed(3)),
          north: Number(north.toFixed(3)),
          zone
        });
      } else {
        errors.push(`Línea ${idx + 1}: "${line.slice(0, 50)}"`);
      }
    });

    return { points: parsed, errors };
  }

  // ==========================================================================
  // 2. PALETA OFICIAL DE PINES ESTILO GOOGLE EARTH PRO (SVG OFFLINE + KML URL)
  // ==========================================================================
  const GE_PUSHPINS = [
    { id: 'ge_push_ylw',   group: 'pushpin', label: 'Chincheta Amarilla', color: '#facc15', stroke: '#713f12', kmlIcon: 'http://maps.google.com/mapfiles/kml/pushpin/ylw-pushpin.png' },
    { id: 'ge_push_blue',  group: 'pushpin', label: 'Chincheta Azul',     color: '#3b82f6', stroke: '#1e3a8a', kmlIcon: 'http://maps.google.com/mapfiles/kml/pushpin/blue-pushpin.png' },
    { id: 'ge_push_grn',   group: 'pushpin', label: 'Chincheta Verde',    color: '#22c55e', stroke: '#14532d', kmlIcon: 'http://maps.google.com/mapfiles/kml/pushpin/grn-pushpin.png' },
    { id: 'ge_push_ltblu', group: 'pushpin', label: 'Chincheta Celeste',  color: '#38bdf8', stroke: '#0c4a6e', kmlIcon: 'http://maps.google.com/mapfiles/kml/pushpin/ltblu-pushpin.png' },
    { id: 'ge_push_pink',  group: 'pushpin', label: 'Chincheta Rosa',     color: '#ec4899', stroke: '#831843', kmlIcon: 'http://maps.google.com/mapfiles/kml/pushpin/pink-pushpin.png' },
    { id: 'ge_push_purp',  group: 'pushpin', label: 'Chincheta Morada',   color: '#8b5cf6', stroke: '#4c1d95', kmlIcon: 'http://maps.google.com/mapfiles/kml/pushpin/purple-pushpin.png' },
    { id: 'ge_push_red',   group: 'pushpin', label: 'Chincheta Roja',     color: '#ef4444', stroke: '#7f1d1d', kmlIcon: 'http://maps.google.com/mapfiles/kml/pushpin/red-pushpin.png' },
    { id: 'ge_push_wht',   group: 'pushpin', label: 'Chincheta Blanca',   color: '#f8fafc', stroke: '#334155', kmlIcon: 'http://maps.google.com/mapfiles/kml/pushpin/wht-pushpin.png' }
  ];

  const GE_PADDLE_COLORS = [
    { key: 'blu',    name: 'Azul',     hex: '#60a5fa' },
    { key: 'grn',    name: 'Verde',    hex: '#4ade80' },
    { key: 'pink',   name: 'Rosa',     hex: '#f472b6' },
    { key: 'ylw',    name: 'Amarillo', hex: '#fde047' },
    { key: 'red',    name: 'Rojo',     hex: '#f87171' },
    { key: 'purple', name: 'Morado',   hex: '#a78bfa' }
  ];

  const GE_PADDLE_SYMBOLS = [
    { key: 'diamond', name: 'Rombo' },
    { key: 'circle',  name: 'Círculo' },
    { key: 'square',  name: 'Cuadrado' },
    { key: 'stars',   name: 'Estrella' },
    { key: 'blank',   name: 'Liso' }
  ];

  const GE_SYMBOL_PADDLES = [];
  GE_PADDLE_COLORS.forEach(col => {
    GE_PADDLE_SYMBOLS.forEach(sym => {
      GE_SYMBOL_PADDLES.push({
        id: `ge_pad_${col.key}_${sym.key}`,
        group: 'symbol',
        label: `Pin ${col.name} (${sym.name})`,
        color: col.hex,
        symbol: sym.key,
        kmlIcon: `http://maps.google.com/mapfiles/kml/paddle/${col.key}-${sym.key}.png`
      });
    });
  });

  const GE_NUMBER_PADDLES = [];
  ['1','2','3','4','5','6','7','8','9','10','A','B','C','D','E','F','G','H','I','J','K','L','M','N','O','P','Q','R','S','T','U','V','W','X','Y','Z'].forEach(tok => {
    GE_NUMBER_PADDLES.push({
      id: `ge_lbl_${tok}`,
      group: 'label',
      label: `Pin ${tok}`,
      color: '#f87171',
      glyph: tok,
      kmlIcon: `http://maps.google.com/mapfiles/kml/paddle/${tok}.png`
    });
  });

  const ALL_GE_PINS = [...GE_PUSHPINS, ...GE_SYMBOL_PADDLES, ...GE_NUMBER_PADDLES];

  const LEGACY_PIN_MAP = {
    pin1: 'ge_push_red',
    pin2: 'ge_push_blue',
    pin3: 'ge_push_grn',
    pin4: 'ge_push_ylw',
    pin5: 'ge_pad_purple_diamond',
    pin6: 'ge_push_ltblu',
    pin7: 'ge_pad_ylw_stars',
    pin8: 'ge_pad_pink_square',
    general: 'ge_push_ylw'
  };

  function getGePinMeta(pinId) {
    const mapped = LEGACY_PIN_MAP[pinId] || pinId;
    return ALL_GE_PINS.find(p => p.id === mapped) || GE_PUSHPINS[0];
  }

  function renderGePinSvg(meta, size = 30) {
    if (!meta) meta = GE_PUSHPINS[0];
    if (meta.group === 'pushpin') {
      const c = meta.color;
      const st = meta.stroke || '#1e293b';
      return `<svg width="${size}" height="${size}" viewBox="0 0 36 36" xmlns="http://www.w3.org/2000/svg">
        <line x1="14" y1="24" x2="8.5" y2="33.5" stroke="#475569" stroke-width="2.4" stroke-linecap="round"/>
        <line x1="14" y1="24" x2="9.2" y2="32.6" stroke="#e2e8f0" stroke-width="0.9" stroke-linecap="round"/>
        <g transform="rotate(24 18 18)">
          <ellipse cx="18" cy="23.5" rx="7.8" ry="3.8" fill="${c}" stroke="${st}" stroke-width="1.5"/>
          <path d="M13.6 10.5 L22.4 10.5 L20.8 22.5 L15.2 22.5 Z" fill="${c}" stroke="${st}" stroke-width="1.5" stroke-linejoin="round"/>
          <ellipse cx="18" cy="10.2" rx="6.2" ry="2.7" fill="${c}" stroke="${st}" stroke-width="1.5"/>
          <ellipse cx="16.5" cy="9.6" rx="2.4" ry="0.9" fill="#ffffff" opacity="0.45"/>
        </g>
      </svg>`;
    }

    // Gota clásica de Google Earth Pro (paddle) con contorno negro fino
    const c = meta.color || '#f87171';
    let inner = '';
    if (meta.group === 'label' && meta.glyph) {
      const fs = meta.glyph.length > 1 ? 10 : 12.5;
      inner = `<text x="18" y="17.5" text-anchor="middle" dominant-baseline="central" font-family="Arial,sans-serif" font-weight="800" font-size="${fs}" fill="#111827">${meta.glyph}</text>`;
    } else if (meta.symbol === 'diamond') {
      inner = `<polygon points="18,8.5 23.2,13.7 18,18.9 12.8,13.7" fill="#111827"/>`;
    } else if (meta.symbol === 'circle') {
      inner = `<circle cx="18" cy="13.7" r="4.5" fill="#111827"/>`;
    } else if (meta.symbol === 'square') {
      inner = `<rect x="13.8" y="9.5" width="8.4" height="8.4" fill="#111827"/>`;
    } else if (meta.symbol === 'stars') {
      inner = `<polygon points="18,8.2 19.6,12 23.8,12.3 20.6,15 21.6,19 18,16.8 14.4,19 15.4,15 12.2,12.3 16.4,12" fill="#111827"/>`;
    }

    return `<svg width="${size}" height="${size}" viewBox="0 0 36 36" xmlns="http://www.w3.org/2000/svg">
      <path d="M18 3 C11.4 3 7 7.6 7 13.6 C7 19.2 13.8 24.4 16.8 32.8 C17.3 34.2 18.7 34.2 19.2 32.8 C22.2 24.4 29 19.2 29 13.6 C29 7.6 24.6 3 18 3 Z" fill="${c}" stroke="#111827" stroke-width="1.8" stroke-linejoin="round"/>
      ${inner}
    </svg>`;
  }

  // ==========================================================================
  // 3. GENERACIÓN DE KML / GPX COMPLETO CON CARPETAS ("MIS LUGARES")
  // ==========================================================================
  function escXml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&apos;');
  }

  function buildFullEarthKml({ docName, points = [], geometries = [], savedPolygon = null }) {
    const usedPinIds = new Set();
    points.forEach(pt => usedPinIds.add(getGePinMeta(pt.pinType).id));

    let stylesXml = '';
    usedPinIds.forEach(pid => {
      const meta = getGePinMeta(pid);
      stylesXml += `
    <Style id="pin_${escXml(meta.id)}">
      <IconStyle>
        <scale>1.15</scale>
        <Icon><href>${escXml(meta.kmlIcon)}</href></Icon>
      </IconStyle>
      <LabelStyle><scale>0.9</scale></LabelStyle>
    </Style>`;
    });

    geometries.forEach((g, i) => {
      const lineCol = cssHexToKmlColor(g.color || '#2563eb', 1);
      const fillCol = cssHexToKmlColor(g.color || '#2563eb', g.fillOpacity ?? 0.25);
      stylesXml += `
    <Style id="geom_${i}">
      <LineStyle><color>${lineCol}</color><width>${Number(g.weight) || 3}</width></LineStyle>
      <PolyStyle><color>${fillCol}</color></PolyStyle>
    </Style>`;
    });

    stylesXml += `
    <Style id="jushrPoly">
      <LineStyle><color>ff699605</color><width>3</width></LineStyle>
      <PolyStyle><color>4d81b910</color></PolyStyle>
    </Style>`;

    // Agrupar por carpetas (como "Mis lugares" de Google Earth)
    const folders = new Map();
    const pushToFolder = (folderName, xmlBlock) => {
      const key = String(folderName || 'Mis Lugares').trim() || 'Mis Lugares';
      if (!folders.has(key)) folders.set(key, []);
      folders.get(key).push(xmlBlock);
    };

    points.forEach(pt => {
      const meta = getGePinMeta(pt.pinType);
      const block = `
      <Placemark>
        <name><![CDATA[${pt.name || 'Punto'}]]></name>
        <description><![CDATA[Pin: ${meta.label} | UTM: Este ${Number(pt.east).toFixed(3)}, Norte ${Number(pt.north).toFixed(3)} (Zona ${pt.zone || 18}S WGS84)]]></description>
        <styleUrl>#pin_${escXml(meta.id)}</styleUrl>
        <Point><coordinates>${pt.lon},${pt.lat},0</coordinates></Point>
      </Placemark>`;
      pushToFolder(pt.folder || 'Puntos Guardados', block);
    });

    geometries.forEach((g, i) => {
      if (!g.coords || g.coords.length < 2) return;
      if (g.kind === 'route' || g.kind === 'track') {
        const coordStr = g.coords.map(c => `${c[1]},${c[0]},${c[2] || 0}`).join(' ');
        const block = `
      <Placemark>
        <name><![CDATA[${g.name || 'Ruta'}]]></name>
        <description><![CDATA[${g.description || ''}]]></description>
        <styleUrl>#geom_${i}</styleUrl>
        <LineString><tessellate>1</tessellate><coordinates>${coordStr}</coordinates></LineString>
      </Placemark>`;
        pushToFolder(g.folder || (g.kind === 'track' ? 'Tracks GPS' : 'Rutas y Canales'), block);
      } else if (g.kind === 'polygon' || g.kind === 'buffer') {
        const ring = [...g.coords, g.coords[0]].map(c => `${c[1]},${c[0]},0`).join(' ');
        const block = `
      <Placemark>
        <name><![CDATA[${g.name || 'Polígono'}]]></name>
        <description><![CDATA[${g.description || ''}]]></description>
        <styleUrl>#geom_${i}</styleUrl>
        <Polygon><tessellate>1</tessellate><outerBoundaryIs><LinearRing><coordinates>${ring}</coordinates></LinearRing></outerBoundaryIs></Polygon>
      </Placemark>`;
        pushToFolder(g.folder || (g.kind === 'buffer' ? 'Círculos Buffer' : 'Polígonos'), block);
      }
    });

    if (savedPolygon && savedPolygon.coords && savedPolygon.coords.length >= 3) {
      const ring = [...savedPolygon.coords, savedPolygon.coords[0]].map(c => `${c[1]},${c[0]},0`).join(' ');
      pushToFolder(
        'Polígonos',
        `
      <Placemark>
        <name><![CDATA[${savedPolygon.name || 'Polígono_JUSHMRCB'}]]></name>
        <description><![CDATA[${savedPolygon.description || ''}]]></description>
        <styleUrl>#jushrPoly</styleUrl>
        <Polygon><tessellate>1</tessellate><outerBoundaryIs><LinearRing><coordinates>${ring}</coordinates></LinearRing></outerBoundaryIs></Polygon>
      </Placemark>`
      );
    }

    let foldersXml = '';
    folders.forEach((items, fname) => {
      foldersXml += `
    <Folder>
      <name><![CDATA[${fname}]]></name>${items.join('')}
    </Folder>`;
    });

    return `<?xml version="1.0" encoding="UTF-8"?>
<kml xmlns="http://www.opengis.net/kml/2.2">
  <Document>
    <name><![CDATA[${docName || 'GEO_UBI_JUSHMRCB'}]]></name>
    <description>Exportado desde GEO_UBI JUSHMRCB (Google Earth Pro Suite)</description>${stylesXml}${foldersXml}
  </Document>
</kml>`;
  }

  function buildTrackGpx(name, trackPoints) {
    const trkpts = (trackPoints || [])
      .map(p => {
        const ele = Number.isFinite(p.alt) ? `<ele>${p.alt.toFixed(1)}</ele>` : '';
        const time = p.time ? `<time>${escXml(p.time)}</time>` : '';
        return `      <trkpt lat="${p.lat.toFixed(7)}" lon="${p.lon.toFixed(7)}">${ele}${time}</trkpt>`;
      })
      .join('\n');
    return `<?xml version="1.0" encoding="UTF-8"?>
<gpx version="1.1" creator="GEO_UBI JUSHMRCB" xmlns="http://www.topografix.com/GPX/1/1">
  <trk>
    <name>${escXml(name || 'Track_GEO_UBI')}</name>
    <trkseg>
${trkpts}
    </trkseg>
  </trk>
</gpx>`;
  }

  // Exportar API pública (funciona en navegador y en Node.js para pruebas unitarias)
  const GeoEarthPro = {
    geodesicDistanceMeters,
    forwardAzimuthDeg,
    azimuthToCardinalEs,
    destinationPoint,
    buildGeodesicCircleRing,
    resamplePolyline,
    computeElevationStats,
    cssHexToKmlColor,
    parseBulkUtmText,
    GE_PUSHPINS,
    GE_SYMBOL_PADDLES,
    GE_NUMBER_PADDLES,
    ALL_GE_PINS,
    getGePinMeta,
    renderGePinSvg,
    buildFullEarthKml,
    buildTrackGpx
  };

  global.GeoEarthPro = GeoEarthPro;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = GeoEarthPro;
  }
})(typeof window !== 'undefined' ? window : globalThis);

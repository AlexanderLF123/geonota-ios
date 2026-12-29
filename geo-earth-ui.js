/**
 * ============================================================================
 * GEO_UBI — Controlador UI de Google Earth Pro Suite
 * ============================================================================
 * Conecta las funciones matemáticas verificadas de GeoEarthPro con el mapa
 * Leaflet de GEO_UBI (APK Android + Calendario_jushmrcb PC/Render).
 * ============================================================================
 */
(function () {
  'use strict';

  const GE = window.GeoEarthPro;
  if (!GE || typeof map === 'undefined') return;

  // --------------------------------------------------------------------------
  // 1. ESTILOS CSS DINÁMICOS PARA HERRAMIENTAS GOOGLE EARTH PRO
  // --------------------------------------------------------------------------
  const styleEl = document.createElement('style');
  styleEl.textContent = `
    /* Paleta estilo Google Earth Pro (3 pestañas compactas) */
    .ge-pin-tabs {
      display: flex;
      gap: 4px;
      margin: 6px 0;
    }
    .ge-pin-tab {
      flex: 1;
      padding: 5px 4px;
      border-radius: 8px;
      border: 1px solid #cbd5e1;
      background: #f1f5f9;
      color: #334155;
      font-size: 10.5px;
      font-weight: 700;
      cursor: pointer;
    }
    .ge-pin-tab.active {
      background: #0f172a;
      color: #fde68a;
      border-color: #0f172a;
    }
    .ge-pin-grid {
      display: grid;
      grid-template-columns: repeat(6, 1fr);
      gap: 4px;
      max-height: 148px;
      overflow-y: auto;
      padding: 5px;
      background: #f8fafc;
      border: 1px solid #cbd5e1;
      border-radius: 10px;
    }
    .ge-pin-cell {
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 4px 2px;
      border-radius: 7px;
      border: 1.5px solid transparent;
      background: #ffffff;
      cursor: pointer;
      transition: transform 0.12s, border-color 0.12s;
    }
    .ge-pin-cell:hover {
      transform: scale(1.1);
      border-color: #94a3b8;
    }
    .ge-pin-cell.selected {
      background: #dbeafe;
      border-color: #2563eb;
      box-shadow: 0 0 0 2px rgba(37,99,235,0.22);
    }
    .ge-pin-current-bar {
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 6px 8px;
      border-radius: 9px;
      background: #eff6ff;
      border: 1px solid #bfdbfe;
      font-size: 11.5px;
      font-weight: 700;
      color: #1e3a8a;
      margin-bottom: 4px;
    }

    /* Etiqueta permanente sobre pines */
    .ge-fixed-label {
      background: rgba(15, 23, 42, 0.86) !important;
      border: 1px solid rgba(255,255,255,0.28) !important;
      color: #ffffff !important;
      font-size: 10.5px !important;
      font-weight: 700 !important;
      padding: 2px 6px !important;
      border-radius: 6px !important;
      box-shadow: 0 2px 6px rgba(0,0,0,0.35) !important;
      white-space: nowrap !important;
    }
    .ge-fixed-label::before {
      display: none !important;
    }

    /* Cuadrícula UTM etiquetas */
    .utm-grid-label {
      background: rgba(15, 23, 42, 0.72);
      color: #fde68a;
      font-family: ui-monospace, monospace;
      font-size: 9.5px;
      font-weight: 700;
      padding: 1px 4px;
      border-radius: 4px;
      white-space: nowrap;
      border: 1px solid rgba(253,230,138,0.35);
      pointer-events: none;
    }

    /* Rosa de los vientos (Norte) */
    .ge-north-rose {
      position: absolute;
      bottom: 62px;
      right: 12px;
      z-index: 990;
      width: 42px;
      height: 42px;
      border-radius: 50%;
      background: rgba(15, 23, 42, 0.85);
      backdrop-filter: blur(8px);
      border: 1.5px solid rgba(255,255,255,0.28);
      box-shadow: 0 4px 12px rgba(0,0,0,0.35);
      display: flex;
      align-items: center;
      justify-content: center;
      pointer-events: none;
    }
    .leaflet-control-scale-line {
      background: rgba(15, 23, 42, 0.85) !important;
      color: #f8fafc !important;
      border-color: #f59e0b !important;
      font-weight: 700 !important;
      font-size: 10.5px !important;
      border-radius: 4px !important;
      padding: 2px 6px !important;
    }

    /* Barra flotante de Regla / Track GPS */
    .ge-floating-bar {
      position: fixed;
      bottom: 44px;
      left: 50%;
      transform: translateX(-50%);
      z-index: 1006;
      width: min(500px, calc(100vw - 20px));
      background: rgba(255, 255, 255, 0.97);
      backdrop-filter: blur(12px);
      border: 1.5px solid #2563eb;
      border-radius: 14px;
      box-shadow: 0 10px 30px rgba(15, 23, 42, 0.32);
      padding: 10px 12px;
      display: none;
      flex-direction: column;
      gap: 8px;
    }
    .ge-floating-bar.visible { display: flex; }
    .ge-floating-bar.track-bar { border-color: #dc2626; }
    .ge-bar-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
    }
    .ge-bar-title {
      font-size: 12.5px;
      font-weight: 800;
      color: #0f172a;
      display: flex;
      align-items: center;
      gap: 6px;
    }
    .ge-metrics-row {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 6px;
    }
    .ge-metric-card {
      background: #f1f5f9;
      border: 1px solid #cbd5e1;
      border-radius: 8px;
      padding: 5px 7px;
      text-align: center;
    }
    .ge-metric-card small {
      display: block;
      font-size: 9.5px;
      font-weight: 700;
      color: #475569;
      text-transform: uppercase;
    }
    .ge-metric-card strong {
      font-size: 12.5px;
      color: #0f172a;
      font-variant-numeric: tabular-nums;
    }
    .ge-style-row {
      display: flex;
      align-items: center;
      gap: 8px;
      font-size: 11px;
      color: #334155;
      flex-wrap: wrap;
    }
    .ge-style-row input[type="color"] {
      width: 28px;
      height: 24px;
      border: 1px solid #cbd5e1;
      border-radius: 6px;
      padding: 1px;
      cursor: pointer;
    }
    .ge-elev-svg {
      width: 100%;
      height: 210px;
      background: #0f172a;
      border-radius: 10px;
      display: block;
      cursor: crosshair;
    }
    .ge-geom-item {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 6px;
      background: #f8fafc;
      border: 1px solid #e2e8f0;
      border-radius: 9px;
      padding: 7px 9px;
      margin-bottom: 6px;
      font-size: 11.5px;
      cursor: pointer;
    }
    .ge-geom-item:hover {
      border-color: #2563eb;
      background: #eff6ff;
    }
    .ge-kml-layer-chip {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 6px;
      padding: 6px 8px;
      background: #f8fafc;
      border: 1px solid #cbd5e1;
      border-radius: 8px;
      margin-bottom: 5px;
      font-size: 11px;
    }

    /* Vista limpia para imprimir / exportar mapa */
    .ge-print-header { display: none; }
    @media print {
      .geo-topbar, .geo-drawer, .poly-toolbar, .ge-floating-bar, .leaflet-control-zoom {
        display: none !important;
      }
      .ge-print-header {
        display: flex !important;
        position: fixed;
        top: 8px;
        left: 12px;
        right: 12px;
        z-index: 2000;
        background: rgba(15, 23, 42, 0.92);
        color: #ffffff;
        padding: 8px 14px;
        border-radius: 10px;
        justify-content: space-between;
        font-size: 12px;
        font-weight: 700;
      }
    }
  `;
  document.head.appendChild(styleEl);

  // --------------------------------------------------------------------------
  // 2. ESCALA GRÁFICA MÉTRICA + ROSA DE LOS VIENTOS + ENCABEZADO IMPRESIÓN
  // --------------------------------------------------------------------------
  L.control.scale({ metric: true, imperial: false, position: 'bottomright', maxWidth: 160 }).addTo(map);

  const northRose = document.createElement('div');
  northRose.className = 'ge-north-rose';
  northRose.title = 'Norte Geográfico';
  northRose.innerHTML = `<svg width="30" height="30" viewBox="0 0 36 36" xmlns="http://www.w3.org/2000/svg">
    <polygon points="18,3 23,18 18,15 13,18" fill="#ef4444"/>
    <polygon points="18,33 23,18 18,21 13,18" fill="#cbd5e1"/>
    <text x="18" y="13" text-anchor="middle" font-family="Arial,sans-serif" font-weight="900" font-size="8" fill="#ffffff">N</text>
  </svg>`;
  document.body.appendChild(northRose);

  const printHeader = document.createElement('div');
  printHeader.className = 'ge-print-header';
  printHeader.id = 'gePrintHeader';
  printHeader.innerHTML = '<span>🗺️ GEO_UBI JUSHMRCB — Mapa Satelital</span><span id="gePrintDate"></span>';
  document.body.appendChild(printHeader);

  // --------------------------------------------------------------------------
  // 3. CAPAS LEAFLET PARA REGLA, GEOMETRÍAS, CUADRÍCULA UTM, TRACK Y ELEVACIÓN
  // --------------------------------------------------------------------------
  const rulerLayer = L.layerGroup().addTo(map);
  const savedGeomsLayer = L.layerGroup().addTo(map);
  const utmGridLayer = L.layerGroup();
  const trackLayer = L.layerGroup().addTo(map);
  const elevHoverLayer = L.layerGroup().addTo(map);
  const extraKmlLayers = []; // [{ id, name, layerGroup, bounds, visible, count }]

  const GEOMS_STORAGE_KEY = 'jush_saved_geometries_v1';
  let savedGeometries = [];
  try {
    savedGeometries = JSON.parse(localStorage.getItem(GEOMS_STORAGE_KEY) || '[]');
    if (!Array.isArray(savedGeometries)) savedGeometries = [];
  } catch {
    savedGeometries = [];
  }

  let fixedLabelsEnabled = localStorage.getItem('jush_fixed_labels') === '1';
  let utmGridEnabled = false;
  let rulerActive = false;
  let rulerPoints = []; // [[lat, lon], ...]
  let bufferPickMode = false;
  let trackRecording = false;
  let trackPaused = false;
  let trackPoints = []; // [{ lat, lon, alt, acc, time }]
  let trackStartMs = 0;
  let trackTimerId = null;

  // --------------------------------------------------------------------------
  // 4. INYECTAR BARRAS FLOTANTES Y MODALES NATIVOS <dialog closedby="any">
  // --------------------------------------------------------------------------
  const uiContainer = document.createElement('div');
  uiContainer.innerHTML = `
    <!-- BARRA FLOTANTE: REGLA DE MEDICIÓN / RUTA + AZIMUT -->
    <div class="ge-floating-bar" id="rulerToolbar">
      <div class="ge-bar-head">
        <div class="ge-bar-title">📏 Regla / Ruta y Azimut</div>
        <button type="button" class="geo-drawer-close" onclick="window.GeoEarthUI.closeRuler()" style="width:22px;height:22px;font-size:11px">✕</button>
      </div>
      <div class="ge-metrics-row">
        <div class="ge-metric-card"><small>Distancia Total</small><strong id="rulerTotalDist">0.0 m</strong></div>
        <div class="ge-metric-card"><small>Último Azimut</small><strong id="rulerLastAz">—</strong></div>
        <div class="ge-metric-card"><small>Vértices</small><strong id="rulerCount">0 pts</strong></div>
      </div>
      <div class="ge-style-row">
        <span>Color:</span><input type="color" id="rulerColor" value="#2563eb" onchange="window.GeoEarthUI.redrawRuler()">
        <span>Grosor:</span><input type="range" id="rulerWeight" min="2" max="8" value="4" style="width:65px" oninput="window.GeoEarthUI.redrawRuler()">
        <input type="text" id="rulerFolder" placeholder="Carpeta (ej. Canales)" value="Rutas y Canales" style="flex:1;min-width:110px;padding:3px 6px;border:1px solid #cbd5e1;border-radius:6px;font-size:11px">
      </div>
      <div class="poly-actions-row">
        <button type="button" class="poly-act-btn confirm" id="btnRulerElev" onclick="window.GeoEarthUI.openElevationForRuler()" disabled>📈 Perfil Elevación</button>
        <button type="button" class="poly-act-btn" id="btnRulerSave" onclick="window.GeoEarthUI.saveRulerAsRoute()" disabled>💾 Guardar Ruta</button>
        <button type="button" class="poly-act-btn" id="btnRulerUndo" onclick="window.GeoEarthUI.undoRuler()" disabled>↩️ Deshacer</button>
        <button type="button" class="poly-act-btn danger" id="btnRulerClear" onclick="window.GeoEarthUI.clearRuler()" disabled>🗑️ Limpiar</button>
      </div>
    </div>

    <!-- BARRA FLOTANTE: GRABACIÓN DE TRACK GPS EN VIVO -->
    <div class="ge-floating-bar track-bar" id="trackToolbar">
      <div class="ge-bar-head">
        <div class="ge-bar-title" id="trackTitleLabel">🔴 Grabando Track GPS</div>
        <button type="button" class="geo-drawer-close" onclick="window.GeoEarthUI.stopTrackUi()" style="width:22px;height:22px;font-size:11px">✕</button>
      </div>
      <div class="ge-metrics-row">
        <div class="ge-metric-card"><small>Recorrido</small><strong id="trackDistVal">0.0 m</strong></div>
        <div class="ge-metric-card"><small>Tiempo</small><strong id="trackTimeVal">00:00</strong></div>
        <div class="ge-metric-card"><small>Puntos</small><strong id="trackPtsVal">0</strong></div>
      </div>
      <div class="poly-actions-row">
        <button type="button" class="poly-act-btn" id="btnTrackPause" onclick="window.GeoEarthUI.togglePauseTrack()">⏸ Pausar</button>
        <button type="button" class="poly-act-btn confirm" onclick="window.GeoEarthUI.saveTrackToPlaces()">💾 Guardar Ruta</button>
        <button type="button" class="poly-act-btn" onclick="window.GeoEarthUI.exportTrackGpx()">🌍 GPX</button>
        <button type="button" class="poly-act-btn danger" onclick="window.GeoEarthUI.clearTrack()">🗑️ Borrar</button>
      </div>
    </div>

    <!-- MODAL: PERFIL DE ELEVACIÓN Y PENDIENTE (%) -->
    <dialog id="elevationDialog" class="geo-modal" closedby="any" aria-labelledby="elevDialogTitle" style="width:min(640px,calc(100vw - 20px))">
      <div class="geo-modal-head">
        <h1 id="elevDialogTitle">📈 Perfil de Elevación y Pendiente</h1>
        <button type="button" class="geo-modal-close" onclick="document.getElementById('elevationDialog').close()" aria-label="Cerrar">✕</button>
      </div>
      <div class="geo-modal-body">
        <div id="elevStatusMsg" style="font-size:12px;color:#475569;margin-bottom:8px">⏳ Consultando cotas topográficas...</div>
        <svg id="elevChartSvg" class="ge-elev-svg" viewBox="0 0 600 210"></svg>
        <div id="elevHoverReadout" style="font-size:11.5px;font-weight:700;color:#1e3a8a;margin:6px 0;min-height:18px">Pasa el cursor o toca el gráfico para ubicar la cota en el mapa.</div>
        <div class="ge-metrics-row" id="elevStatsGrid">
          <div class="ge-metric-card"><small>Mín / Máx (m s.n.m.)</small><strong id="elevMinMax">—</strong></div>
          <div class="ge-metric-card"><small>Desnivel Neto (Δh)</small><strong id="elevDelta">—</strong></div>
          <div class="ge-metric-card"><small>Pendiente Media / Máx</small><strong id="elevSlope">—</strong></div>
        </div>
        <div class="ge-metrics-row" style="margin-top:6px">
          <div class="ge-metric-card"><small>Cota Inicio → Fin</small><strong id="elevStartEnd">—</strong></div>
          <div class="ge-metric-card"><small>Ascenso / Descenso</small><strong id="elevGainLoss">—</strong></div>
          <div class="ge-metric-card"><small>Longitud Ruta</small><strong id="elevTotalLen">—</strong></div>
        </div>
      </div>
    </dialog>

    <!-- MODAL: CÍRCULO DE RADIO / BUFFER GEODÉSICO -->
    <dialog id="bufferDialog" class="geo-modal" closedby="any" aria-labelledby="bufferDialogTitle">
      <div class="geo-modal-head">
        <h1 id="bufferDialogTitle">⭕ Círculo de Radio / Buffer Geodésico</h1>
        <button type="button" class="geo-modal-close" onclick="document.getElementById('bufferDialog').close()" aria-label="Cerrar">✕</button>
      </div>
      <div class="geo-modal-body">
        <div class="form-group">
          <label for="bufName">Nombre del área de influencia</label>
          <input type="text" id="bufName" class="form-control" value="Buffer_100m" autofocus>
        </div>
        <div class="form-row">
          <div class="form-group">
            <label for="bufEast">Centro Este (X)</label>
            <input type="number" id="bufEast" class="form-control" step="any">
          </div>
          <div class="form-group">
            <label for="bufNorth">Centro Norte (Y)</label>
            <input type="number" id="bufNorth" class="form-control" step="any">
          </div>
        </div>
        <button type="button" class="geo-btn" onclick="window.GeoEarthUI.startPickBufferCenter()" style="width:100%;justify-content:center;margin-bottom:10px;background:#eff6ff;color:#1e40af;border-color:#93c5fd">
          🎯 Elegir centro haciendo clic en el mapa
        </button>
        <div class="form-row">
          <div class="form-group">
            <label for="bufRadius">Radio (metros)</label>
            <input type="number" id="bufRadius" class="form-control" value="100" min="1" step="any" oninput="window.GeoEarthUI.updateBufferPreviewStats()">
          </div>
          <div class="form-group">
            <label for="bufFolder">Carpeta</label>
            <input type="text" id="bufFolder" class="form-control" value="Círculos Buffer">
          </div>
        </div>
        <div style="display:flex;gap:5px;flex-wrap:wrap;margin-bottom:10px">
          ${[25, 50, 100, 250, 500, 1000].map(r => `<button type="button" class="poly-act-btn" onclick="document.getElementById('bufRadius').value=${r};document.getElementById('bufName').value='Buffer_${r}m';window.GeoEarthUI.updateBufferPreviewStats()">${r} m</button>`).join('')}
        </div>
        <div class="ge-style-row" style="margin-bottom:10px">
          <span>Color:</span><input type="color" id="bufColor" value="#dc2626">
          <span>Opacidad relleno:</span><input type="range" id="bufOpacity" min="5" max="75" value="22" style="width:90px">
        </div>
        <div class="drive-status-card ok" id="bufCalcSummary">Área exacta: 31,415.93 m² (3.1416 ha) · Perímetro: 628.3 m</div>
      </div>
      <div class="geo-modal-actions">
        <button type="button" class="geo-btn" onclick="document.getElementById('bufferDialog').close()">Cancelar</button>
        <button type="button" class="geo-btn btn-primary" onclick="window.GeoEarthUI.createBufferCircle()">⭕ Dibujar y Guardar</button>
      </div>
    </dialog>

    <!-- MODAL: CARGA MASIVA DE COORDENADAS UTM DESDE EXCEL / CSV -->
    <dialog id="bulkUtmDialog" class="geo-modal" closedby="any" aria-labelledby="bulkUtmTitle">
      <div class="geo-modal-head">
        <h1 id="bulkUtmTitle">📋 Importar Coordenadas UTM (Excel / CSV)</h1>
        <button type="button" class="geo-modal-close" onclick="document.getElementById('bulkUtmDialog').close()" aria-label="Cerrar">✕</button>
      </div>
      <div class="geo-modal-body">
        <div class="geo-modal-tip">
          Pega filas directo desde Excel (<code>Nombre &nbsp; Este &nbsp; Norte</code>) o selecciona un archivo <code>.csv</code>. Se usará el <strong>Pin de Google Earth</strong> activo.
        </div>
        <div class="form-row">
          <div class="form-group">
            <label for="bulkZone">Zona UTM por defecto</label>
            <select id="bulkZone" class="form-control">
              <option value="18" selected>18 Sur</option>
              <option value="17">17 Sur</option>
              <option value="19">19 Sur</option>
            </select>
          </div>
          <div class="form-group">
            <label for="bulkFolder">Carpeta destino</label>
            <input type="text" id="bulkFolder" class="form-control" value="Importados Excel">
          </div>
        </div>
        <div style="margin-bottom:8px">
          <input type="file" id="bulkCsvFileInput" accept=".csv,.txt" style="display:none" onchange="window.GeoEarthUI.handleCsvFile(event)">
          <button type="button" class="poly-act-btn" onclick="document.getElementById('bulkCsvFileInput').click()">📂 Cargar archivo .CSV / .TXT</button>
        </div>
        <textarea id="bulkUtmText" class="form-control" rows="7" placeholder="Ejemplo (pega directo desde Excel):&#10;Bocatoma_01&#9;285432.125&#9;8669123.450&#10;Compuerta_02&#9;285610.500&#9;8669290.100" oninput="window.GeoEarthUI.previewBulkUtm()" style="font-family:monospace;font-size:11.5px;height:auto"></textarea>
        <div id="bulkPreviewStatus" class="geo-modal-status info show" style="margin-top:8px">Pega tus coordenadas para validarlas antes de plotear.</div>
      </div>
      <div class="geo-modal-actions">
        <button type="button" class="geo-btn" onclick="document.getElementById('bulkUtmDialog').close()">Cancelar</button>
        <button type="button" class="geo-btn btn-primary" onclick="window.GeoEarthUI.commitBulkUtm()">📍 Plotear Puntos</button>
      </div>
    </dialog>
  `;
  document.body.appendChild(uiContainer);

  // Evitar propagación de clics al mapa en barras flotantes
  ['rulerToolbar', 'trackToolbar'].forEach(id => {
    const el = document.getElementById(id);
    if (el && L.DomEvent) {
      L.DomEvent.disableClickPropagation(el);
      L.DomEvent.disableScrollPropagation(el);
    }
  });

  // Fallback light-dismiss para los nuevos <dialog closedby="any">
  if (!('closedBy' in HTMLDialogElement.prototype)) {
    const outside = (e, d) => {
      const r = d.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };
    ['elevationDialog', 'bufferDialog', 'bulkUtmDialog'].forEach(id => {
      const d = document.getElementById(id);
      if (!d) return;
      let downOut = false;
      d.addEventListener('pointerdown', e => { downOut = outside(e, d); });
      d.addEventListener('pointerup', e => { if (downOut && outside(e, d)) d.close(); });
    });
  }

  // Limpiar punto resaltado de elevación al cerrar modal
  const elevDlg = document.getElementById('elevationDialog');
  if (elevDlg) {
    elevDlg.addEventListener('close', () => elevHoverLayer.clearLayers());
  }

  // --------------------------------------------------------------------------
  // 5. PALETA GOOGLE EARTH PRO (3 PESTAÑAS: CHINCHETAS / SÍMBOLOS / 1-10 A-Z)
  // --------------------------------------------------------------------------
  let activePinTab = 'pushpin';

  function renderGoogleEarthPinPicker() {
    const host = document.getElementById('pinPickerGrid');
    if (!host) return;
    host.className = '';
    const currentMeta = GE.getGePinMeta(window.selectedPinType || 'ge_push_ylw');
    const items = activePinTab === 'pushpin'
      ? GE.GE_PUSHPINS
      : activePinTab === 'symbol'
        ? GE.GE_SYMBOL_PADDLES
        : GE.GE_NUMBER_PADDLES;

    host.innerHTML = `
      <div class="ge-pin-current-bar">
        <span>${GE.renderGePinSvg(currentMeta, 24)}</span>
        <span style="flex:1">${currentMeta.label}</span>
      </div>
      <div class="ge-pin-tabs">
        <button type="button" class="ge-pin-tab ${activePinTab === 'pushpin' ? 'active' : ''}" onclick="window.GeoEarthUI.setPinTab('pushpin')">📌 Chinchetas</button>
        <button type="button" class="ge-pin-tab ${activePinTab === 'symbol' ? 'active' : ''}" onclick="window.GeoEarthUI.setPinTab('symbol')">📍 Símbolos</button>
        <button type="button" class="ge-pin-tab ${activePinTab === 'label' ? 'active' : ''}" onclick="window.GeoEarthUI.setPinTab('label')">🔢 1-10 / A-Z</button>
      </div>
      <div class="ge-pin-grid">
        ${items.map(p => `
          <button type="button" class="ge-pin-cell ${p.id === currentMeta.id ? 'selected' : ''}" onclick="seleccionarTipoPin('${p.id}')" title="${p.label}">
            ${GE.renderGePinSvg(p, 26)}
          </button>
        `).join('')}
      </div>
    `;
  }

  // --------------------------------------------------------------------------
  // 6. REGLA DE MEDICIÓN (DISTANCIA GEODÉSICA WGS84 + AZIMUT)
  // --------------------------------------------------------------------------
  function formatDist(m) {
    return m >= 1000
      ? (m / 1000).toLocaleString('es-PE', { minimumFractionDigits: 3, maximumFractionDigits: 3 }) + ' km'
      : m.toLocaleString('es-PE', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + ' m';
  }

  function redrawRuler() {
    rulerLayer.clearLayers();
    const color = document.getElementById('rulerColor')?.value || '#2563eb';
    const weight = Number(document.getElementById('rulerWeight')?.value || 4);

    let totalM = 0;
    let lastAz = null;

    if (rulerPoints.length >= 2) {
      L.polyline(rulerPoints, { color, weight, opacity: 0.92, dashArray: '8, 6' }).addTo(rulerLayer);
    }

    rulerPoints.forEach((pt, idx) => {
      if (idx > 0) {
        const segM = GE.geodesicDistanceMeters(rulerPoints[idx - 1][0], rulerPoints[idx - 1][1], pt[0], pt[1]);
        totalM += segM;
        lastAz = GE.forwardAzimuthDeg(rulerPoints[idx - 1][0], rulerPoints[idx - 1][1], pt[0], pt[1]);
        const midLat = (rulerPoints[idx - 1][0] + pt[0]) / 2;
        const midLon = (rulerPoints[idx - 1][1] + pt[1]) / 2;
        L.marker([midLat, midLon], {
          interactive: false,
          icon: L.divIcon({
            className: 'saved-pin-icon',
            html: `<div class="ge-fixed-label">${formatDist(segM)} · ${lastAz.toFixed(1)}° ${GE.azimuthToCardinalEs(lastAz)}</div>`,
            iconSize: [0, 0]
          })
        }).addTo(rulerLayer);
      }
      const m = L.circleMarker(pt, {
        radius: 6,
        fillColor: idx === 0 ? '#16a34a' : color,
        color: '#ffffff',
        weight: 2,
        fillOpacity: 1
      }).addTo(rulerLayer);
      m.bindTooltip(`V${idx + 1}: ${formatDist(totalM)}`, { direction: 'top', offset: [0, -6] });
    });

    document.getElementById('rulerTotalDist').textContent = formatDist(totalM);
    document.getElementById('rulerLastAz').textContent = lastAz !== null
      ? `${lastAz.toFixed(1)}° ${GE.azimuthToCardinalEs(lastAz)}`
      : '—';
    document.getElementById('rulerCount').textContent = `${rulerPoints.length} pts`;

    const hasLine = rulerPoints.length >= 2;
    document.getElementById('btnRulerElev').disabled = !hasLine;
    document.getElementById('btnRulerSave').disabled = !hasLine;
    document.getElementById('btnRulerUndo').disabled = rulerPoints.length === 0;
    document.getElementById('btnRulerClear').disabled = rulerPoints.length === 0;
  }

  function toggleRuler() {
    rulerActive = !rulerActive;
    if (rulerActive) {
      if (typeof polyDrawMode !== 'undefined' && polyDrawMode && typeof cerrarHerramientaPoligono === 'function') {
        cerrarHerramientaPoligono();
      }
      bufferPickMode = false;
    }
    const bar = document.getElementById('rulerToolbar');
    if (bar) bar.classList.toggle('visible', rulerActive);
    const btn = document.getElementById('btnRulerMode');
    if (btn) btn.classList.toggle('active', rulerActive);
    map.getContainer().style.cursor = rulerActive ? 'crosshair' : '';
    redrawRuler();
  }

  function closeRuler() {
    rulerActive = false;
    const bar = document.getElementById('rulerToolbar');
    if (bar) bar.classList.remove('visible');
    const btn = document.getElementById('btnRulerMode');
    if (btn) btn.classList.remove('active');
    map.getContainer().style.cursor = '';
  }

  function saveRulerAsRoute() {
    if (rulerPoints.length < 2) return;
    const name = prompt('Nombre de esta ruta o canal:', `Ruta_${savedGeometries.length + 1}`);
    if (!name) return;
    let totalM = 0;
    for (let i = 1; i < rulerPoints.length; i++) {
      totalM += GE.geodesicDistanceMeters(rulerPoints[i - 1][0], rulerPoints[i - 1][1], rulerPoints[i][0], rulerPoints[i][1]);
    }
    const firstAz = GE.forwardAzimuthDeg(rulerPoints[0][0], rulerPoints[0][1], rulerPoints[rulerPoints.length - 1][0], rulerPoints[rulerPoints.length - 1][1]);
    const color = document.getElementById('rulerColor')?.value || '#2563eb';
    const weight = Number(document.getElementById('rulerWeight')?.value || 4);
    const folder = (document.getElementById('rulerFolder')?.value || 'Rutas y Canales').trim();

    savedGeometries.push({
      id: 'g_' + Date.now(),
      kind: 'route',
      name,
      folder,
      color,
      weight,
      coords: rulerPoints.map(p => [p[0], p[1]]),
      lengthM: totalM,
      description: `Longitud: ${formatDist(totalM)} | Azimut gral: ${firstAz.toFixed(1)}° ${GE.azimuthToCardinalEs(firstAz)} | Vértices: ${rulerPoints.length}`
    });
    persistAndRenderGeometries();
    rulerPoints = [];
    redrawRuler();
    closeRuler();
    if (typeof switchSection === 'function') switchSection('export');
  }

  // --------------------------------------------------------------------------
  // 7. PERFIL DE ELEVACIÓN Y PENDIENTE (%) — OPEN-METEO / OPEN-ELEVATION
  // --------------------------------------------------------------------------
  async function fetchElevations(samples) {
    const lats = samples.map(s => s.lat.toFixed(6)).join(',');
    const lons = samples.map(s => s.lon.toFixed(6)).join(',');
    try {
      const r = await fetch(`https://api.open-meteo.com/v1/elevation?latitude=${lats}&longitude=${lons}`);
      if (r.ok) {
        const d = await r.json();
        if (Array.isArray(d.elevation) && d.elevation.length === samples.length) {
          return d.elevation.map(Number);
        }
      }
    } catch {}
    // Fallback: Open-Elevation
    const locParam = samples.map(s => `${s.lat.toFixed(6)},${s.lon.toFixed(6)}`).join('|');
    const r2 = await fetch(`https://api.open-elevation.com/api/v1/lookup?locations=${encodeURIComponent(locParam)}`);
    if (!r2.ok) throw new Error('No se pudo consultar el servicio gratuito de elevación (verifica conexión a internet).');
    const d2 = await r2.json();
    if (!d2.results || d2.results.length !== samples.length) throw new Error('Respuesta de elevación incompleta.');
    return d2.results.map(x => Number(x.elevation));
  }

  async function openElevationProfile(coords, title) {
    if (!coords || coords.length < 2) return;
    const dlg = document.getElementById('elevationDialog');
    const statusEl = document.getElementById('elevStatusMsg');
    const svg = document.getElementById('elevChartSvg');
    document.getElementById('elevDialogTitle').textContent = `📈 Perfil de Elevación — ${title || 'Ruta'}`;
    statusEl.textContent = '⏳ Consultando cotas topográficas DEM (Open-Meteo)...';
    svg.innerHTML = '';
    dlg.showModal();

    try {
      const baseSamples = GE.resamplePolyline(coords, 36);
      const elevs = await fetchElevations(baseSamples);
      const fullSamples = baseSamples.map((s, i) => ({ ...s, elevM: elevs[i] }));
      const st = GE.computeElevationStats(fullSamples);

      statusEl.textContent = `✅ ${fullSamples.length} muestras topográficas calculadas sobre ${formatDist(st.totalDistM)}`;
      document.getElementById('elevMinMax').textContent = `${st.minM.toFixed(1)} / ${st.maxM.toFixed(1)} m`;
      document.getElementById('elevDelta').textContent = `${st.netDeltaM >= 0 ? '+' : ''}${st.netDeltaM.toFixed(1)} m`;
      document.getElementById('elevSlope').textContent = `${st.avgSlopePct.toFixed(2)}% / ${st.maxSlopePct.toFixed(1)}%`;
      document.getElementById('elevStartEnd').textContent = `${st.startM.toFixed(1)} → ${st.endM.toFixed(1)} m`;
      document.getElementById('elevGainLoss').textContent = `+${st.gainM.toFixed(1)} / -${st.lossM.toFixed(1)} m`;
      document.getElementById('elevTotalLen').textContent = formatDist(st.totalDistM);

      renderElevationSvgChart(svg, fullSamples, st);
    } catch (err) {
      statusEl.textContent = '❌ ' + (err.message || String(err));
    }
  }

  function renderElevationSvgChart(svg, samples, st) {
    const W = 600, H = 210, padL = 48, padR = 16, padT = 18, padB = 30;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;
    const minE = st.minM - Math.max(2, (st.maxM - st.minM) * 0.12);
    const maxE = st.maxM + Math.max(2, (st.maxM - st.minM) * 0.12);
    const spanE = Math.max(1, maxE - minE);
    const maxD = Math.max(1, st.totalDistM);

    const pts = samples.map(s => {
      const x = padL + (s.distM / maxD) * plotW;
      const y = padT + plotH - ((s.elevM - minE) / spanE) * plotH;
      return { x, y, s };
    });

    const polyPoints = pts.map(p => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
    const areaPath = `M ${pts[0].x.toFixed(1)},${(padT + plotH).toFixed(1)} L ${pts.map(p => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' L ')} L ${pts[pts.length - 1].x.toFixed(1)},${(padT + plotH).toFixed(1)} Z`;

    let gridLines = '';
    for (let g = 0; g <= 4; g++) {
      const gy = padT + (plotH * g) / 4;
      const val = maxE - (spanE * g) / 4;
      gridLines += `<line x1="${padL}" y1="${gy}" x2="${W - padR}" y2="${gy}" stroke="#334155" stroke-dasharray="3,3" stroke-width="1"/>`;
      gridLines += `<text x="${padL - 6}" y="${gy + 3}" text-anchor="end" font-size="9.5" fill="#94a3b8">${val.toFixed(0)}m</text>`;
    }

    svg.innerHTML = `
      <defs>
        <linearGradient id="elevGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#38bdf8" stop-opacity="0.55"/>
          <stop offset="100%" stop-color="#0ea5e9" stop-opacity="0.05"/>
        </linearGradient>
      </defs>
      ${gridLines}
      <path d="${areaPath}" fill="url(#elevGrad)"/>
      <polyline points="${polyPoints}" fill="none" stroke="#38bdf8" stroke-width="2.5" stroke-linejoin="round"/>
      <line id="elevCursorLine" x1="-10" y1="${padT}" x2="-10" y2="${padT + plotH}" stroke="#f59e0b" stroke-width="1.5" stroke-dasharray="3,2"/>
      <circle id="elevCursorDot" cx="-10" cy="-10" r="5" fill="#f59e0b" stroke="#ffffff" stroke-width="2"/>
      <text x="${padL}" y="${H - 8}" font-size="9.5" fill="#cbd5e1">0 m</text>
      <text x="${padL + plotW / 2}" y="${H - 8}" text-anchor="middle" font-size="9.5" fill="#cbd5e1">${formatDist(maxD / 2)}</text>
      <text x="${W - padR}" y="${H - 8}" text-anchor="end" font-size="9.5" fill="#cbd5e1">${formatDist(maxD)}</text>
    `;

    const onMove = (clientX) => {
      const rect = svg.getBoundingClientRect();
      const relX = ((clientX - rect.left) / Math.max(1, rect.width)) * W;
      let nearest = pts[0];
      let bestDist = Infinity;
      for (const p of pts) {
        const d = Math.abs(p.x - relX);
        if (d < bestDist) { bestDist = d; nearest = p; }
      }
      const line = document.getElementById('elevCursorLine');
      const dot = document.getElementById('elevCursorDot');
      if (line) { line.setAttribute('x1', nearest.x); line.setAttribute('x2', nearest.x); }
      if (dot) { dot.setAttribute('cx', nearest.x); dot.setAttribute('cy', nearest.y); }
      document.getElementById('elevHoverReadout').textContent =
        `📍 Dist: ${formatDist(nearest.s.distM)} · Cota: ${nearest.s.elevM.toFixed(1)} m s.n.m. (${nearest.s.lat.toFixed(5)}, ${nearest.s.lon.toFixed(5)})`;

      elevHoverLayer.clearLayers();
      L.circleMarker([nearest.s.lat, nearest.s.lon], {
        radius: 7, fillColor: '#f59e0b', color: '#ffffff', weight: 2.5, fillOpacity: 1
      }).addTo(elevHoverLayer);
    };

    svg.onmousemove = (e) => onMove(e.clientX);
    svg.ontouchmove = (e) => { if (e.touches[0]) onMove(e.touches[0].clientX); };
  }

  // --------------------------------------------------------------------------
  // 8. CÍRCULO DE RADIO / BUFFER GEODÉSICO
  // --------------------------------------------------------------------------
  function openBufferDialog(prefillLat, prefillLon) {
    const center = (Number.isFinite(prefillLat) && Number.isFinite(prefillLon))
      ? { lat: prefillLat, lng: prefillLon }
      : map.getCenter();
    const utm = latLngToUtm(center.lat, center.lng, 18);
    document.getElementById('bufEast').value = utm.easting.toFixed(3);
    document.getElementById('bufNorth').value = utm.northing.toFixed(3);
    updateBufferPreviewStats();
    document.getElementById('bufferDialog').showModal();
  }

  function updateBufferPreviewStats() {
    const r = Math.max(1, Number(document.getElementById('bufRadius')?.value || 100));
    const areaM2 = Math.PI * r * r;
    const perimM = 2 * Math.PI * r;
    const el = document.getElementById('bufCalcSummary');
    if (el) {
      el.textContent = `Área exacta: ${formatAreaM2(areaM2)} (${formatAreaHa(areaM2)}) · Perímetro: ${formatDist(perimM)}`;
    }
  }

  function startPickBufferCenter() {
    document.getElementById('bufferDialog').close();
    bufferPickMode = true;
    closeRuler();
    map.getContainer().style.cursor = 'crosshair';
    alert('🎯 Haz clic en el mapa para fijar el centro del círculo buffer.');
  }

  function createBufferCircle() {
    const east = parseFloat(document.getElementById('bufEast').value);
    const north = parseFloat(document.getElementById('bufNorth').value);
    const radius = parseFloat(document.getElementById('bufRadius').value);
    const name = (document.getElementById('bufName').value || `Buffer_${radius}m`).trim();
    const folder = (document.getElementById('bufFolder').value || 'Círculos Buffer').trim();
    const color = document.getElementById('bufColor').value || '#dc2626';
    const fillOpacity = Math.max(0.05, Math.min(0.85, Number(document.getElementById('bufOpacity').value || 22) / 100));

    if (!Number.isFinite(east) || !Number.isFinite(north) || !Number.isFinite(radius) || radius <= 0) {
      alert('⚠️ Ingresa coordenadas y un radio válido en metros.');
      return;
    }

    const pos = utmToLatLng(east, north, 18, true);
    const ring = GE.buildGeodesicCircleRing(pos.lat, pos.lon, radius, 64);
    const areaM2 = Math.PI * radius * radius;
    const perimM = 2 * Math.PI * radius;

    savedGeometries.push({
      id: 'b_' + Date.now(),
      kind: 'buffer',
      name,
      folder,
      color,
      weight: 2.5,
      fillOpacity,
      radiusM: radius,
      center: [pos.lat, pos.lon],
      coords: ring,
      description: `Radio: ${radius} m | Área: ${formatAreaM2(areaM2)} (${formatAreaHa(areaM2)}) | Perímetro: ${formatDist(perimM)}`
    });
    persistAndRenderGeometries();
    document.getElementById('bufferDialog').close();
    map.fitBounds(L.latLngBounds(ring), { padding: [40, 40], maxZoom: 18 });
    if (typeof switchSection === 'function') switchSection('export');
  }

  // --------------------------------------------------------------------------
  // 9. CUADRÍCULA UTM DINÁMICA SOBRE EL MAPA (VER -> CUADRÍCULA)
  // --------------------------------------------------------------------------
  function drawUtmGrid() {
    utmGridLayer.clearLayers();
    if (!utmGridEnabled) return;

    const z = map.getZoom();
    let step = 10000;
    if (z >= 17) step = 50;
    else if (z >= 16) step = 100;
    else if (z >= 15) step = 200;
    else if (z >= 14) step = 500;
    else if (z >= 12) step = 1000;
    else if (z >= 10) step = 5000;

    const b = map.getBounds();
    const sw = latLngToUtm(b.getSouth(), b.getWest(), 18);
    const ne = latLngToUtm(b.getNorth(), b.getEast(), 18);

    const minE = Math.floor(Math.min(sw.easting, ne.easting) / step) * step;
    const maxE = Math.ceil(Math.max(sw.easting, ne.easting) / step) * step;
    const minN = Math.floor(Math.min(sw.northing, ne.northing) / step) * step;
    const maxN = Math.ceil(Math.max(sw.northing, ne.northing) / step) * step;

    if ((maxE - minE) / step > 45 || (maxN - minN) / step > 45) return;

    const lineStyle = { color: '#fde047', weight: 1, opacity: 0.48, interactive: false };
    const topN = ne.northing - (ne.northing - sw.northing) * 0.06;
    const leftE = sw.easting + (ne.easting - sw.easting) * 0.04;

    for (let e = minE; e <= maxE; e += step) {
      const p1 = utmToLatLng(e, minN, 18, true);
      const p2 = utmToLatLng(e, maxN, 18, true);
      L.polyline([[p1.lat, p1.lon], [p2.lat, p2.lon]], lineStyle).addTo(utmGridLayer);
      const lp = utmToLatLng(e, topN, 18, true);
      L.marker([lp.lat, lp.lon], {
        interactive: false,
        icon: L.divIcon({ className: 'saved-pin-icon', html: `<div class="utm-grid-label">${e}E</div>`, iconSize: [0, 0] })
      }).addTo(utmGridLayer);
    }

    for (let n = minN; n <= maxN; n += step) {
      const p1 = utmToLatLng(minE, n, 18, true);
      const p2 = utmToLatLng(maxE, n, 18, true);
      L.polyline([[p1.lat, p1.lon], [p2.lat, p2.lon]], lineStyle).addTo(utmGridLayer);
      const lp = utmToLatLng(leftE, n, 18, true);
      L.marker([lp.lat, lp.lon], {
        interactive: false,
        icon: L.divIcon({ className: 'saved-pin-icon', html: `<div class="utm-grid-label">${n}N</div>`, iconSize: [0, 0] })
      }).addTo(utmGridLayer);
    }
  }

  function toggleUtmGrid() {
    utmGridEnabled = !utmGridEnabled;
    if (utmGridEnabled) {
      utmGridLayer.addTo(map);
      drawUtmGrid();
    } else {
      map.removeLayer(utmGridLayer);
      utmGridLayer.clearLayers();
    }
    const btn = document.getElementById('btnUtmGrid');
    if (btn) btn.classList.toggle('active', utmGridEnabled);
  }

  map.on('moveend zoomend', () => {
    if (utmGridEnabled) drawUtmGrid();
  });

  // --------------------------------------------------------------------------
  // 10. GRABACIÓN DE RECORRIDO GPS EN VIVO (TRACK)
  // --------------------------------------------------------------------------
  function calcTrackDistanceM() {
    let total = 0;
    for (let i = 1; i < trackPoints.length; i++) {
      total += GE.geodesicDistanceMeters(trackPoints[i - 1].lat, trackPoints[i - 1].lon, trackPoints[i].lat, trackPoints[i].lon);
    }
    return total;
  }

  function updateTrackHud() {
    const dist = calcTrackDistanceM();
    document.getElementById('trackDistVal').textContent = formatDist(dist);
    document.getElementById('trackPtsVal').textContent = String(trackPoints.length);
    const elapsedSec = trackStartMs ? Math.floor((Date.now() - trackStartMs) / 1000) : 0;
    const mm = String(Math.floor(elapsedSec / 60)).padStart(2, '0');
    const ss = String(elapsedSec % 60).padStart(2, '0');
    document.getElementById('trackTimeVal').textContent = `${mm}:${ss}`;

    trackLayer.clearLayers();
    if (trackPoints.length >= 2) {
      L.polyline(trackPoints.map(p => [p.lat, p.lon]), { color: '#ef4444', weight: 4.5, opacity: 0.95 }).addTo(trackLayer);
    }
    if (trackPoints.length >= 1) {
      L.circleMarker([trackPoints[0].lat, trackPoints[0].lon], { radius: 6, fillColor: '#22c55e', color: '#fff', weight: 2, fillOpacity: 1 }).addTo(trackLayer);
    }
  }

  function toggleGpsTrack() {
    const bar = document.getElementById('trackToolbar');
    const btn = document.getElementById('btnGpsTrack');
    if (!trackRecording) {
      trackRecording = true;
      trackPaused = false;
      if (trackPoints.length === 0) trackStartMs = Date.now();
      bar.classList.add('visible');
      if (btn) btn.classList.add('active');
      document.getElementById('trackTitleLabel').textContent = '🔴 Grabando Track GPS';
      document.getElementById('btnTrackPause').textContent = '⏸ Pausar';
      if (typeof iniciarSeguimientoGpsContinuo === 'function') iniciarSeguimientoGpsContinuo(true);
      if (trackTimerId) clearInterval(trackTimerId);
      trackTimerId = setInterval(() => { if (trackRecording && !trackPaused) updateTrackHud(); }, 1000);
      updateTrackHud();
    } else {
      stopTrackUi();
    }
  }

  function stopTrackUi() {
    trackRecording = false;
    trackPaused = false;
    if (trackTimerId) { clearInterval(trackTimerId); trackTimerId = null; }
    document.getElementById('trackToolbar')?.classList.remove('visible');
    document.getElementById('btnGpsTrack')?.classList.remove('active');
  }

  function togglePauseTrack() {
    trackPaused = !trackPaused;
    document.getElementById('trackTitleLabel').textContent = trackPaused ? '⏸ Track en pausa' : '🔴 Grabando Track GPS';
    document.getElementById('btnTrackPause').textContent = trackPaused ? '▶ Reanudar' : '⏸ Pausar';
  }

  function onGpsFix(lat, lon, alt, acc) {
    if (!trackRecording || trackPaused) return;
    if (acc && acc > 30 && trackPoints.length > 0) return;
    if (trackPoints.length > 0) {
      const prev = trackPoints[trackPoints.length - 1];
      const moved = GE.geodesicDistanceMeters(prev.lat, prev.lon, lat, lon);
      if (moved < 3.0) return;
    }
    trackPoints.push({ lat, lon, alt: Number.isFinite(alt) ? alt : null, acc, time: new Date().toISOString() });
    updateTrackHud();
  }

  function saveTrackToPlaces() {
    if (trackPoints.length < 2) {
      alert('⚠️ Recorre al menos unos metros para grabar 2 o más puntos GPS.');
      return;
    }
    const name = prompt('Nombre para este Track GPS:', `Track_${new Date().toISOString().slice(0, 10)}`);
    if (!name) return;
    const dist = calcTrackDistanceM();
    savedGeometries.push({
      id: 't_' + Date.now(),
      kind: 'track',
      name,
      folder: 'Tracks GPS',
      color: '#ef4444',
      weight: 4,
      coords: trackPoints.map(p => [p.lat, p.lon, p.alt || 0]),
      lengthM: dist,
      description: `Track GPS: ${formatDist(dist)} | Puntos: ${trackPoints.length}`
    });
    persistAndRenderGeometries();
    trackPoints = [];
    trackLayer.clearLayers();
    stopTrackUi();
    if (typeof switchSection === 'function') switchSection('export');
  }

  function exportTrackGpx() {
    if (trackPoints.length < 2) {
      alert('⚠️ No hay suficientes puntos grabados para exportar GPX.');
      return;
    }
    const gpx = GE.buildTrackGpx(`Track_GEO_UBI_${new Date().toISOString().slice(0, 10)}`, trackPoints);
    const fileName = `Track_GEO_UBI_${new Date().toISOString().slice(0, 10)}.gpx`;
    if (window.AndroidGeoBridge && window.AndroidGeoBridge.exportKmlText) {
      window.AndroidGeoBridge.exportKmlText(fileName, gpx);
      return;
    }
    const blob = new Blob([gpx], { type: 'application/gpx+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1200);
  }

  function clearTrack() {
    trackPoints = [];
    trackStartMs = Date.now();
    trackLayer.clearLayers();
    updateTrackHud();
  }

  // --------------------------------------------------------------------------
  // 11. CARGA MASIVA DESDE EXCEL / CSV (UTM)
  // --------------------------------------------------------------------------
  function openBulkUtmDialog() {
    document.getElementById('bulkUtmDialog').showModal();
    previewBulkUtm();
  }

  function handleCsvFile(event) {
    const file = event.target.files && event.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      document.getElementById('bulkUtmText').value = String(reader.result || '');
      previewBulkUtm();
    };
    reader.readAsText(file);
  }

  function previewBulkUtm() {
    const raw = document.getElementById('bulkUtmText')?.value || '';
    const zone = parseInt(document.getElementById('bulkZone')?.value, 10) || 18;
    const status = document.getElementById('bulkPreviewStatus');
    if (!raw.trim()) {
      status.className = 'geo-modal-status info show';
      status.textContent = 'Pega filas de Excel (Nombre | Este | Norte) para validarlas.';
      return;
    }
    const res = GE.parseBulkUtmText(raw, zone);
    if (res.points.length > 0) {
      status.className = 'geo-modal-status ok show';
      status.textContent = `✅ ${res.points.length} punto(s) UTM válidos detectados` +
        (res.errors.length ? ` · ⚠️ ${res.errors.length} línea(s) omitidas.` : '. Listo para plotear.');
    } else {
      status.className = 'geo-modal-status err show';
      status.textContent = '❌ No se detectaron coordenadas UTM válidas (verifica formato: Nombre Este Norte).';
    }
  }

  function commitBulkUtm() {
    const raw = document.getElementById('bulkUtmText')?.value || '';
    const zone = parseInt(document.getElementById('bulkZone')?.value, 10) || 18;
    const folder = (document.getElementById('bulkFolder')?.value || 'Importados Excel').trim();
    const res = GE.parseBulkUtmText(raw, zone);
    if (res.points.length === 0) {
      alert('⚠️ No hay coordenadas UTM válidas para importar.');
      return;
    }
    const bounds = L.latLngBounds();
    const pinId = GE.getGePinMeta(window.selectedPinType || 'ge_push_ylw').id;
    res.points.forEach(pt => {
      const pos = utmToLatLng(pt.east, pt.north, pt.zone, true);
      if (Number.isFinite(pos.lat) && Number.isFinite(pos.lon)) {
        savedPoints.push({
          name: pt.name,
          east: pt.east,
          north: pt.north,
          zone: pt.zone,
          lat: pos.lat,
          lon: pos.lon,
          pinType: pinId,
          folder
        });
        bounds.extend([pos.lat, pos.lon]);
      }
    });
    localStorage.setItem('jush_saved_points', JSON.stringify(savedPoints));
    renderizarPuntosEnMapa();
    renderizarListaPuntos();
    document.getElementById('bulkUtmDialog').close();
    if (bounds.isValid()) map.fitBounds(bounds, { padding: [40, 40], maxZoom: 17 });
    if (typeof switchSection === 'function') switchSection('export');
  }

  // --------------------------------------------------------------------------
  // 12. MIS LUGARES (GEOMETRÍAS GUARDADAS + EXPORT KML Y KMZ COMPLETO)
  // --------------------------------------------------------------------------
  function persistAndRenderGeometries() {
    localStorage.setItem(GEOMS_STORAGE_KEY, JSON.stringify(savedGeometries));
    renderSavedGeometriesOnMap();
    renderSavedGeometriesList();
  }

  function renderSavedGeometriesOnMap() {
    savedGeomsLayer.clearLayers();
    savedGeometries.forEach((g, idx) => {
      if (!g.coords || g.coords.length < 2) return;
      let layer;
      if (g.kind === 'route' || g.kind === 'track') {
        layer = L.polyline(g.coords.map(c => [c[0], c[1]]), {
          color: g.color || '#2563eb',
          weight: Number(g.weight) || 4,
          opacity: 0.92
        }).addTo(savedGeomsLayer);
      } else {
        layer = L.polygon(g.coords.map(c => [c[0], c[1]]), {
          color: g.color || '#dc2626',
          fillColor: g.color || '#dc2626',
          fillOpacity: g.fillOpacity ?? 0.22,
          weight: Number(g.weight) || 2.5
        }).addTo(savedGeomsLayer);
      }

      const icon = g.kind === 'buffer' ? '⭕' : g.kind === 'track' ? '🛰️' : g.kind === 'polygon' ? '📐' : '📏';
      const isLine = g.kind === 'route' || g.kind === 'track';
      layer.bindPopup(`
        <div class="geo-popup-box">
          <div class="geo-popup-title">${icon} ${escGeoHtml(g.name)}</div>
          <div class="geo-popup-row"><span>Carpeta:</span> <strong>${escGeoHtml(g.folder || 'Mis Lugares')}</strong></div>
          <div class="geo-popup-row"><span>Detalle:</span> <strong>${escGeoHtml(g.description || '')}</strong></div>
          <div class="geo-popup-actions">
            ${isLine ? `<button class="geo-popup-btn" onclick="window.GeoEarthUI.openElevationForGeom(${idx})">📈 Perfil</button>` : ''}
            <button class="geo-popup-btn" onclick="window.GeoEarthUI.deleteGeometry(${idx})" style="color:#dc2626">🗑️ Borrar</button>
          </div>
        </div>
      `);
      if (fixedLabelsEnabled) {
        layer.bindTooltip(g.name, { permanent: true, direction: 'center', className: 'ge-fixed-label' });
      }
    });
  }

  function renderSavedGeometriesList() {
    const box = document.getElementById('savedGeometriesContainer');
    if (!box) return;
    if (savedGeometries.length === 0) {
      box.innerHTML = '';
      return;
    }
    box.innerHTML = `<div style="font-size:11px;font-weight:800;color:#475569;margin:8px 0 5px">📁 Rutas, Buffers y Tracks (${savedGeometries.length})</div>` +
      savedGeometries.map((g, idx) => {
        const icon = g.kind === 'buffer' ? '⭕' : g.kind === 'track' ? '🛰️' : g.kind === 'polygon' ? '📐' : '📏';
        return `
          <div class="ge-geom-item" onclick="window.GeoEarthUI.focusGeometry(${idx})">
            <div style="min-width:0;flex:1">
              <div style="font-weight:700;color:#0f172a;display:flex;align-items:center;gap:5px">
                <span style="display:inline-block;width:10px;height:10px;border-radius:50%;background:${g.color || '#2563eb'}"></span>
                <span>${icon} ${escGeoHtml(g.name)}</span>
              </div>
              <div style="font-size:10px;color:#64748b">${escGeoHtml(g.folder || 'Mis Lugares')} · ${escGeoHtml(g.description || '')}</div>
            </div>
            ${(g.kind === 'route' || g.kind === 'track') ? `<button type="button" class="poly-act-btn" style="padding:3px 6px" onclick="event.stopPropagation();window.GeoEarthUI.openElevationForGeom(${idx})" title="Perfil de elevación">📈</button>` : ''}
            <button type="button" class="point-del" onclick="event.stopPropagation();window.GeoEarthUI.deleteGeometry(${idx})" title="Eliminar">✕</button>
          </div>
        `;
      }).join('');
  }

  function focusGeometry(idx) {
    const g = savedGeometries[idx];
    if (!g || !g.coords || g.coords.length === 0) return;
    map.fitBounds(L.latLngBounds(g.coords.map(c => [c[0], c[1]])), { padding: [45, 45], maxZoom: 18 });
  }

  function deleteGeometry(idx) {
    savedGeometries.splice(idx, 1);
    persistAndRenderGeometries();
  }

  function exportAllAsKml(asKmz = false) {
    if (savedPoints.length === 0 && savedGeometries.length === 0) {
      alert('⚠️ No hay puntos ni rutas/buffers guardados para exportar.');
      return;
    }
    let savedPolyObj = null;
    if (typeof savedPolygonClosed !== 'undefined' && savedPolygonClosed && savedPoints.length >= 3) {
      const coords = savedPoints.map(pt => [pt.lat, pt.lon]);
      const areaM2 = calculateGeodeticPolygonArea(coords);
      const perimM = calculatePolygonPerimeter(coords, true);
      savedPolyObj = {
        name: `Polígono_JUSHMRCB (${formatAreaM2(areaM2)})`,
        coords,
        description: `Área: ${formatAreaM2(areaM2)} | Hectáreas: ${formatAreaHa(areaM2)} | Perímetro: ${formatDist(perimM)}`
      };
    }

    const stamp = new Date().toISOString().substring(0, 10);
    const kml = GE.buildFullEarthKml({
      docName: `GEO_UBI_JUSHMRCB_${stamp}`,
      points: savedPoints,
      geometries: savedGeometries,
      savedPolygon: savedPolyObj
    });

    if (!asKmz) {
      const fileName = `GEO_UBI_JUSHMRCB_${stamp}.kml`;
      if (window.AndroidGeoBridge && window.AndroidGeoBridge.exportKmlText) {
        window.AndroidGeoBridge.exportKmlText(fileName, kml);
        return;
      }
      const blob = new Blob([kml], { type: 'application/vnd.google-earth.kml+xml;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1200);
      return;
    }

    if (typeof JSZip === 'undefined') {
      exportAllAsKml(false);
      return;
    }
    const zip = new JSZip();
    zip.file('doc.kml', kml);
    zip.generateAsync({ type: 'blob' }).then(blob => {
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `GEO_UBI_JUSHMRCB_${stamp}.kmz`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1200);
    });
  }

  // --------------------------------------------------------------------------
  // 13. MULTI-KML / KMZ APILABLE (NO BORRA EL TRAZO JUSHR PREINSTALADO)
  // --------------------------------------------------------------------------
  function addExtraKmlFile(file) {
    const ext = file.name.split('.').pop().toLowerCase();
    const processText = (kmlText) => {
      const parser = new DOMParser();
      const xmlDoc = parser.parseFromString(kmlText, 'text/xml');
      const placemarks = xmlDoc.getElementsByTagName('Placemark');
      if (placemarks.length === 0) {
        alert('⚠️ El archivo KML/KMZ no contiene geometrías.');
        return;
      }
      const lg = L.layerGroup().addTo(map);
      const bounds = L.latLngBounds();
      const palette = ['#06b6d4', '#f97316', '#a855f7', '#ec4899', '#10b981', '#eab308'];
      const color = palette[extraKmlLayers.length % palette.length];
      let count = 0;

      for (let i = 0; i < placemarks.length; i++) {
        const pm = placemarks[i];
        const nameEl = pm.getElementsByTagName('name')[0];
        const name = nameEl ? nameEl.textContent.trim() : `Elemento ${i + 1}`;
        const coordEls = pm.getElementsByTagName('coordinates');
        for (let c = 0; c < coordEls.length; c++) {
          const pts = coordEls[c].textContent.trim().split(/\s+/).map(s => {
            const parts = s.split(',').map(Number);
            return (parts.length >= 2 && Number.isFinite(parts[0]) && Number.isFinite(parts[1])) ? [parts[1], parts[0]] : null;
          }).filter(Boolean);
          if (pts.length === 0) continue;
          pts.forEach(p => bounds.extend(p));
          count++;
          if (pts.length === 1) {
            L.circleMarker(pts[0], { radius: 6, fillColor: color, color: '#fff', weight: 2, fillOpacity: 0.95 })
              .bindPopup(`<strong>${escGeoHtml(name)}</strong><br><small>${escGeoHtml(file.name)}</small>`)
              .addTo(lg);
          } else if (pm.getElementsByTagName('Polygon').length > 0) {
            L.polygon(pts, { color, fillColor: color, fillOpacity: 0.22, weight: 2.5 })
              .bindPopup(`<strong>${escGeoHtml(name)}</strong><br><small>${escGeoHtml(file.name)}</small>`)
              .addTo(lg);
          } else {
            L.polyline(pts, { color, weight: 3, opacity: 0.92 })
              .bindPopup(`<strong>${escGeoHtml(name)}</strong><br><small>${escGeoHtml(file.name)}</small>`)
              .addTo(lg);
          }
        }
      }

      extraKmlLayers.push({ id: 'xkml_' + Date.now(), name: file.name, layerGroup: lg, bounds, visible: true, count, color });
      if (bounds.isValid()) map.fitBounds(bounds, { padding: [35, 35], maxZoom: 17 });
      renderExtraKmlList();
    };

    if (ext === 'kmz') {
      const reader = new FileReader();
      reader.onload = async (ev) => {
        try {
          const zip = await JSZip.loadAsync(ev.target.result);
          const kmlKey = Object.keys(zip.files).find(n => n.toLowerCase().endsWith('.kml'));
          if (kmlKey) processText(await zip.file(kmlKey).async('text'));
        } catch (err) {
          alert('❌ Error leyendo KMZ: ' + err.message);
        }
      };
      reader.readAsArrayBuffer(file);
    } else {
      const reader = new FileReader();
      reader.onload = (ev) => processText(String(ev.target.result || ''));
      reader.readAsText(file);
    }
  }

  function renderExtraKmlList() {
    const el = document.getElementById('extraKmlLayersContainer');
    if (!el) return;
    if (extraKmlLayers.length === 0) {
      el.innerHTML = '';
      return;
    }
    el.innerHTML = `<div style="font-size:11px;font-weight:800;color:#475569;margin:8px 0 4px">📂 Capas KML/KMZ adicionales (${extraKmlLayers.length})</div>` +
      extraKmlLayers.map((item, i) => `
        <div class="ge-kml-layer-chip">
          <label style="display:flex;align-items:center;gap:6px;flex:1;min-width:0;cursor:pointer">
            <input type="checkbox" ${item.visible ? 'checked' : ''} onchange="window.GeoEarthUI.toggleExtraKml(${i}, this.checked)">
            <span style="width:9px;height:9px;border-radius:50%;background:${item.color};flex-shrink:0"></span>
            <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:600">${escGeoHtml(item.name)} (${item.count})</span>
          </label>
          <button type="button" class="poly-act-btn" style="padding:2px 6px" onclick="window.GeoEarthUI.zoomExtraKml(${i})" title="Acercar">🎯</button>
          <button type="button" class="point-del" onclick="window.GeoEarthUI.removeExtraKml(${i})" title="Quitar">✕</button>
        </div>
      `).join('');
  }

  // --------------------------------------------------------------------------
  // 14. ETIQUETAS FIJAS + IMPRIMIR / CAPTURA LIMPIA DE MAPA
  // --------------------------------------------------------------------------
  function toggleFixedLabels() {
    fixedLabelsEnabled = !fixedLabelsEnabled;
    localStorage.setItem('jush_fixed_labels', fixedLabelsEnabled ? '1' : '0');
    const btn = document.getElementById('btnFixedLabels');
    if (btn) btn.classList.toggle('active', fixedLabelsEnabled);
    renderizarPuntosEnMapa();
    renderSavedGeometriesOnMap();
  }

  function printCleanMap() {
    const dt = document.getElementById('gePrintDate');
    if (dt) {
      const c = map.getCenter();
      const utm = latLngToUtm(c.lat, c.lng, 18);
      dt.textContent = `Centro UTM 18S: ${utm.easting.toFixed(3)}E ${utm.northing.toFixed(3)}N · ${new Date().toLocaleString('es-PE')}`;
    }
    window.print();
  }

  // --------------------------------------------------------------------------
  // 15. EXPONER INTERFAZ PÚBLICA Y ARRANQUE
  // --------------------------------------------------------------------------
  window.GeoEarthUI = {
    isFixedLabelsEnabled: () => fixedLabelsEnabled,
    renderGoogleEarthPinPicker,
    setPinTab: (tab) => { activePinTab = tab; renderGoogleEarthPinPicker(); },
    toggleRuler,
    closeRuler,
    redrawRuler,
    undoRuler: () => { rulerPoints.pop(); redrawRuler(); },
    clearRuler: () => { rulerPoints = []; redrawRuler(); },
    saveRulerAsRoute,
    openElevationForRuler: () => openElevationProfile(rulerPoints, 'Medición Regla'),
    openElevationForGeom: (idx) => {
      const g = savedGeometries[idx];
      if (g && g.coords) openElevationProfile(g.coords, g.name);
    },
    openBufferDialog,
    updateBufferPreviewStats,
    startPickBufferCenter,
    createBufferCircle,
    toggleUtmGrid,
    toggleGpsTrack,
    stopTrackUi,
    togglePauseTrack,
    onGpsFix,
    saveTrackToPlaces,
    exportTrackGpx,
    clearTrack,
    openBulkUtmDialog,
    handleCsvFile,
    previewBulkUtm,
    commitBulkUtm,
    focusGeometry,
    deleteGeometry,
    exportAllAsKml,
    addExtraKmlFile,
    toggleExtraKml: (i, checked) => {
      const item = extraKmlLayers[i];
      if (!item) return;
      item.visible = checked;
      if (checked) item.layerGroup.addTo(map);
      else map.removeLayer(item.layerGroup);
    },
    zoomExtraKml: (i) => {
      const item = extraKmlLayers[i];
      if (item && item.bounds && item.bounds.isValid()) map.fitBounds(item.bounds, { padding: [35, 35], maxZoom: 17 });
    },
    removeExtraKml: (i) => {
      const item = extraKmlLayers[i];
      if (!item) return;
      map.removeLayer(item.layerGroup);
      extraKmlLayers.splice(i, 1);
      renderExtraKmlList();
    },
    toggleFixedLabels,
    printCleanMap,
    handleMapClick: (e) => {
      if (bufferPickMode) {
        bufferPickMode = false;
        map.getContainer().style.cursor = '';
        openBufferDialog(e.latlng.lat, e.latlng.lng);
        return true;
      }
      if (rulerActive) {
        rulerPoints.push([e.latlng.lat, e.latlng.lng]);
        redrawRuler();
        return true;
      }
      return false;
    }
  };

  // Inicializar estado visual al cargar
  const lblBtn = document.getElementById('btnFixedLabels');
  if (lblBtn) lblBtn.classList.toggle('active', fixedLabelsEnabled);
  renderGoogleEarthPinPicker();
  renderSavedGeometriesOnMap();
  renderSavedGeometriesList();
})();

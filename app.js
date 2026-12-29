/**
 * GeoNota iOS PWA — Controlador principal de Cámara, HUD, Galería y GEO_UBI
 */
(function () {
  'use strict';

  const E = window.GeoNotaIOS;
  if (!E) return;

  // Aplicar autoconfiguración si el técnico abrió un enlace compartido (?script=...&code=...)
  const autoConfigured = E.applyUrlAutoConfig();
  let prefs = E.loadPrefs();
  let generateKmz = Boolean(prefs.defaultKmz);
  let facingMode = 'environment';
  let mediaStream = null;
  let capturing = false;
  let currentDetailRecord = null;
  let currentDetailObjectUrl = '';
  let galGridMode = true; // Cuadrícula de 3 columnas por defecto
  let galSelectionMode = false;
  const galSelectedIds = new Set();
  let galCachedList = [];

  // Estado GPS + Brújula + Dirección
  const kalmanFilter = E.createGpsKalmanFilter();
  let curLat = null, curLng = null, curAlt = null, curAcc = null;
  let curUtm = 'Esperando GPS...';
  let curCompassDeg = null, curCompassCard = 'N/D';
  let curAddress = '';
  let lastGeoLat = 0, lastGeoLng = 0, lastGeoTs = 0;

  const $ = (id) => document.getElementById(id);

  function showToast(msg, ms = 2600) {
    const el = $('toastPill');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(showToast._t);
    showToast._t = setTimeout(() => el.classList.remove('show'), ms);
  }

  // Fallback light-dismiss para <dialog closedby="any"> en Safari iOS (Modern Web Guidance)
  if (!('closedBy' in HTMLDialogElement.prototype)) {
    const outside = (e, d) => {
      const r = d.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };
    document.querySelectorAll('dialog[closedby="any"]').forEach(d => {
      let downOut = false;
      d.addEventListener('pointerdown', e => { downOut = outside(e, d); });
      d.addEventListener('pointerup', e => { if (downOut && outside(e, d)) d.close(); });
    });
  }

  // --------------------------------------------------------------------------
  // 1. CÁMARA EN VIVO (getUserMedia) + CÁMARA HD NATIVA iPHONE
  // --------------------------------------------------------------------------
  async function startCamera() {
    if (mediaStream) {
      mediaStream.getTracks().forEach(t => t.stop());
      mediaStream = null;
    }
    const video = $('camVideo');
    const fb = $('camFallback');

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      fb.classList.add('show');
      $('camFallbackMsg').textContent = 'Usa la cámara HD nativa de tu iPhone';
      return;
    }

    try {
      mediaStream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: {
          facingMode: { ideal: facingMode },
          width: { ideal: 3840 },
          height: { ideal: 2160 }
        }
      });
      video.srcObject = mediaStream;
      await video.play();
      fb.classList.remove('show');
    } catch (err) {
      fb.classList.add('show');
      $('camFallbackMsg').textContent = 'Permite el acceso a la cámara o usa 📸 HD Nativa';
    }
  }

  function flipCamera() {
    facingMode = facingMode === 'environment' ? 'user' : 'environment';
    startCamera();
  }

  // --------------------------------------------------------------------------
  // 2. GPS CON FILTRO KALMAN 2D + BRÚJULA NATIVA iOS
  // --------------------------------------------------------------------------
  function startGps() {
    if (!navigator.geolocation) return;
    navigator.geolocation.watchPosition(
      (pos) => {
        const c = pos.coords;
        if (c.accuracy > 250 && curLat !== null) return;
        const f = kalmanFilter(c.latitude, c.longitude, c.accuracy, c.speed, Date.now());
        if (!f) return;

        curLat = f.lat;
        curLng = f.lon;
        curAcc = f.acc;
        if (Number.isFinite(c.altitude)) curAlt = c.altitude;
        curUtm = E.wgs84ToUtm(curLat, curLng).formatted;
        refreshHud();

        const now = Date.now();
        const moved = Math.abs(curLat - lastGeoLat) > 0.0003 || Math.abs(curLng - lastGeoLng) > 0.0003;
        if (moved || now - lastGeoTs > 18000) {
          lastGeoLat = curLat;
          lastGeoLng = curLng;
          lastGeoTs = now;
          E.reverseGeocodeEs(curLat, curLng).then(addr => {
            if (addr) { curAddress = addr; refreshHud(); }
          });
        }
      },
      () => {},
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
    );
  }

  function onOrientationEvent(ev) {
    let deg = null;
    if (typeof ev.webkitCompassHeading === 'number' && !isNaN(ev.webkitCompassHeading)) {
      deg = ev.webkitCompassHeading;
    } else if (typeof ev.alpha === 'number' && !isNaN(ev.alpha)) {
      deg = (360 - ev.alpha) % 360;
    }
    if (deg !== null) {
      curCompassDeg = (deg + 360) % 360;
      curCompassCard = E.headingToCardinalEs(curCompassDeg);
    }
  }

  function initCompass() {
    if (typeof DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission === 'function') {
      // iOS 13+ exige un toque del usuario para activar brújula
      const btn = $('btnIosCompass');
      if (btn) btn.style.display = 'inline-flex';
    } else {
      window.addEventListener('deviceorientationabsolute', onOrientationEvent, true);
      window.addEventListener('deviceorientation', onOrientationEvent, true);
    }
  }

  async function requestIosCompass() {
    try {
      const state = await DeviceOrientationEvent.requestPermission();
      if (state === 'granted') {
        window.addEventListener('deviceorientation', onOrientationEvent, true);
        $('btnIosCompass').style.display = 'none';
        showToast('🧭 Brújula iOS activada');
      } else {
        showToast('Permiso de brújula denegado en Safari');
      }
    } catch {
      showToast('No se pudo activar la brújula');
    }
  }

  // --------------------------------------------------------------------------
  // 3. HUD EN VIVO Y MENÚ
  // --------------------------------------------------------------------------
  function formatLocalDate(d) {
    return d.toLocaleString('es-PE', {
      day: '2-digit', month: '2-digit', year: 'numeric',
      hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false
    });
  }

  function refreshHud() {
    const proj = ($('etProject').value || '').trim() || prefs.project;
    $('tvHudHeader').textContent = `${proj}  |  ${formatLocalDate(new Date())}`;

    $('tvHudUtm').style.display = prefs.showUtm ? 'block' : 'none';
    $('tvHudUtm').textContent = `UTM: ${curUtm}`;

    $('tvHudWgs').style.display = prefs.showWgs84 ? 'block' : 'none';
    const gpsChip = $('tvTopGps');
    if (curLat !== null && curLng !== null) {
      const accTxt = curAcc !== null ? (curAcc < 10 ? ` ±${curAcc.toFixed(1)}m` : ` ±${Math.round(curAcc)}m`) : '';
      $('tvHudWgs').textContent = `WGS84: ${curLat.toFixed(6)}, ${curLng.toFixed(6)}${accTxt}`;
      gpsChip.textContent = `📡 GPS${accTxt}${generateKmz ? ' · KMZ' : ''}`;
      gpsChip.classList.add('ok');
    } else {
      $('tvHudWgs').textContent = 'WGS84: Buscando satélites...';
      gpsChip.textContent = '📡 GPS...';
      gpsChip.classList.remove('ok');
    }

    const showSens = prefs.showAltitude || prefs.showCompass;
    $('tvHudSens').style.display = showSens ? 'block' : 'none';
    const parts = [];
    if (prefs.showAltitude) parts.push(`Alt: ${curAlt !== null ? curAlt.toFixed(1) + ' m' : 'N/D'}`);
    if (prefs.showCompass) parts.push(`Brújula: ${curCompassDeg !== null ? Math.round(curCompassDeg) + '° ' + curCompassCard : 'N/D'}`);
    $('tvHudSens').textContent = parts.join('  ·  ');

    $('tvHudAddr').style.display = prefs.showAddress ? 'block' : 'none';
    $('tvHudAddr').textContent = `Dir: ${curAddress || 'Sin dirección todavía'}`;

    $('btnKmzOpt').innerHTML = `<span>🌍 KMZ: ${generateKmz ? 'SÍ' : 'NO'}</span>`;
    $('btnKmzOpt').classList.toggle('on', generateKmz);
    $('btnQualityOpt').innerHTML = `<span>✨ Calidad: ${prefs.qualityMode === 'fast3g' ? '3G' : 'HD'}</span>`;
    $('tvMenuDriveState').textContent = prefs.scriptUrl ? '☁ Drive ●' : '⚙ Configura Drive';
    $('tvMenuDriveState').style.color = prefs.scriptUrl ? '#4ADE80' : '#F5B301';
  }

  function toggleMenu() {
    const m = $('camMenuPanel');
    const open = m.classList.toggle('open');
    $('btnCamMenu').textContent = open ? '✕' : '☰';
  }

  function closeMenu() {
    $('camMenuPanel').classList.remove('open');
    $('btnCamMenu').textContent = '☰';
  }

  function toggleKmz() {
    generateKmz = !generateKmz;
    refreshHud();
    showToast(generateKmz ? '🌍 KMZ activado para la próxima foto' : 'KMZ desactivado');
  }

  function toggleQuality() {
    const next = prefs.qualityMode === 'hd' ? 'fast3g' : 'hd';
    prefs = E.savePrefs({ qualityMode: next });
    refreshHud();
    showToast(next === 'fast3g' ? '📶 Modo Rápida 3G activado' : '✨ Modo HD Máxima activado');
  }

  function setQuickNote(txt) {
    $('etNote').value = txt;
    showToast('Nota: ' + txt, 1200);
  }

  // --------------------------------------------------------------------------
  // 4. CAPTURA, ESTAMPADO, COLA OFFLINE INDEXEDDB Y SUBIDA A DRIVE
  // --------------------------------------------------------------------------
  async function processCaptureSource(source) {
    if (capturing) return;
    capturing = true;
    $('btnShutter').disabled = true;
    closeMenu();

    try {
      const proj = ($('etProject').value || '').trim() || prefs.project || 'JUSHMRCB';
      const note = ($('etNote').value || '').trim();
      prefs = E.savePrefs({ project: proj });

      const now = new Date();
      const id = (crypto.randomUUID ? crypto.randomUUID().slice(0, 12) : String(Date.now()));
      const meta = {
        id,
        project: proj,
        author: prefs.author,
        note,
        latitude: curLat,
        longitude: curLng,
        altitude: curAlt,
        accuracy: curAcc,
        utmFormatted: curUtm,
        compassDeg: curCompassDeg,
        compassCardinal: curCompassCard,
        address: curAddress,
        capturedAtIso: now.toISOString(),
        capturedAtDisplay: formatLocalDate(now),
        capturedAtMs: now.getTime(),
        generateKmz,
        syncStatus: 'pending',
        syncError: '',
        driveWebLink: '',
        kmzDriveWebLink: ''
      };

      showToast('Procesando foto con marca de agua...');
      const stamped = await E.stampPhotoBlob(source, meta, prefs);
      meta.jpegBlob = stamped.jpegBlob;
      meta.thumbDataUrl = stamped.thumbDataUrl;

      if (generateKmz && Number.isFinite(curLat) && Number.isFinite(curLng)) {
        try {
          meta.kmzBlob = await E.buildPhotoKmzBlob(meta);
        } catch {}
      }

      await E.savePhotoRecord(meta);
      $('etNote').value = '';
      await updateThumbBadge();

      if (prefs.autoSync && prefs.scriptUrl && navigator.onLine) {
        showToast('Guardada · Subiendo a Google Drive...');
        await uploadSingleRecord(meta);
      } else {
        showToast('Foto guardada offline en el iPhone');
      }
    } catch (err) {
      showToast('❌ Error: ' + (err.message || String(err)), 3500);
    } finally {
      capturing = false;
      $('btnShutter').disabled = false;
    }
  }

  async function captureFromVideo() {
    const video = $('camVideo');
    if (!mediaStream || !video.videoWidth) {
      $('nativeCameraInput').click();
      return;
    }
    await processCaptureSource(video);
  }

  async function uploadSingleRecord(record) {
    record.syncStatus = 'uploading';
    await E.savePhotoRecord(record);
    const out = await E.uploadRecordToDrive(record, prefs);
    if (out.ok) {
      record.syncStatus = 'synced';
      record.syncError = '';
      record.driveWebLink = out.driveWebLink || '';
      record.kmzDriveWebLink = out.kmzDriveWebLink || '';
      await E.savePhotoRecord(record);
      await updateThumbBadge();
      showToast('☁ Subida exitosa a Google Drive' + (record.generateKmz ? ' + KMZ' : ''));
      return true;
    } else {
      record.syncStatus = 'error';
      record.syncError = out.error || 'Error de red';
      await E.savePhotoRecord(record);
      await updateThumbBadge();
      showToast('Guardada offline: ' + record.syncError, 3500);
      return false;
    }
  }

  async function syncAllPending() {
    if (!prefs.scriptUrl) {
      showToast('Configura tu URL de Drive en Ajustes primero');
      openSettings();
      return;
    }
    const btn = $('btnSyncAll');
    if (btn) { btn.disabled = true; btn.textContent = 'Subiendo...'; }
    const all = await E.getAllPhotoRecords();
    let okCount = 0, errCount = 0;
    for (const r of all) {
      if (r.syncStatus === 'synced') continue;
      const ok = await uploadSingleRecord(r);
      if (ok) okCount++; else errCount++;
    }
    if (btn) { btn.disabled = false; btn.textContent = '☁ Subir'; }
    await renderGalleryList();
    showToast(`Sincronización: ${okCount} subida(s), ${errCount} pendiente(s)`);
  }

  async function updateThumbBadge() {
    const list = await E.getAllPhotoRecords();
    const pending = list.filter(p => p.syncStatus !== 'synced').length;
    const badge = $('tvPendingBadge');
    badge.style.display = pending > 0 ? 'block' : 'none';
    badge.textContent = String(pending);

    const img = $('ivLastThumb');
    const fb = $('tvThumbFallback');
    if (list.length > 0 && list[0].thumbDataUrl) {
      img.src = list[0].thumbDataUrl;
      img.style.display = 'block';
      fb.style.display = 'none';
    } else {
      img.style.display = 'none';
      fb.style.display = 'inline';
    }
  }

  // --------------------------------------------------------------------------
  // 5. MODALES: DATOS VISIBLES, GALERÍA, DETALLE Y AJUSTES
  // --------------------------------------------------------------------------
  function openHudFields() {
    closeMenu();
    $('chkShowUtm').checked = prefs.showUtm;
    $('chkShowWgs').checked = prefs.showWgs84;
    $('chkShowAlt').checked = prefs.showAltitude;
    $('chkShowComp').checked = prefs.showCompass;
    $('chkShowAddr').checked = prefs.showAddress;
    $('chkShowAuth').checked = prefs.showAuthor;
    $('chkShowLogo').checked = prefs.showLogo;
    $('hudFieldsDialog').showModal();
  }

  ['chkShowUtm', 'chkShowWgs', 'chkShowAlt', 'chkShowComp', 'chkShowAddr', 'chkShowAuth', 'chkShowLogo'].forEach(id => {
    $(id).addEventListener('change', () => {
      prefs = E.savePrefs({
        showUtm: $('chkShowUtm').checked,
        showWgs84: $('chkShowWgs').checked,
        showAltitude: $('chkShowAlt').checked,
        showCompass: $('chkShowComp').checked,
        showAddress: $('chkShowAddr').checked,
        showAuthor: $('chkShowAuth').checked,
        showLogo: $('chkShowLogo').checked
      });
      refreshHud();
    });
  });

  async function openGallery() {
    closeMenu();
    galSelectionMode = false;
    galSelectedIds.clear();
    await renderGalleryList();
    $('galleryDialog').showModal();
  }

  function escHtml(s) {
    return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  function updateGalleryHeaderBars() {
    $('galHeadNormal').style.display = galSelectionMode ? 'none' : 'flex';
    $('galHeadSelect').style.display = galSelectionMode ? 'flex' : 'none';
    $('galBatchFoot').style.display = galSelectionMode ? 'flex' : 'none';
    $('btnGalViewToggle').textContent = galGridMode ? '☰' : '⊞';
    $('galSelectCount').textContent = `${galSelectedIds.size} seleccionada(s)`;
    $('btnGalSelectAll').textContent = (galCachedList.length > 0 && galSelectedIds.size === galCachedList.length) ? 'Ninguno' : 'Todos';
  }

  function toggleGalleryView() {
    galGridMode = !galGridMode;
    renderGalleryList();
  }

  function enterGallerySelection(initialId) {
    if (galCachedList.length === 0) return;
    galSelectionMode = true;
    if (initialId) galSelectedIds.add(initialId);
    renderGalleryList();
  }

  function exitGallerySelection() {
    galSelectionMode = false;
    galSelectedIds.clear();
    renderGalleryList();
  }

  function toggleGallerySelectAll() {
    if (galSelectedIds.size === galCachedList.length) {
      galSelectedIds.clear();
    } else {
      galCachedList.forEach(p => galSelectedIds.add(p.id));
    }
    renderGalleryList();
  }

  function onGalleryItemClick(id) {
    if (galSelectionMode) {
      if (galSelectedIds.has(id)) galSelectedIds.delete(id);
      else galSelectedIds.add(id);
      renderGalleryList();
    } else {
      openDetail(id);
    }
  }

  async function batchUploadSelected() {
    const targets = galCachedList.filter(p => galSelectedIds.has(p.id));
    if (targets.length === 0) return;
    if (!prefs.scriptUrl || !prefs.teamCode) {
      showToast('Configura tu URL de Drive y clave en Ajustes primero');
      openSettings();
      return;
    }
    showToast(`Subiendo ${targets.length} foto(s) a Drive...`);
    let okCount = 0, errCount = 0;
    for (const r of targets) {
      if (r.syncStatus === 'synced') continue;
      const ok = await uploadSingleRecord(r);
      if (ok) okCount++; else errCount++;
    }
    exitGallerySelection();
    await renderGalleryList();
    showToast(`Drive: ${okCount} subida(s)` + (errCount ? `, ${errCount} con error` : ''));
  }

  async function batchShareSelected() {
    const targets = galCachedList.filter(p => galSelectedIds.has(p.id) && p.jpegBlob);
    if (targets.length === 0) return;
    const files = targets.map(r => new File([r.jpegBlob], `GeoNota_${r.project}_${r.id}.jpg`, { type: 'image/jpeg' }));
    if (navigator.canShare && navigator.canShare({ files })) {
      try {
        await navigator.share({ files, title: `GeoNota (${files.length} fotos)` });
        return;
      } catch {}
    }
    // Fallback: descargar una por una si Safari desktop no soporta share múltiple
    files.forEach(f => {
      const url = URL.createObjectURL(f);
      const a = document.createElement('a');
      a.href = url;
      a.download = f.name;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1500);
    });
    showToast(`📥 ${files.length} foto(s) descargadas`);
  }

  async function batchKmzSelected() {
    const targets = galCachedList.filter(p => galSelectedIds.has(p.id));
    if (targets.length === 0) return;
    try {
      showToast(`Generando KMZ con ${targets.length} foto(s)...`);
      const kmzBlob = await E.buildMultiPhotoKmzBlob(targets);
      const fileName = `GeoNota_Lote_${targets.length}_fotos.kmz`;
      const file = new File([kmzBlob], fileName, { type: 'application/vnd.google-earth.kmz' });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        try {
          await navigator.share({ files: [file], title: fileName });
          return;
        } catch {}
      }
      const url = URL.createObjectURL(kmzBlob);
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1500);
    } catch (err) {
      showToast('❌ ' + (err.message || String(err)), 3200);
    }
  }

  async function batchDeleteSelected() {
    const targets = galCachedList.filter(p => galSelectedIds.has(p.id));
    if (targets.length === 0) return;
    if (!confirm(`¿Quitar ${targets.length} foto(s) de la copia local? (Las fotos ya subidas a Google Drive no se borran).`)) return;
    for (const r of targets) {
      await E.deletePhotoRecord(r.id);
    }
    exitGallerySelection();
    await updateThumbBadge();
    await renderGalleryList();
    showToast(`🗑 ${targets.length} foto(s) eliminadas localmente`);
  }

  async function renderGalleryList() {
    const list = await E.getAllPhotoRecords();
    galCachedList = list;
    const validIds = new Set(list.map(p => p.id));
    Array.from(galSelectedIds).forEach(id => { if (!validIds.has(id)) galSelectedIds.delete(id); });
    if (list.length === 0) galSelectionMode = false;

    const pending = list.filter(p => p.syncStatus !== 'synced').length;
    $('galleryTitle').textContent = `Galería (${list.length})`;
    $('gallerySub').textContent = pending > 0
      ? `${pending} pendiente(s) de subir a Drive`
      : 'Todas sincronizadas con Drive';
    updateGalleryHeaderBars();

    const body = $('galleryListBody');
    body.classList.toggle('gal-selecting', galSelectionMode);
    if (list.length === 0) {
      body.innerHTML = '<div style="text-align:center;padding:34px 12px;color:#94a3b8;font-size:13px">📷 Todavía no hay fotos tomadas en este equipo.</div>';
      return;
    }

    if (galGridMode) {
      body.innerHTML = '<div class="gal-grid-3">' + list.map(p => {
        const sel = galSelectionMode && galSelectedIds.has(p.id);
        const dotColor = p.syncStatus === 'synced' ? '#4ADE80' : p.syncStatus === 'error' ? '#FCA5A5' : '#FDE68A';
        const dotTxt = p.syncStatus === 'synced' ? (p.generateKmz ? '✓🌍' : '✓') : p.syncStatus === 'error' ? '⚠' : '⏳';
        const cap = p.note || p.project;
        return `
          <div class="gal-tile ${sel ? 'selected' : ''}" onclick="window.GeoNotaApp.onGalleryItemClick('${p.id}')" oncontextmenu="event.preventDefault();window.GeoNotaApp.enterGallerySelection('${p.id}')">
            <img src="${p.thumbDataUrl || ''}" alt="">
            <div class="gal-tile-veil"></div>
            <span class="gal-tile-dot" style="color:${dotColor}">${dotTxt}</span>
            <span class="gal-tile-check">${sel ? '✓' : ''}</span>
            <div class="gal-tile-cap">${escHtml(cap)}</div>
          </div>
        `;
      }).join('') + '</div>';
      return;
    }

    body.innerHTML = list.map(p => {
      const sel = galSelectionMode && galSelectedIds.has(p.id);
      const badgeCls = p.syncStatus === 'synced' ? 'synced' : p.syncStatus === 'error' ? 'error' : 'pending';
      const badgeTxt = p.syncStatus === 'synced' ? '✓ Drive' : p.syncStatus === 'error' ? '⚠ Error' : '⏳ Pendiente';
      return `
        <div class="gal-card ${sel ? 'selected' : ''}" onclick="window.GeoNotaApp.onGalleryItemClick('${p.id}')" oncontextmenu="event.preventDefault();window.GeoNotaApp.enterGallerySelection('${p.id}')">
          <img class="gal-thumb" src="${p.thumbDataUrl || ''}" alt="">
          <div class="gal-info">
            <div class="gal-top">
              <span class="gal-proj">${galSelectionMode ? (sel ? '☑ ' : '☐ ') : ''}${escHtml(p.project)}</span>
              <span class="gal-badge ${badgeCls}">${badgeTxt}</span>
            </div>
            <div class="gal-note">${escHtml(p.note || '(Sin nota)')}</div>
            <div class="gal-date">${escHtml(p.capturedAtDisplay)}${p.generateKmz ? '  ·  🌍 KMZ' : ''}</div>
            ${p.syncError ? `<div style="font-size:10.5px;color:#fca5a5;margin-top:2px">${escHtml(p.syncError)}</div>` : ''}
          </div>
        </div>
      `;
    }).join('');
  }

  async function openDetail(id) {
    const rec = await E.getPhotoRecord(id);
    if (!rec) return;
    currentDetailRecord = rec;
    if (currentDetailObjectUrl) URL.revokeObjectURL(currentDetailObjectUrl);
    currentDetailObjectUrl = URL.createObjectURL(rec.jpegBlob);

    $('detailTitle').textContent = rec.project + (rec.note ? ' — ' + rec.note : '');
    $('ivDetailImg').src = currentDetailObjectUrl;
    $('tvDetailCaption').textContent = `${rec.author} · ${rec.capturedAtDisplay}` + (rec.syncError ? ` · ⚠ ${rec.syncError}` : '');
    $('btnDetailDrive').textContent = rec.syncStatus === 'synced' && rec.driveWebLink ? '🔗 Ver Drive' : '☁ Subir';
    $('detailDialog').showModal();
  }

  async function shareDetailPhoto() {
    if (!currentDetailRecord) return;
    const fileName = `GeoNota_${currentDetailRecord.project}_${currentDetailRecord.id}.jpg`;
    const file = new File([currentDetailRecord.jpegBlob], fileName, { type: 'image/jpeg' });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      try {
        await navigator.share({ files: [file], title: currentDetailRecord.project, text: currentDetailRecord.note || '' });
        return;
      } catch {}
    }
    const a = document.createElement('a');
    a.href = currentDetailObjectUrl;
    a.download = fileName;
    a.click();
  }

  async function exportDetailKmz() {
    if (!currentDetailRecord) return;
    try {
      const kmzBlob = currentDetailRecord.kmzBlob || (await E.buildPhotoKmzBlob(currentDetailRecord));
      const fileName = `GeoNota_${currentDetailRecord.project}_${currentDetailRecord.id}.kmz`;
      const file = new File([kmzBlob], fileName, { type: 'application/vnd.google-earth.kmz' });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        try {
          await navigator.share({ files: [file], title: fileName });
          return;
        } catch {}
      }
      const url = URL.createObjectURL(kmzBlob);
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1500);
    } catch (err) {
      showToast('❌ ' + (err.message || String(err)), 3000);
    }
  }

  async function handleDetailDrive() {
    if (!currentDetailRecord) return;
    if (currentDetailRecord.syncStatus === 'synced' && currentDetailRecord.driveWebLink) {
      window.open(currentDetailRecord.driveWebLink, '_blank', 'noopener,noreferrer');
      return;
    }
    await uploadSingleRecord(currentDetailRecord);
    await renderGalleryList();
    openDetail(currentDetailRecord.id);
  }

  async function deleteDetailPhoto() {
    if (!currentDetailRecord) return;
    if (!confirm('¿Quitar esta foto de la copia local del iPhone? (Lo ya subido a Drive no se borra).')) return;
    await E.deletePhotoRecord(currentDetailRecord.id);
    $('detailDialog').close();
    await updateThumbBadge();
    await renderGalleryList();
  }

  function openSettings() {
    closeMenu();
    $('setScriptUrl').value = prefs.scriptUrl || '';
    $('setTeamCode').value = prefs.teamCode || '';
    $('setAuthor').value = prefs.author || '';
    $('setProject').value = prefs.project || '';
    $('setQuality').value = prefs.qualityMode || 'hd';
    $('setAutoSync').checked = Boolean(prefs.autoSync);
    $('setDefaultKmz').checked = Boolean(prefs.defaultKmz);
    $('ivSettingsLogo').src = prefs.customLogoDataUrl || './icons/icon-192.png';
    $('tvSettingsTest').textContent = '';
    $('settingsDialog').showModal();
  }

  async function testDriveInSettings() {
    const url = $('setScriptUrl').value.trim();
    const outEl = $('tvSettingsTest');
    outEl.style.color = '#F5B301';
    outEl.textContent = '⏳ Probando conexión con Google Drive...';
    try {
      const res = await E.testDriveConnection(url);
      outEl.style.color = '#4ADE80';
      outEl.textContent = `✅ Conectado a Drive (${res.rootFolder || 'GeoNota'} · v${res.version || '2.0'})`;
    } catch (err) {
      outEl.style.color = '#FCA5A5';
      outEl.textContent = '❌ ' + (err.message || String(err));
    }
  }

  async function copyTeamSetupLink() {
    const url = E.normalizeScriptUrl($('setScriptUrl').value);
    const code = ($('setTeamCode').value || '').trim();
    const proj = ($('setProject').value || 'JUSHMRCB').trim();
    if (!url || !code) { showToast('Ingresa primero tu URL /exec y tu clave privada'); return; }
    const shareUrl = `${location.origin}${location.pathname}?script=${encodeURIComponent(url)}&code=${encodeURIComponent(code)}&project=${encodeURIComponent(proj)}`;
    try {
      await navigator.clipboard.writeText(shareUrl);
      showToast('🔗 Enlace de configuración copiado (compártelo por WhatsApp)');
    } catch {
      prompt('Copia este enlace de configuración para tu equipo:', shareUrl);
    }
  }

  function saveSettings() {
    prefs = E.savePrefs({
      scriptUrl: E.normalizeScriptUrl($('setScriptUrl').value),
      teamCode: ($('setTeamCode').value || '').trim(),
      author: ($('setAuthor').value || 'Técnico Campo').trim(),
      project: ($('setProject').value || 'JUSHMRCB').trim(),
      qualityMode: $('setQuality').value || 'hd',
      autoSync: $('setAutoSync').checked,
      defaultKmz: $('setDefaultKmz').checked
    });
    $('etProject').value = prefs.project;
    generateKmz = prefs.defaultKmz;
    // Recargar GEO_UBI si ya estaba abierto para que tome la nueva clave y cargue el trazo JUSHR privado
    if (geoLoaded) {
      $('geoubiFrame').src = './geovisor.html?embedded=ios&t=' + Date.now();
    }
    refreshHud();
    $('settingsDialog').close();
    showToast('✅ Ajustes guardados en este equipo');
  }

  function resetLogo() {
    prefs = E.savePrefs({ customLogoDataUrl: '' });
    $('ivSettingsLogo').src = './icons/icon-192.png';
    showToast('Logo restaurado a GEONOTA');
  }

  // --------------------------------------------------------------------------
  // 6. GEO_UBI EMBEBIDO EN LA MISMA APP iOS
  // --------------------------------------------------------------------------
  let geoLoaded = false;
  function openGeoUbi() {
    closeMenu();
    const ov = $('geoubiOverlay');
    const fr = $('geoubiFrame');
    if (!geoLoaded) {
      fr.src = './geovisor.html?embedded=ios';
      geoLoaded = true;
    }
    ov.classList.add('open');
  }

  function closeGeoUbi() {
    $('geoubiOverlay').classList.remove('open');
  }

  // --------------------------------------------------------------------------
  // 7. EVENTOS Y ARRANQUE
  // --------------------------------------------------------------------------
  $('nativeCameraInput').addEventListener('change', (ev) => {
    const file = ev.target.files && ev.target.files[0];
    if (file) processCaptureSource(file);
    ev.target.value = '';
  });

  $('logoFileInput').addEventListener('change', (ev) => {
    const file = ev.target.files && ev.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, 256 / Math.max(img.width, img.height));
        const c = document.createElement('canvas');
        c.width = Math.max(1, Math.round(img.width * scale));
        c.height = Math.max(1, Math.round(img.height * scale));
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        const dataUrl = c.toDataURL('image/png');
        prefs = E.savePrefs({ customLogoDataUrl: dataUrl });
        $('ivSettingsLogo').src = dataUrl;
        showToast('Logotipo personalizado guardado');
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
    ev.target.value = '';
  });

  window.addEventListener('online', () => {
    if (prefs.autoSync && prefs.scriptUrl) {
      syncAllPending();
    }
  });

  // Registrar Service Worker para funcionamiento offline (trazo JUSHR + app completa)
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }

  $('etProject').value = prefs.project;
  refreshHud();
  updateThumbBadge();
  startCamera();
  startGps();
  initCompass();
  setInterval(refreshHud, 1000);
  if (autoConfigured) {
    showToast('✅ App configurada automáticamente con Drive');
  } else if (!prefs.scriptUrl || !prefs.teamCode) {
    setTimeout(() => {
      showToast('🔒 Ingresa tu URL de Drive y clave privada de equipo', 3500);
      openSettings();
    }, 600);
  }

  window.GeoNotaApp = {
    startCamera,
    flipCamera,
    requestIosCompass,
    toggleMenu,
    toggleKmz,
    toggleQuality,
    setQuickNote,
    captureFromVideo,
    syncAllPending,
    openHudFields,
    openGallery,
    toggleGalleryView,
    enterGallerySelection,
    exitGallerySelection,
    toggleGallerySelectAll,
    onGalleryItemClick,
    batchUploadSelected,
    batchShareSelected,
    batchKmzSelected,
    batchDeleteSelected,
    openDetail,
    shareDetailPhoto,
    exportDetailKmz,
    handleDetailDrive,
    deleteDetailPhoto,
    openSettings,
    testDriveInSettings,
    copyTeamSetupLink,
    saveSettings,
    resetLogo,
    openGeoUbi,
    closeGeoUbi
  };
})();

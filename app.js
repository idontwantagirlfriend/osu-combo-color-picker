(() => {
  "use strict";

  const DEFAULT_ASSETS = {
    hitcircle: "assets/skin/hitcircle.png",
    hitcircleoverlay: "assets/skin/hitcircleoverlay.png",
  };

  const CLIPBOARD_SVG = `
    <svg class="icon-clipboard" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect>
      <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path>
    </svg>
  `;

  const CHECK_SVG = `
    <svg class="icon-clipboard" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <polyline points="20 6 9 17 4 12"></polyline>
    </svg>
  `;

  // Curated palette swatches (example combos + popular osu! skinning colors)
  const PRESET_PALETTE = [
    [255, 250, 83],
    [176, 255, 108],
    [37, 185, 239],
    [255, 155, 155],
    [255, 102, 170],
    [255, 192, 0],
    [0, 202, 0],
    [18, 124, 255],
    [242, 24, 57],
    [187, 134, 252],
    [100, 255, 218],
    [255, 138, 101],
    [255, 82, 82],
    [255, 215, 64],
    [105, 240, 174],
    [64, 196, 255],
    [124, 77, 255],
    [255, 64, 129],
    [224, 224, 224],
    [144, 164, 174],
    [255, 183, 197],
    [181, 234, 215],
    [199, 206, 234],
    [255, 218, 193],
  ];

  // Application State
  const state = {
    combos: [], // Array of { r, g, b, h, s, v, baseR, baseG, baseB, baseH, baseS, baseV }
    activeIndex: 0,
    colorSystem: "rgb", // "rgb" | "hsb" | "both"
    offsets: {
      r: 0, // -255..255
      g: 0, // -255..255
      b: 0, // -255..255
      h: 0, // -180..180
      s: 0, // -100..100
      v: 0, // -100..100
    },
    headerComments: ["// round #1 (reddish)"],
    assets: {
      hitcircle: {
        url: DEFAULT_ASSETS.hitcircle,
        loaded: false,
        isStub: false,
        width: 0,
        height: 0,
        reason: "",
      },
      hitcircleoverlay: {
        url: DEFAULT_ASSETS.hitcircleoverlay,
        loaded: false,
        isStub: false,
        width: 0,
        height: 0,
        reason: "",
      },
    },
    isUpdatingFromTextarea: false,
  };

  // DOM References
  const dom = {
    tintFilterDefs: document.getElementById("tint-filter-defs"),
    statusHitcircle: document.getElementById("status-hitcircle"),
    statusHitcircleText: document.getElementById("status-hitcircle-text"),
    statusOverlay: document.getElementById("status-hitcircleoverlay"),
    statusOverlayText: document.getElementById("status-hitcircleoverlay-text"),
    fileHitcircle: document.getElementById("file-hitcircle"),
    fileOverlay: document.getElementById("file-hitcircleoverlay"),
    comboTabs: document.getElementById("combo-tabs"),
    btnAddCombo: document.getElementById("btn-add-combo"),
    btnRemoveCombo: document.getElementById("btn-remove-combo"),
    sysBtns: document.querySelectorAll(".sys-btn"),
    panelRgb: document.getElementById("panel-rgb"),
    panelHsb: document.getElementById("panel-hsb"),
    svBoxWrap: document.getElementById("sv-box-wrap"),
    svCanvas: document.getElementById("sv-canvas"),
    svCursor: document.getElementById("sv-cursor"),
    activeColorSwatch: document.getElementById("active-color-swatch"),
    hueStrip: document.getElementById("hue-strip"),
    hexInput: document.getElementById("hex-input"),
    presetSwatches: document.getElementById("preset-swatches"),
    sliderR: document.getElementById("slider-r"),
    sliderG: document.getElementById("slider-g"),
    sliderB: document.getElementById("slider-b"),
    numR: document.getElementById("num-r"),
    numG: document.getElementById("num-g"),
    numB: document.getElementById("num-b"),
    sliderH: document.getElementById("slider-h"),
    sliderS: document.getElementById("slider-s"),
    sliderV: document.getElementById("slider-v"),
    numH: document.getElementById("num-h"),
    numS: document.getElementById("num-s"),
    numV: document.getElementById("num-v"),
    knobs: document.querySelectorAll(".offset-knob"),
    configMirror: document.getElementById("config-mirror"),
    configTextarea: document.getElementById("config-textarea"),
    btnCopyConfig: document.getElementById("btn-copy-config"),
    ctrlCircleSize: document.getElementById("ctrl-circle-size"),
    ctrlCircleGap: document.getElementById("ctrl-circle-gap"),
    ctrlBgLuma: document.getElementById("ctrl-bg-luma"),
    ctrlShowNumbers: document.getElementById("ctrl-show-numbers"),
    playfield: document.getElementById("playfield"),
    comboRows: document.getElementById("combo-rows"),
  };

  // ============================================================================
  // Color Math Utilities (RGB <-> HSB/HSV <-> Hex)
  // ============================================================================

  function clamp(val, min, max) {
    return Math.min(max, Math.max(min, val));
  }

  function rgbToHsb(r, g, b) {
    const rn = r / 255;
    const gn = g / 255;
    const bn = b / 255;
    const max = Math.max(rn, gn, bn);
    const min = Math.min(rn, gn, bn);
    const d = max - min;

    let h = 0;
    const s = max === 0 ? 0 : (d / max) * 100;
    const v = max * 100;

    if (d !== 0) {
      if (max === rn) {
        h = ((gn - bn) / d + (gn < bn ? 6 : 0)) * 60;
      } else if (max === gn) {
        h = ((bn - rn) / d + 2) * 60;
      } else {
        h = ((rn - gn) / d + 4) * 60;
      }
    }

    return {
      h: Math.round(h) % 360,
      s: Math.round(s),
      v: Math.round(v),
    };
  }

  function hsbToRgb(h, s, v) {
    const hn = ((h % 360) + 360) % 360;
    const sn = clamp(s, 0, 100) / 100;
    const vn = clamp(v, 0, 100) / 100;

    const c = vn * sn;
    const x = c * (1 - Math.abs(((hn / 60) % 2) - 1));
    const m = vn - c;

    let r1 = 0,
      g1 = 0,
      b1 = 0;
    if (hn < 60) {
      r1 = c;
      g1 = x;
    } else if (hn < 120) {
      r1 = x;
      g1 = c;
    } else if (hn < 180) {
      g1 = c;
      b1 = x;
    } else if (hn < 240) {
      g1 = x;
      b1 = c;
    } else if (hn < 300) {
      r1 = x;
      b1 = c;
    } else {
      r1 = c;
      b1 = x;
    }

    return {
      r: Math.round((r1 + m) * 255),
      g: Math.round((g1 + m) * 255),
      b: Math.round((b1 + m) * 255),
    };
  }

  function rgbToHex(r, g, b) {
    const toHex = (n) => clamp(Math.round(n), 0, 255).toString(16).padStart(2, "0");
    return `#${toHex(r)}${toHex(g)}${toHex(b)}`.toUpperCase();
  }

  function hexToRgb(hexStr) {
    const clean = hexStr.trim().replace(/^#/, "");
    if (/^[0-9a-fA-F]{3}$/.test(clean)) {
      return {
        r: parseInt(clean[0] + clean[0], 16),
        g: parseInt(clean[1] + clean[1], 16),
        b: parseInt(clean[2] + clean[2], 16),
      };
    }
    if (/^[0-9a-fA-F]{6}$/.test(clean)) {
      return {
        r: parseInt(clean.slice(0, 2), 16),
        g: parseInt(clean.slice(2, 4), 16),
        b: parseInt(clean.slice(4, 6), 16),
      };
    }
    return null;
  }

  function makeComboFromRgb(r, g, b) {
    const cr = clamp(Math.round(r), 0, 255);
    const cg = clamp(Math.round(g), 0, 255);
    const cb = clamp(Math.round(b), 0, 255);
    const { h, s, v } = rgbToHsb(cr, cg, cb);
    const combo = {
      baseR: cr,
      baseG: cg,
      baseB: cb,
      baseH: h,
      baseS: s,
      baseV: v,
      r: cr,
      g: cg,
      b: cb,
      h,
      s,
      v,
    };
    applyGlobalOffsetsToCombo(combo);
    return combo;
  }

  /**
   * Computes a combo's effective (r, g, b, h, s, v) by applying state.offsets
   * to the combo's base color.
   */
  function applyGlobalOffsetsToCombo(combo) {
    const off = state.offsets;
    let r1 = combo.baseR;
    let g1 = combo.baseG;
    let b1 = combo.baseB;
    let h1 = combo.baseH;
    let s1 = combo.baseS;
    let v1 = combo.baseV;

    if (off.h !== 0 || off.s !== 0 || off.v !== 0) {
      h1 = ((combo.baseH + off.h) % 360 + 360) % 360;
      s1 = clamp(Math.round(combo.baseS + off.s), 0, 100);
      v1 = clamp(Math.round(combo.baseV + off.v), 0, 100);
      const rgbFromHsb = hsbToRgb(h1, s1, v1);
      r1 = rgbFromHsb.r;
      g1 = rgbFromHsb.g;
      b1 = rgbFromHsb.b;
    }

    combo.r = clamp(Math.round(r1 + off.r), 0, 255);
    combo.g = clamp(Math.round(g1 + off.g), 0, 255);
    combo.b = clamp(Math.round(b1 + off.b), 0, 255);

    if (off.r !== 0 || off.g !== 0 || off.b !== 0) {
      const hsb = rgbToHsb(combo.r, combo.g, combo.b);
      combo.h = hsb.s > 0 && hsb.v > 0 ? hsb.h : h1;
      combo.s = hsb.v > 0 ? hsb.s : s1;
      combo.v = hsb.v;
    } else {
      combo.h = h1;
      combo.s = s1;
      combo.v = v1;
    }
  }

  /**
   * Permanently bakes a channel's global offset into every combo's base (slider) values
   * and resets that channel's offset knob to 0.
   */
  function bakeOffsetToSliders(channel) {
    const val = state.offsets[channel] || 0;
    if (val === 0) return;

    state.combos.forEach((combo) => {
      if (channel === "r" || channel === "g" || channel === "b") {
        if (channel === "r") combo.baseR = clamp(Math.round(combo.baseR + val), 0, 255);
        if (channel === "g") combo.baseG = clamp(Math.round(combo.baseG + val), 0, 255);
        if (channel === "b") combo.baseB = clamp(Math.round(combo.baseB + val), 0, 255);
        const hsb = rgbToHsb(combo.baseR, combo.baseG, combo.baseB);
        if (hsb.s > 0 && hsb.v > 0) combo.baseH = hsb.h;
        if (hsb.v > 0) combo.baseS = hsb.s;
        combo.baseV = hsb.v;
      } else if (channel === "h" || channel === "s" || channel === "v") {
        if (channel === "h") combo.baseH = ((combo.baseH + val) % 360 + 360) % 360;
        if (channel === "s") combo.baseS = clamp(Math.round(combo.baseS + val), 0, 100);
        if (channel === "v") combo.baseV = clamp(Math.round(combo.baseV + val), 0, 100);
        const rgb = hsbToRgb(combo.baseH, combo.baseS, combo.baseV);
        combo.baseR = rgb.r;
        combo.baseG = rgb.g;
        combo.baseB = rgb.b;
      }
    });

    state.offsets[channel] = 0;
    updateAllKnobsUI();
    applyGlobalOffsetsToAllCombos();
    updatePickerControlsUI();
  }

  function applyGlobalOffsetsToAllCombos() {
    state.combos.forEach((combo) => {
      applyGlobalOffsetsToCombo(combo);
    });
    updateAllCombosVisuals();
  }

  function resetAllOffsets() {
    state.offsets.r = 0;
    state.offsets.g = 0;
    state.offsets.b = 0;
    state.offsets.h = 0;
    state.offsets.s = 0;
    state.offsets.v = 0;
    updateAllKnobsUI();
  }

  // ============================================================================
  // Skin Asset Loader & Stub File Detection
  // ============================================================================

  function analyzeImageStub(img) {
    const w = img.naturalWidth || 0;
    const h = img.naturalHeight || 0;

    if (w === 0 || h === 0) {
      return { isStub: true, width: w, height: h, reason: "empty" };
    }

    if (w <= 4 || h <= 4) {
      return { isStub: true, width: w, height: h, reason: `${w}×${h} stub` };
    }

    try {
      const canvas = document.createElement("canvas");
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext("2d");
      ctx.drawImage(img, 0, 0);
      const data = ctx.getImageData(0, 0, w, h).data;
      let hasVisiblePixel = false;
      for (let i = 3; i < data.length; i += 4) {
        if (data[i] > 1) {
          hasVisiblePixel = true;
          break;
        }
      }
      if (!hasVisiblePixel) {
        return { isStub: true, width: w, height: h, reason: `${w}×${h} stub` };
      }
    } catch (_err) {
      // Fallback to dimension check when running under strict file:// origin
    }

    return { isStub: false, width: w, height: h, reason: `${w}×${h}` };
  }

  function loadSkinAsset(key, url) {
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        const analysis = analyzeImageStub(img);
        state.assets[key] = {
          url,
          loaded: true,
          isStub: analysis.isStub,
          width: analysis.width,
          height: analysis.height,
          reason: analysis.reason,
        };
        updateAssetStatusUI();
        renderComboRows();
        resolve();
      };
      img.onerror = () => {
        state.assets[key] = {
          url,
          loaded: false,
          isStub: true,
          width: 0,
          height: 0,
          reason: "stub",
        };
        updateAssetStatusUI();
        renderComboRows();
        resolve();
      };
      img.src = url;
    });
  }

  function updateAssetStatusUI() {
    const hc = state.assets.hitcircle;
    const hco = state.assets.hitcircleoverlay;

    dom.statusHitcircleText.textContent = `hitcircle.png (${hc.reason})`;
    dom.statusHitcircle.className = `asset-pill ${hc.isStub ? "stub" : "active"}`;
    dom.statusHitcircle.title = "Click or drop file to change hitcircle.png • Right-click to reset";

    dom.statusOverlayText.textContent = `hitcircleoverlay.png (${hco.reason})`;
    dom.statusOverlay.className = `asset-pill ${hco.isStub ? "stub" : "active"}`;
    dom.statusOverlay.title = "Click or drop file to change hitcircleoverlay.png • Right-click to reset";
  }

  // ============================================================================
  // Config Parsing & Generation (skin.ini format)
  // ============================================================================

  function parseConfigText(text) {
    const lines = text.split(/\r?\n/);
    const parsedCombos = [];
    const comments = [];
    let seenFirstCombo = false;

    const comboRegex = /^\s*Combo([1-8])?\s*:\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})(?:\s*(?:\/\/.*))?\s*$/i;

    for (const rawLine of lines) {
      const trimmed = rawLine.trim();
      if (!trimmed) continue;

      const match = rawLine.match(comboRegex);
      if (match) {
        seenFirstCombo = true;
        const r = clamp(parseInt(match[2], 10), 0, 255);
        const g = clamp(parseInt(match[3], 10), 0, 255);
        const b = clamp(parseInt(match[4], 10), 0, 255);
        const explicitIndex = match[1] ? parseInt(match[1], 10) : null;
        parsedCombos.push({ explicitIndex, r, g, b });
      } else if (!seenFirstCombo && (trimmed.startsWith("//") || trimmed.startsWith(";") || trimmed.startsWith("#"))) {
        comments.push(rawLine);
      }
    }

    if (parsedCombos.length === 0) {
      return null;
    }

    // Preserve top-to-bottom line appearance order (so nudging or duplicating lines in the code window works directly)
    const ordered = parsedCombos.slice(0, 8);

    return {
      rgbList: ordered,
      comments,
    };
  }

  function formatConfigText() {
    const out = [];
    if (state.headerComments && state.headerComments.length > 0) {
      out.push(...state.headerComments);
    }
    state.combos.forEach((c, idx) => {
      out.push(`Combo${idx + 1}: ${c.r},${c.g},${c.b}`);
    });
    return out.join("\n");
  }

  function syncConfigTextarea() {
    if (state.isUpdatingFromTextarea) return;
    dom.configTextarea.value = formatConfigText();
  }

  function applyConfigFromTextarea() {
    const text = dom.configTextarea.value;
    const result = parseConfigText(text);
    if (!result) return false;

    resetAllOffsets();
    state.combos = result.rgbList.map((item) => makeComboFromRgb(item.r, item.g, item.b));
    state.headerComments = result.comments;
    if (state.activeIndex >= state.combos.length) {
      state.activeIndex = state.combos.length - 1;
    }

    renderAll();
    return true;
  }

  // ============================================================================
  // SVG Multiplicative Filter Management
  // ============================================================================

  function updateSvgTintFilters() {
    dom.tintFilterDefs.innerHTML = "";
    state.combos.forEach((combo, idx) => {
      const rNorm = (combo.r / 255).toFixed(5);
      const gNorm = (combo.g / 255).toFixed(5);
      const bNorm = (combo.b / 255).toFixed(5);

      const filter = document.createElementNS("http://www.w3.org/2000/svg", "filter");
      filter.setAttribute("id", `combo-tint-${idx}`);
      filter.setAttribute("color-interpolation-filters", "sRGB");
      filter.setAttribute("x", "0%");
      filter.setAttribute("y", "0%");
      filter.setAttribute("width", "100%");
      filter.setAttribute("height", "100%");

      const matrix = document.createElementNS("http://www.w3.org/2000/svg", "feColorMatrix");
      matrix.setAttribute("type", "matrix");
      matrix.setAttribute(
        "values",
        `${rNorm} 0 0 0 0  0 ${gNorm} 0 0 0  0 0 ${bNorm} 0 0  0 0 0 1 0`
      );

      filter.appendChild(matrix);
      dom.tintFilterDefs.appendChild(filter);
    });
  }

  function updateSingleSvgTintFilter(idx) {
    const combo = state.combos[idx];
    if (!combo) return;
    const filter = document.getElementById(`combo-tint-${idx}`);
    if (!filter) {
      updateSvgTintFilters();
      return;
    }
    const matrix = filter.querySelector("feColorMatrix");
    if (matrix) {
      const rNorm = (combo.r / 255).toFixed(5);
      const gNorm = (combo.g / 255).toFixed(5);
      const bNorm = (combo.b / 255).toFixed(5);
      matrix.setAttribute(
        "values",
        `${rNorm} 0 0 0 0  0 ${gNorm} 0 0 0  0 0 ${bNorm} 0 0  0 0 0 1 0`
      );
    }
  }

  // ============================================================================
  // 2D Saturation-Brightness Palette Canvas
  // ============================================================================

  function drawSvCanvas(hue) {
    const canvas = dom.svCanvas;
    const ctx = canvas.getContext("2d");
    const w = canvas.width;
    const h = canvas.height;

    const pureRgb = hsbToRgb(hue, 100, 100);
    ctx.fillStyle = `rgb(${pureRgb.r}, ${pureRgb.g}, ${pureRgb.b})`;
    ctx.fillRect(0, 0, w, h);

    const gradWhite = ctx.createLinearGradient(0, 0, w, 0);
    gradWhite.addColorStop(0, "rgba(255, 255, 255, 1)");
    gradWhite.addColorStop(1, "rgba(255, 255, 255, 0)");
    ctx.fillStyle = gradWhite;
    ctx.fillRect(0, 0, w, h);

    const gradBlack = ctx.createLinearGradient(0, 0, 0, h);
    gradBlack.addColorStop(0, "rgba(0, 0, 0, 0)");
    gradBlack.addColorStop(1, "rgba(0, 0, 0, 1)");
    ctx.fillStyle = gradBlack;
    ctx.fillRect(0, 0, w, h);
  }

  function updateSvCursor(s, v) {
    dom.svCursor.style.left = `${clamp(s, 0, 100)}%`;
    dom.svCursor.style.top = `${100 - clamp(v, 0, 100)}%`;
  }

  // ============================================================================
  // Rotary Offset Knobs (SVG Gauge + Dial)
  // ============================================================================

  const KNOB_MAX_ANGLE = 135; // -135 deg to +135 deg

  function polarToCartesian(cx, cy, r, angleDegFromTop) {
    const rad = ((angleDegFromTop - 90) * Math.PI) / 180;
    return {
      x: cx + r * Math.cos(rad),
      y: cy + r * Math.sin(rad),
    };
  }

  function describeArc(cx, cy, r, startAngle, endAngle) {
    if (Math.abs(endAngle - startAngle) < 0.1) return "";
    const s = Math.min(startAngle, endAngle);
    const e = Math.max(startAngle, endAngle);
    const start = polarToCartesian(cx, cy, r, e);
    const end = polarToCartesian(cx, cy, r, s);
    const largeArcFlag = e - s <= 180 ? "0" : "1";
    return `M ${start.x.toFixed(2)} ${start.y.toFixed(2)} A ${r} ${r} 0 ${largeArcFlag} 0 ${end.x.toFixed(2)} ${end.y.toFixed(2)}`;
  }

  function updateSingleKnobUI(knobEl) {
    const channel = knobEl.dataset.channel;
    const min = Number(knobEl.dataset.min);
    const max = Number(knobEl.dataset.max);
    const val = state.offsets[channel] || 0;

    const ratio = val >= 0 ? val / max : val / Math.abs(min);
    const angle = clamp(ratio, -1, 1) * KNOB_MAX_ANGLE;

    knobEl.style.setProperty("--knob-angle", `${angle.toFixed(1)}deg`);
    knobEl.setAttribute("aria-valuenow", String(val));
    knobEl.classList.toggle("has-offset", val !== 0);

    const arcPath = knobEl.querySelector(".offset-knob-arc");
    if (arcPath) {
      arcPath.setAttribute("d", describeArc(14, 14, 12.2, 0, angle));
    }
  }

  function updateAllKnobsUI() {
    dom.knobs.forEach((knobEl) => updateSingleKnobUI(knobEl));
  }

  function initOffsetKnobs() {
    const fullTrackD = describeArc(14, 14, 12.2, -KNOB_MAX_ANGLE, KNOB_MAX_ANGLE);

    dom.knobs.forEach((knobEl) => {
      const channel = knobEl.dataset.channel;
      const min = Number(knobEl.dataset.min);
      const max = Number(knobEl.dataset.max);

      knobEl.innerHTML = `
        <svg class="offset-knob-svg" viewBox="0 0 28 28" aria-hidden="true">
          <path class="offset-knob-track" d="${fullTrackD}"></path>
          <path class="offset-knob-arc" d=""></path>
        </svg>
        <div class="offset-knob-dial"></div>
      `;

      const setOffsetValue = (nextVal) => {
        const clamped = clamp(Math.round(nextVal), min, max);
        if (state.offsets[channel] === clamped) return;
        state.offsets[channel] = clamped;
        updateSingleKnobUI(knobEl);
        applyGlobalOffsetsToAllCombos();
      };

      // Pointer drag (vertical & horizontal)
      let dragging = false;
      let movedDuringDrag = false;
      let startX = 0;
      let startY = 0;
      let startVal = 0;
      let lastTapTime = 0;
      let lastTapX = 0;
      let lastTapY = 0;

      knobEl.addEventListener("pointerdown", (e) => {
        if (e.button !== 0) return;

        // Alt + Left Click: reset knob offset to 0
        if (e.altKey) {
          e.preventDefault();
          setOffsetValue(0);
          return;
        }

        // Control + Left Click: make offset permanent on the slider
        if (e.ctrlKey || e.metaKey) {
          e.preventDefault();
          bakeOffsetToSliders(channel);
          return;
        }

        // Double-click detection (works even with pointer capture)
        const now = performance.now();
        if (
          now - lastTapTime < 320 &&
          Math.hypot(e.clientX - lastTapX, e.clientY - lastTapY) < 10
        ) {
          e.preventDefault();
          lastTapTime = 0;
          setOffsetValue(0);
          return;
        }

        dragging = true;
        movedDuringDrag = false;
        startX = e.clientX;
        startY = e.clientY;
        startVal = state.offsets[channel] || 0;
        knobEl.classList.add("dragging");
        knobEl.setPointerCapture(e.pointerId);
      });

      knobEl.addEventListener("pointermove", (e) => {
        if (!dragging) return;
        const dy = startY - e.clientY;
        const dx = e.clientX - startX;
        if (Math.hypot(dx, dy) > 3) {
          movedDuringDrag = true;
        }
        const sensitivity = e.shiftKey ? 0.35 : 1.35;
        const span = max - min;
        const delta = ((dy + dx * 0.5) / 140) * (span * 0.5) * sensitivity;
        setOffsetValue(startVal + delta);
      });

      const stopDrag = (e) => {
        if (!dragging) return;
        dragging = false;
        knobEl.classList.remove("dragging");
        if (!movedDuringDrag && e) {
          lastTapTime = performance.now();
          lastTapX = e.clientX;
          lastTapY = e.clientY;
        } else {
          lastTapTime = 0;
        }
      };

      knobEl.addEventListener("pointerup", stopDrag);
      knobEl.addEventListener("pointercancel", stopDrag);

      // Native dblclick fallback to reset knob offset to 0
      knobEl.addEventListener("dblclick", (e) => {
        e.preventDefault();
        setOffsetValue(0);
      });

      // Mouse wheel adjust
      knobEl.addEventListener(
        "wheel",
        (e) => {
          e.preventDefault();
          const step = e.shiftKey ? 1 : Math.max(1, Math.round((max - min) / 60));
          const dir = e.deltaY < 0 ? 1 : -1;
          setOffsetValue((state.offsets[channel] || 0) + dir * step);
        },
        { passive: false }
      );

      // Prevent macOS Ctrl+Click from opening context menu on the knob
      knobEl.addEventListener("contextmenu", (e) => {
        if (e.ctrlKey) {
          e.preventDefault();
        }
      });

      // Keyboard navigation
      knobEl.addEventListener("keydown", (e) => {
        const step = e.shiftKey ? 10 : 1;
        if (e.key === "ArrowUp" || e.key === "ArrowRight") {
          e.preventDefault();
          setOffsetValue((state.offsets[channel] || 0) + step);
        } else if (e.key === "ArrowDown" || e.key === "ArrowLeft") {
          e.preventDefault();
          setOffsetValue((state.offsets[channel] || 0) - step);
        } else if (e.key === "Home" || e.key === "0") {
          e.preventDefault();
          setOffsetValue(0);
        }
      });

      updateSingleKnobUI(knobEl);
    });
  }

  // ============================================================================
  // UI Rendering
  // ============================================================================

  function renderComboTabs() {
    dom.comboTabs.innerHTML = "";
    state.combos.forEach((combo, idx) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `combo-tab ${idx === state.activeIndex ? "active" : ""}`;
      btn.style.backgroundColor = `rgb(${combo.r}, ${combo.g}, ${combo.b})`;
      btn.setAttribute("aria-label", `Combo ${idx + 1}`);
      btn.setAttribute("aria-selected", idx === state.activeIndex ? "true" : "false");

      btn.addEventListener("click", () => {
        state.activeIndex = idx;
        renderAll();
      });
      dom.comboTabs.appendChild(btn);
    });

    dom.btnAddCombo.disabled = state.combos.length >= 8;
    dom.btnRemoveCombo.disabled = state.combos.length <= 1;
  }

  function renderComboRows() {
    updateSvgTintFilters();
    dom.comboRows.innerHTML = "";

    const hc = state.assets.hitcircle;
    const hco = state.assets.hitcircleoverlay;

    state.combos.forEach((combo, idx) => {
      const row = document.createElement("div");
      row.className = `combo-row ${idx === state.activeIndex ? "active" : ""}`;
      row.dataset.comboIndex = String(idx);
      row.tabIndex = 0;

      const info = document.createElement("div");
      info.className = "combo-row-info";

      // Minimal left-hand drag handle (no caption text)
      const handle = document.createElement("span");
      handle.className = "combo-drag-handle";
      handle.setAttribute("aria-label", "Drag to reorder");
      handle.innerHTML = `
        <svg viewBox="0 0 10 16" width="10" height="16" fill="currentColor" aria-hidden="true">
          <circle cx="2.5" cy="3" r="1.2"></circle>
          <circle cx="7.5" cy="3" r="1.2"></circle>
          <circle cx="2.5" cy="8" r="1.2"></circle>
          <circle cx="7.5" cy="8" r="1.2"></circle>
          <circle cx="2.5" cy="13" r="1.2"></circle>
          <circle cx="7.5" cy="13" r="1.2"></circle>
        </svg>
      `;

      const pill = document.createElement("span");
      pill.className = "combo-swatch-pill";
      pill.style.backgroundColor = `rgb(${combo.r}, ${combo.g}, ${combo.b})`;

      const values = document.createElement("div");
      values.className = "combo-row-values";
      values.innerHTML = `
        <span class="val-rgb">RGB: ${combo.r}, ${combo.g}, ${combo.b}</span>
        <span class="val-hsb">HSB: ${combo.h}°, ${combo.s}%, ${combo.v}%</span>
      `;

      info.appendChild(handle);
      info.appendChild(pill);
      info.appendChild(values);

      const circlesGroup = document.createElement("div");
      circlesGroup.className = "combo-circles-group";

      for (let c = 1; c <= 4; c++) {
        const circle = document.createElement("div");
        circle.className = "hitcircle";
        circle.dataset.circleNumber = String(c);

        if (hc.isStub && hco.isStub) {
          const empty = document.createElement("div");
          empty.className = "hitcircle-empty-notice";
          empty.textContent = "No skin assets";
          circle.appendChild(empty);
        } else {
          if (!hc.isStub) {
            const baseImg = document.createElement("img");
            baseImg.className = "hitcircle-base";
            baseImg.src = hc.url;
            baseImg.alt = "";
            baseImg.style.filter = `url(#combo-tint-${idx})`;
            circle.appendChild(baseImg);
          }

          if (!hco.isStub) {
            const overlayImg = document.createElement("img");
            overlayImg.className = "hitcircle-overlay";
            overlayImg.src = hco.url;
            overlayImg.alt = "";
            circle.appendChild(overlayImg);
          }

          const numSpan = document.createElement("span");
          numSpan.className = "hitcircle-number";
          numSpan.textContent = String(c);
          circle.appendChild(numSpan);
        }

        circlesGroup.appendChild(circle);
      }

      row.appendChild(info);
      row.appendChild(circlesGroup);

      // Smooth multi-slot drag-to-arrange via left handle
      let draggingRow = false;
      let startY = 0;
      let origIdx = idx;
      let currentTargetIdx = idx;
      let rowsSnapshot = [];
      let rectsSnapshot = [];
      let stepHeight = 0;
      let minDy = 0;
      let maxDy = 0;
      let initialCombos = [];
      let activeComboRef = null;

      handle.addEventListener("pointerdown", (e) => {
        if (e.button !== 0) return;
        e.stopPropagation();
        e.preventDefault();

        rowsSnapshot = Array.from(dom.comboRows.querySelectorAll(".combo-row"));
        origIdx = rowsSnapshot.indexOf(row);
        if (origIdx === -1) return;

        rectsSnapshot = rowsSnapshot.map((r) => r.getBoundingClientRect());
        stepHeight =
          rowsSnapshot.length > 1
            ? rectsSnapshot[1].top - rectsSnapshot[0].top
            : rectsSnapshot[0].height + 16;

        minDy = rectsSnapshot[0].top - rectsSnapshot[origIdx].top - 12;
        maxDy = rectsSnapshot[rowsSnapshot.length - 1].top - rectsSnapshot[origIdx].top + 12;

        startY = e.clientY;
        currentTargetIdx = origIdx;
        initialCombos = [...state.combos];
        activeComboRef = state.combos[state.activeIndex];
        draggingRow = true;

        dom.comboRows.classList.add("is-reordering");
        row.classList.add("dragging");
        handle.setPointerCapture(e.pointerId);
      });

      handle.addEventListener("pointermove", (e) => {
        if (!draggingRow) return;
        const dy = clamp(e.clientY - startY, minDy, maxDy);

        // Make dragged entry follow the cursor directly
        row.style.transform = `translate3d(0, ${dy}px, 0)`;

        // Determine target slot index from vertical displacement
        const newTargetIdx = clamp(
          Math.round(origIdx + dy / stepHeight),
          0,
          rowsSnapshot.length - 1
        );

        // Slide other entries to make room for the dragged entry
        rowsSnapshot.forEach((otherRow, i) => {
          if (i === origIdx) return;
          let shift = 0;
          if (origIdx < newTargetIdx && i > origIdx && i <= newTargetIdx) {
            shift = -stepHeight;
          } else if (origIdx > newTargetIdx && i >= newTargetIdx && i < origIdx) {
            shift = stepHeight;
          }
          otherRow.style.transform = shift ? `translate3d(0, ${shift}px, 0)` : "";
        });

        if (newTargetIdx !== currentTargetIdx) {
          currentTargetIdx = newTargetIdx;
          const nextCombos = [...initialCombos];
          const [moved] = nextCombos.splice(origIdx, 1);
          nextCombos.splice(newTargetIdx, 0, moved);
          state.combos = nextCombos;
          state.activeIndex = Math.max(0, state.combos.indexOf(activeComboRef));

          renderComboTabs();
          syncConfigTextarea();
        }
      });

      const endRowDrag = (e) => {
        if (!draggingRow) return;
        e.stopPropagation();
        draggingRow = false;
        dom.comboRows.classList.remove("is-reordering");
        row.classList.remove("dragging");

        const finalIdx = currentTargetIdx;
        renderAll();
        const focusedRow = dom.comboRows.querySelector(`.combo-row[data-combo-index="${finalIdx}"]`);
        if (focusedRow) focusedRow.focus();
      };

      handle.addEventListener("pointerup", endRowDrag);
      handle.addEventListener("pointercancel", endRowDrag);

      // Select & focus playfield entry on click
      row.addEventListener("click", () => {
        const currentIdx = Number(row.dataset.comboIndex);
        if (state.activeIndex !== currentIdx) {
          state.activeIndex = currentIdx;
          renderAll();
          const focusedRow = dom.comboRows.querySelector(`.combo-row[data-combo-index="${currentIdx}"]`);
          if (focusedRow) focusedRow.focus();
        } else {
          row.focus();
        }
      });

      // Up/Down arrow keys while focusing playfield entry to reorder
      row.addEventListener("keydown", (e) => {
        if (e.target !== row) return;
        if (e.altKey || e.ctrlKey || e.metaKey) return;
        if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return;

        e.preventDefault();
        e.stopPropagation();

        const currentIdx = Number(row.dataset.comboIndex);
        const dir = e.key === "ArrowUp" ? -1 : 1;
        const targetIdx = currentIdx + dir;
        if (targetIdx < 0 || targetIdx >= state.combos.length) return;

        const [movedCombo] = state.combos.splice(currentIdx, 1);
        state.combos.splice(targetIdx, 0, movedCombo);
        state.activeIndex = targetIdx;

        renderAll();
        const movedRow = dom.comboRows.querySelector(`.combo-row[data-combo-index="${targetIdx}"]`);
        if (movedRow) movedRow.focus();
      });

      dom.comboRows.appendChild(row);
    });
  }

  function updateComboVisualAtIndex(idx) {
    const combo = state.combos[idx];
    if (!combo) return;

    updateSingleSvgTintFilter(idx);

    const tabs = dom.comboTabs.querySelectorAll(".combo-tab");
    if (tabs[idx]) {
      tabs[idx].style.backgroundColor = `rgb(${combo.r}, ${combo.g}, ${combo.b})`;
    }

    const row = dom.comboRows.querySelector(`.combo-row[data-combo-index="${idx}"]`);
    if (row) {
      const pill = row.querySelector(".combo-swatch-pill");
      if (pill) pill.style.backgroundColor = `rgb(${combo.r}, ${combo.g}, ${combo.b})`;
      const valRgb = row.querySelector(".val-rgb");
      const valHsb = row.querySelector(".val-hsb");
      if (valRgb) valRgb.textContent = `RGB: ${combo.r}, ${combo.g}, ${combo.b}`;
      if (valHsb) valHsb.textContent = `HSB: ${combo.h}°, ${combo.s}%, ${combo.v}%`;
    }
  }

  function updateActiveComboVisuals() {
    updateComboVisualAtIndex(state.activeIndex);
    updatePickerControlsUI();
    syncConfigTextarea();
  }

  function updateAllCombosVisuals() {
    state.combos.forEach((_c, idx) => updateComboVisualAtIndex(idx));
    const active = state.combos[state.activeIndex];
    if (active) {
      dom.activeColorSwatch.style.backgroundColor = `rgb(${active.r}, ${active.g}, ${active.b})`;
    }
    syncConfigTextarea();
  }

  function updatePickerControlsUI() {
    const combo = state.combos[state.activeIndex];
    if (!combo) return;

    // Swatch previews effective color; sliders/inputs display base (slider) values unaffected by offset knobs
    dom.activeColorSwatch.style.backgroundColor = `rgb(${combo.r}, ${combo.g}, ${combo.b})`;

    const r = combo.baseR;
    const g = combo.baseG;
    const b = combo.baseB;
    const h = combo.baseH;
    const s = combo.baseS;
    const v = combo.baseV;

    drawSvCanvas(h);
    updateSvCursor(s, v);
    dom.hueStrip.value = String(h);

    if (document.activeElement !== dom.hexInput) {
      dom.hexInput.value = rgbToHex(r, g, b);
    }

    dom.sliderR.value = String(r);
    dom.sliderG.value = String(g);
    dom.sliderB.value = String(b);
    if (document.activeElement !== dom.numR) dom.numR.value = String(r);
    if (document.activeElement !== dom.numG) dom.numG.value = String(g);
    if (document.activeElement !== dom.numB) dom.numB.value = String(b);

    dom.sliderR.style.background = `linear-gradient(to right, rgb(0,${g},${b}), rgb(255,${g},${b}))`;
    dom.sliderG.style.background = `linear-gradient(to right, rgb(${r},0,${b}), rgb(${r},255,${b}))`;
    dom.sliderB.style.background = `linear-gradient(to right, rgb(${r},${g},0), rgb(${r},${g},255))`;

    dom.sliderH.value = String(h);
    dom.sliderS.value = String(s);
    dom.sliderV.value = String(v);
    if (document.activeElement !== dom.numH) dom.numH.value = String(h);
    if (document.activeElement !== dom.numS) dom.numS.value = String(s);
    if (document.activeElement !== dom.numV) dom.numV.value = String(v);

    const satStart = hsbToRgb(h, 0, Math.max(v, 25));
    const satEnd = hsbToRgb(h, 100, Math.max(v, 25));
    dom.sliderS.style.background = `linear-gradient(to right, rgb(${satStart.r},${satStart.g},${satStart.b}), rgb(${satEnd.r},${satEnd.g},${satEnd.b}))`;

    const valEnd = hsbToRgb(h, s, 100);
    dom.sliderV.style.background = `linear-gradient(to right, rgb(0,0,0), rgb(${valEnd.r},${valEnd.g},${valEnd.b}))`;
  }

  function renderAll() {
    renderComboTabs();
    renderComboRows();
    updatePickerControlsUI();
    updateAllKnobsUI();
    syncConfigTextarea();
  }

  // ============================================================================
  // Interactive Events & State Mutations
  // ============================================================================

  function setActiveRgb(r, g, b) {
    const combo = state.combos[state.activeIndex];
    if (!combo) return;
    combo.baseR = clamp(Math.round(r), 0, 255);
    combo.baseG = clamp(Math.round(g), 0, 255);
    combo.baseB = clamp(Math.round(b), 0, 255);
    const hsb = rgbToHsb(combo.baseR, combo.baseG, combo.baseB);
    if (hsb.s > 0 && hsb.v > 0) {
      combo.baseH = hsb.h;
    }
    if (hsb.v > 0) {
      combo.baseS = hsb.s;
    }
    combo.baseV = hsb.v;
    applyGlobalOffsetsToCombo(combo);
    updateActiveComboVisuals();
  }

  function setActiveHsb(h, s, v) {
    const combo = state.combos[state.activeIndex];
    if (!combo) return;
    combo.baseH = clamp(Math.round(h), 0, 360) % 360;
    combo.baseS = clamp(Math.round(s), 0, 100);
    combo.baseV = clamp(Math.round(v), 0, 100);
    const rgb = hsbToRgb(combo.baseH, combo.baseS, combo.baseV);
    combo.baseR = rgb.r;
    combo.baseG = rgb.g;
    combo.baseB = rgb.b;
    applyGlobalOffsetsToCombo(combo);
    updateActiveComboVisuals();
  }

  function initPresetSwatches() {
    dom.presetSwatches.innerHTML = "";
    PRESET_PALETTE.forEach(([r, g, b]) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "preset-swatch";
      btn.style.backgroundColor = `rgb(${r}, ${g}, ${b})`;
      btn.title = `RGB(${r}, ${g}, ${b})`;
      btn.setAttribute("aria-label", `RGB ${r}, ${g}, ${b}`);
      btn.addEventListener("click", () => {
        setActiveRgb(r, g, b);
      });
      dom.presetSwatches.appendChild(btn);
    });
  }

  function initColorPickerEvents() {
    dom.sysBtns.forEach((btn) => {
      btn.addEventListener("click", () => {
        const sys = btn.dataset.system;
        state.colorSystem = sys;
        dom.sysBtns.forEach((b) => {
          const active = b.dataset.system === sys;
          b.classList.toggle("active", active);
          b.setAttribute("aria-selected", active ? "true" : "false");
        });

        dom.panelRgb.classList.toggle("hidden", sys === "hsb");
        dom.panelHsb.classList.toggle("hidden", sys === "rgb");
      });
    });

    let isDraggingSv = false;
    const handleSvPointer = (clientX, clientY) => {
      const rect = dom.svBoxWrap.getBoundingClientRect();
      const xRatio = clamp((clientX - rect.left) / rect.width, 0, 1);
      const yRatio = clamp((clientY - rect.top) / rect.height, 0, 1);
      const s = Math.round(xRatio * 100);
      const v = Math.round((1 - yRatio) * 100);
      const combo = state.combos[state.activeIndex];
      if (combo) {
        setActiveHsb(combo.baseH, s, v);
      }
    };

    dom.svBoxWrap.addEventListener("pointerdown", (e) => {
      isDraggingSv = true;
      dom.svBoxWrap.setPointerCapture(e.pointerId);
      handleSvPointer(e.clientX, e.clientY);
    });

    dom.svBoxWrap.addEventListener("pointermove", (e) => {
      if (!isDraggingSv) return;
      handleSvPointer(e.clientX, e.clientY);
    });

    dom.svBoxWrap.addEventListener("pointerup", () => {
      isDraggingSv = false;
    });

    dom.hueStrip.addEventListener("input", () => {
      const combo = state.combos[state.activeIndex];
      if (!combo) return;
      setActiveHsb(Number(dom.hueStrip.value), combo.baseS, combo.baseV);
    });

    dom.hexInput.addEventListener("input", () => {
      const rgb = hexToRgb(dom.hexInput.value);
      if (rgb) {
        setActiveRgb(rgb.r, rgb.g, rgb.b);
      }
    });
    dom.hexInput.addEventListener("blur", () => {
      const combo = state.combos[state.activeIndex];
      if (combo) {
        dom.hexInput.value = rgbToHex(combo.baseR, combo.baseG, combo.baseB);
      }
    });

    const bindRgbChannel = (slider, numInput, channel) => {
      const onChange = (val) => {
        const combo = state.combos[state.activeIndex];
        if (!combo) return;
        const n = clamp(Number(val) || 0, 0, 255);
        const nextR = channel === "r" ? n : combo.baseR;
        const nextG = channel === "g" ? n : combo.baseG;
        const nextB = channel === "b" ? n : combo.baseB;
        setActiveRgb(nextR, nextG, nextB);
      };
      slider.addEventListener("input", () => onChange(slider.value));
      numInput.addEventListener("input", () => onChange(numInput.value));
    };

    bindRgbChannel(dom.sliderR, dom.numR, "r");
    bindRgbChannel(dom.sliderG, dom.numG, "g");
    bindRgbChannel(dom.sliderB, dom.numB, "b");

    const bindHsbChannel = (slider, numInput, channel, maxVal) => {
      const onChange = (val) => {
        const combo = state.combos[state.activeIndex];
        if (!combo) return;
        const n = clamp(Number(val) || 0, 0, maxVal);
        const nextH = channel === "h" ? n : combo.baseH;
        const nextS = channel === "s" ? n : combo.baseS;
        const nextV = channel === "v" ? n : combo.baseV;
        setActiveHsb(nextH, nextS, nextV);
      };
      slider.addEventListener("input", () => onChange(slider.value));
      numInput.addEventListener("input", () => onChange(numInput.value));
    };

    bindHsbChannel(dom.sliderH, dom.numH, "h", 360);
    bindHsbChannel(dom.sliderS, dom.numS, "s", 100);
    bindHsbChannel(dom.sliderV, dom.numV, "v", 100);

    dom.btnAddCombo.addEventListener("click", () => {
      if (state.combos.length >= 8) return;
      const fallback = PRESET_PALETTE[state.combos.length % PRESET_PALETTE.length];
      state.combos.push(makeComboFromRgb(fallback[0], fallback[1], fallback[2]));
      state.activeIndex = state.combos.length - 1;
      renderAll();
    });

    dom.btnRemoveCombo.addEventListener("click", () => {
      if (state.combos.length <= 1) return;
      state.combos.splice(state.activeIndex, 1);
      if (state.activeIndex >= state.combos.length) {
        state.activeIndex = state.combos.length - 1;
      }
      renderAll();
    });
  }

  function initConfigEvents() {
    const ta = dom.configTextarea;
    const mirror = dom.configMirror;

    // Multi-cursor state: array of { start, end }
    let multiSelections = [];

    const escapeHtml = (str) =>
      str
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;");

    const syncFromTextareaValue = () => {
      const result = parseConfigText(ta.value);
      if (result) {
        state.isUpdatingFromTextarea = true;
        state.combos = result.rgbList.map((item) => makeComboFromRgb(item.r, item.g, item.b));
        state.headerComments = result.comments;
        if (state.activeIndex >= state.combos.length) {
          state.activeIndex = state.combos.length - 1;
        }
        renderAll();
        state.isUpdatingFromTextarea = false;
      }
    };

    const clearMultiSelections = () => {
      if (multiSelections.length === 0) return;
      multiSelections = [];
      mirror.classList.remove("active");
      mirror.innerHTML = "";
    };

    const renderMultiMirror = () => {
      if (multiSelections.length <= 1) {
        mirror.classList.remove("active");
        mirror.innerHTML = "";
        return;
      }
      mirror.classList.add("active");
      const text = ta.value;
      const sorted = [...multiSelections].sort((a, b) => a.start - b.start);
      let html = "";
      let cursor = 0;

      for (const sel of sorted) {
        const s = clamp(sel.start, cursor, text.length);
        const e = clamp(sel.end, s, text.length);
        html += escapeHtml(text.slice(cursor, s));
        if (s < e) {
          html += `<mark class="mc-selection">${escapeHtml(text.slice(s, e))}</mark><span class="mc-caret"></span>`;
        } else {
          html += `<span class="mc-caret"></span>`;
        }
        cursor = e;
      }
      html += escapeHtml(text.slice(cursor)) + "\n";
      mirror.innerHTML = html;
      mirror.scrollTop = ta.scrollTop;
      mirror.scrollLeft = ta.scrollLeft;
    };

    ta.addEventListener("scroll", () => {
      if (multiSelections.length > 1) {
        mirror.scrollTop = ta.scrollTop;
        mirror.scrollLeft = ta.scrollLeft;
      }
    });

    ta.addEventListener("mousedown", () => {
      clearMultiSelections();
    });

    ta.addEventListener("blur", () => {
      clearMultiSelections();
    });

    // Helper: get line range [firstLine, lastLine] and line start offsets for current selection
    const getSelectedLineBlock = () => {
      const text = ta.value;
      const lines = text.split("\n");
      const lineStarts = [];
      let acc = 0;
      for (let i = 0; i < lines.length; i++) {
        lineStarts.push(acc);
        acc += lines[i].length + 1;
      }

      const selStart = ta.selectionStart;
      const selEnd = ta.selectionEnd;

      let firstLine = 0;
      let lastLine = 0;
      for (let i = 0; i < lines.length; i++) {
        if (lineStarts[i] <= selStart) firstLine = i;
        if (lineStarts[i] <= selEnd) lastLine = i;
      }
      // If non-empty selection ends exactly at column 0 of a line, exclude that trailing line
      if (selEnd > selStart && selEnd === lineStarts[lastLine] && lastLine > firstLine) {
        lastLine--;
      }

      const blockStartOffset = lineStarts[firstLine];
      const relStart = selStart - blockStartOffset;
      const relEnd = selEnd - blockStartOffset;

      return { lines, firstLine, lastLine, relStart, relEnd };
    };

    // Apply simultaneous replacement across all multi-cursor selections
    const applyMultiEdit = (replaceFn) => {
      const text = ta.value;
      const sorted = [...multiSelections].sort((a, b) => a.start - b.start);
      let resultText = "";
      let lastIndex = 0;
      const nextSelections = [];

      for (const sel of sorted) {
        const action = replaceFn(sel, text);
        const delStart = clamp(action.deleteStart, lastIndex, text.length);
        const delEnd = clamp(action.deleteEnd, delStart, text.length);
        const insertStr = action.insertText || "";

        resultText += text.slice(lastIndex, delStart) + insertStr;
        const caretPos = resultText.length;
        nextSelections.push({ start: caretPos, end: caretPos });
        lastIndex = delEnd;
      }
      resultText += text.slice(lastIndex);

      // Deduplicate any merged cursors
      const deduped = [];
      for (const s of nextSelections) {
        if (!deduped.some((d) => d.start === s.start && d.end === s.end)) {
          deduped.push(s);
        }
      }

      ta.value = resultText;
      multiSelections = deduped;
      const lastSel = multiSelections[multiSelections.length - 1];
      if (lastSel) {
        ta.setSelectionRange(lastSel.start, lastSel.end);
      }
      renderMultiMirror();
      syncFromTextareaValue();
    };

    ta.addEventListener("keydown", (e) => {
      // 1. Ctrl+D / Cmd+D: Multi-cursor select word or add next match
      if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === "d") {
        e.preventDefault();
        const text = ta.value;
        const selStart = ta.selectionStart;
        const selEnd = ta.selectionEnd;

        if (multiSelections.length === 0) {
          if (selStart === selEnd) {
            // Expand to word/number under caret
            const wordChar = /[A-Za-z0-9_#]/;
            let s = selStart;
            let end = selEnd;
            while (s > 0 && wordChar.test(text[s - 1])) s--;
            while (end < text.length && wordChar.test(text[end])) end++;
            if (s < end) {
              multiSelections = [{ start: s, end }];
              ta.setSelectionRange(s, end);
            }
            return;
          } else {
            multiSelections = [{ start: selStart, end: selEnd }];
          }
        }

        const primary = multiSelections[0];
        const needle = text.slice(primary.start, primary.end);
        if (!needle) return;

        const lastAdded = multiSelections[multiSelections.length - 1];
        let searchFrom = lastAdded.end;
        let foundIdx = text.indexOf(needle, searchFrom);
        if (foundIdx === -1) {
          foundIdx = text.indexOf(needle, 0);
        }

        // Find an occurrence not already in multiSelections
        let attempts = 0;
        while (
          foundIdx !== -1 &&
          multiSelections.some((m) => m.start === foundIdx) &&
          attempts < text.length
        ) {
          searchFrom = foundIdx + needle.length;
          foundIdx = text.indexOf(needle, searchFrom);
          if (foundIdx === -1) {
            foundIdx = text.indexOf(needle, 0);
          }
          attempts++;
        }

        if (foundIdx !== -1 && !multiSelections.some((m) => m.start === foundIdx)) {
          const newSel = { start: foundIdx, end: foundIdx + needle.length };
          multiSelections.push(newSel);
          ta.setSelectionRange(newSel.start, newSel.end);
          renderMultiMirror();
        }
        return;
      }

      // 2. Alt + Shift + Up/Down: Duplicate selected line(s) up or down
      if (e.altKey && e.shiftKey && !e.ctrlKey && !e.metaKey && (e.key === "ArrowUp" || e.key === "ArrowDown")) {
        e.preventDefault();
        clearMultiSelections();

        const { lines, firstLine, lastLine, relStart, relEnd } = getSelectedLineBlock();
        const block = lines.slice(firstLine, lastLine + 1);
        const blockTextLen = block.join("\n").length;

        lines.splice(lastLine + 1, 0, ...block);
        ta.value = lines.join("\n");

        let newBlockOffset = 0;
        const targetFirstLine = e.key === "ArrowDown" ? lastLine + 1 : firstLine;
        for (let i = 0; i < targetFirstLine; i++) {
          newBlockOffset += lines[i].length + 1;
        }

        ta.setSelectionRange(
          newBlockOffset + relStart,
          newBlockOffset + Math.min(relEnd, blockTextLen)
        );
        syncFromTextareaValue();
        return;
      }

      // 3. Alt + Up/Down: Nudge (move) selected line(s) up or down
      if (e.altKey && !e.shiftKey && !e.ctrlKey && !e.metaKey && (e.key === "ArrowUp" || e.key === "ArrowDown")) {
        e.preventDefault();
        clearMultiSelections();

        const { lines, firstLine, lastLine, relStart, relEnd } = getSelectedLineBlock();
        if (e.key === "ArrowUp") {
          if (firstLine === 0) return;
          const aboveLine = lines.splice(firstLine - 1, 1)[0];
          lines.splice(lastLine, 0, aboveLine);
          ta.value = lines.join("\n");

          let newBlockOffset = 0;
          for (let i = 0; i < firstLine - 1; i++) {
            newBlockOffset += lines[i].length + 1;
          }
          ta.setSelectionRange(newBlockOffset + relStart, newBlockOffset + relEnd);
        } else {
          if (lastLine >= lines.length - 1) return;
          const belowLine = lines.splice(lastLine + 1, 1)[0];
          lines.splice(firstLine, 0, belowLine);
          ta.value = lines.join("\n");

          let newBlockOffset = 0;
          for (let i = 0; i < firstLine + 1; i++) {
            newBlockOffset += lines[i].length + 1;
          }
          ta.setSelectionRange(newBlockOffset + relStart, newBlockOffset + relEnd);
        }

        syncFromTextareaValue();
        return;
      }

      // 4. Multi-cursor editing key handling when > 1 cursor/selection is active
      if (multiSelections.length > 1) {
        if (e.key === "Escape") {
          e.preventDefault();
          const last = multiSelections[multiSelections.length - 1];
          clearMultiSelections();
          if (last) ta.setSelectionRange(last.end, last.end);
          return;
        }

        if (e.key === "Backspace") {
          e.preventDefault();
          applyMultiEdit((sel) => {
            if (sel.start < sel.end) {
              return { deleteStart: sel.start, deleteEnd: sel.end, insertText: "" };
            }
            return {
              deleteStart: Math.max(0, sel.start - 1),
              deleteEnd: sel.start,
              insertText: "",
            };
          });
          return;
        }

        if (e.key === "Delete") {
          e.preventDefault();
          applyMultiEdit((sel, text) => {
            if (sel.start < sel.end) {
              return { deleteStart: sel.start, deleteEnd: sel.end, insertText: "" };
            }
            return {
              deleteStart: sel.start,
              deleteEnd: Math.min(text.length, sel.start + 1),
              insertText: "",
            };
          });
          return;
        }

        if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
          if (!e.ctrlKey && !e.metaKey && !e.altKey) {
            e.preventDefault();
            const dir = e.key === "ArrowLeft" ? -1 : 1;
            const len = ta.value.length;
            multiSelections = multiSelections.map((sel) => {
              if (e.shiftKey) {
                const nextEnd = clamp(sel.end + dir, 0, len);
                return { start: Math.min(sel.start, nextEnd), end: Math.max(sel.start, nextEnd) };
              }
              if (sel.start < sel.end) {
                const pos = dir < 0 ? sel.start : sel.end;
                return { start: pos, end: pos };
              }
              const pos = clamp(sel.start + dir, 0, len);
              return { start: pos, end: pos };
            });
            const last = multiSelections[multiSelections.length - 1];
            if (last) ta.setSelectionRange(last.start, last.end);
            renderMultiMirror();
            return;
          }
        }

        if (e.key === "Enter" && !e.ctrlKey && !e.metaKey && !e.altKey) {
          e.preventDefault();
          applyMultiEdit((sel) => ({
            deleteStart: sel.start,
            deleteEnd: sel.end,
            insertText: "\n",
          }));
          return;
        }

        if (!e.ctrlKey && !e.metaKey && !e.altKey && e.key.length === 1) {
          e.preventDefault();
          applyMultiEdit((sel) => ({
            deleteStart: sel.start,
            deleteEnd: sel.end,
            insertText: e.key,
          }));
          return;
        }
      }
    });

    ta.addEventListener("paste", (e) => {
      if (multiSelections.length > 1) {
        e.preventDefault();
        const pasted = (e.clipboardData || window.clipboardData).getData("text");
        applyMultiEdit((sel) => ({
          deleteStart: sel.start,
          deleteEnd: sel.end,
          insertText: pasted,
        }));
      }
    });

    ta.addEventListener("input", () => {
      clearMultiSelections();
      syncFromTextareaValue();
    });

    dom.btnCopyConfig.addEventListener("click", async () => {
      const text = formatConfigText();
      ta.value = text;
      clearMultiSelections();
      try {
        await navigator.clipboard.writeText(text);
      } catch (_err) {
        ta.select();
        document.execCommand("copy");
      }
      dom.btnCopyConfig.classList.add("copied");
      dom.btnCopyConfig.innerHTML = CHECK_SVG;
      setTimeout(() => {
        dom.btnCopyConfig.classList.remove("copied");
        dom.btnCopyConfig.innerHTML = CLIPBOARD_SVG;
      }, 1200);
    });
  }

  function initAssetPillEvents() {
    const setupPill = (key, fileInput, pillLabel) => {
      const handleFile = (file) => {
        if (!file) return;
        const objectUrl = URL.createObjectURL(file);
        loadSkinAsset(key, objectUrl);
      };

      fileInput.addEventListener("change", () => {
        if (fileInput.files && fileInput.files[0]) {
          handleFile(fileInput.files[0]);
        }
      });

      pillLabel.addEventListener("dragover", (e) => {
        e.preventDefault();
        pillLabel.classList.add("dragover");
      });

      pillLabel.addEventListener("dragleave", () => {
        pillLabel.classList.remove("dragover");
      });

      pillLabel.addEventListener("drop", (e) => {
        e.preventDefault();
        pillLabel.classList.remove("dragover");
        if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0]) {
          handleFile(e.dataTransfer.files[0]);
        }
      });

      pillLabel.addEventListener("contextmenu", (e) => {
        e.preventDefault();
        fileInput.value = "";
        loadSkinAsset(key, DEFAULT_ASSETS[key]);
      });
    };

    setupPill("hitcircle", dom.fileHitcircle, dom.statusHitcircle);
    setupPill("hitcircleoverlay", dom.fileOverlay, dom.statusOverlay);
  }

  function initVisualizerControlEvents() {
    dom.ctrlCircleSize.addEventListener("input", () => {
      document.documentElement.style.setProperty("--circle-size", `${dom.ctrlCircleSize.value}px`);
    });

    dom.ctrlCircleGap.addEventListener("input", () => {
      document.documentElement.style.setProperty("--circle-gap", `${dom.ctrlCircleGap.value}px`);
    });

    dom.ctrlBgLuma.addEventListener("input", () => {
      const v = Number(dom.ctrlBgLuma.value);
      const r = Math.round(v * 2.2);
      const g = Math.round(v * 2.3);
      const b = Math.round(v * 2.7);
      document.documentElement.style.setProperty("--playfield-bg", `rgb(${r}, ${g}, ${b})`);
    });

    dom.ctrlShowNumbers.addEventListener("change", () => {
      dom.playfield.classList.toggle("show-numbers", dom.ctrlShowNumbers.checked);
    });
  }

  // ============================================================================
  // Bootstrap
  // ============================================================================

  function init() {
    initPresetSwatches();
    initOffsetKnobs();
    initColorPickerEvents();
    initConfigEvents();
    initAssetPillEvents();
    initVisualizerControlEvents();

    applyConfigFromTextarea();

    Promise.all([
      loadSkinAsset("hitcircle", DEFAULT_ASSETS.hitcircle),
      loadSkinAsset("hitcircleoverlay", DEFAULT_ASSETS.hitcircleoverlay),
    ]);
  }

  init();
})();

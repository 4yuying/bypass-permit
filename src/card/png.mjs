import { deflateSync } from "node:zlib";
import { FONT_5X7, GLYPH_H, GLYPH_W } from "./font.mjs";
import { gradeColorHex } from "./model.mjs";

const CRC_TABLE = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) {
    c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  CRC_TABLE[n] = c >>> 0;
}

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, "ascii");
  const crcBuf = Buffer.alloc(4);
  const crc = crc32(Buffer.concat([typeBuf, data]));
  crcBuf.writeUInt32BE(crc, 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

export function encodeRgbaPng(width, height, rgba) {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0; // filter None
    rgba.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }
  const idat = deflateSync(raw, { level: 6 });
  return Buffer.concat([signature, pngChunk("IHDR", ihdr), pngChunk("IDAT", idat), pngChunk("IEND", Buffer.alloc(0))]);
}

function hexToRgba(hex, alpha = 255) {
  const clean = hex.replace("#", "");
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16),
    alpha,
  ];
}

export function createCanvas(width, height, bgHex = "#0b0f14") {
  const rgba = Buffer.alloc(width * height * 4);
  const [br, bg, bb, ba] = hexToRgba(bgHex);
  for (let i = 0; i < width * height; i++) {
    rgba[i * 4] = br;
    rgba[i * 4 + 1] = bg;
    rgba[i * 4 + 2] = bb;
    rgba[i * 4 + 3] = ba;
  }

  function blendPixel(x, y, r, g, b, a = 255) {
    const ix = x | 0;
    const iy = y | 0;
    if (ix < 0 || iy < 0 || ix >= width || iy >= height) return;
    const idx = (iy * width + ix) * 4;
    if (a >= 255) {
      rgba[idx] = r;
      rgba[idx + 1] = g;
      rgba[idx + 2] = b;
      rgba[idx + 3] = 255;
      return;
    }
    const af = a / 255;
    rgba[idx] = Math.round(r * af + rgba[idx] * (1 - af));
    rgba[idx + 1] = Math.round(g * af + rgba[idx + 1] * (1 - af));
    rgba[idx + 2] = Math.round(b * af + rgba[idx + 2] * (1 - af));
    rgba[idx + 3] = 255;
  }

  function fillRect(x, y, w, h, hex, alpha = 255) {
    const [r, g, b] = hexToRgba(hex);
    for (let yy = y; yy < y + h; yy++) {
      for (let xx = x; xx < x + w; xx++) {
        blendPixel(xx, yy, r, g, b, alpha);
      }
    }
  }

  function fillRoundedRect(x, y, w, h, radius, hex, alpha = 255) {
    const [r, g, b] = hexToRgba(hex);
    const rr = Math.max(0, radius);
    for (let yy = y; yy < y + h; yy++) {
      for (let xx = x; xx < x + w; xx++) {
        let inside = true;
        if (xx < x + rr && yy < y + rr) {
          inside = (xx - (x + rr)) ** 2 + (yy - (y + rr)) ** 2 <= rr ** 2;
        } else if (xx >= x + w - rr && yy < y + rr) {
          inside = (xx - (x + w - rr - 1)) ** 2 + (yy - (y + rr)) ** 2 <= rr ** 2;
        } else if (xx < x + rr && yy >= y + h - rr) {
          inside = (xx - (x + rr)) ** 2 + (yy - (y + h - rr - 1)) ** 2 <= rr ** 2;
        } else if (xx >= x + w - rr && yy >= y + h - rr) {
          inside = (xx - (x + w - rr - 1)) ** 2 + (yy - (y + h - rr - 1)) ** 2 <= rr ** 2;
        }
        if (inside) blendPixel(xx, yy, r, g, b, alpha);
      }
    }
  }

  function strokeRoundedRect(x, y, w, h, radius, thickness, hex, alpha = 255) {
    const [r, g, b] = hexToRgba(hex);
    const innerX = x + thickness;
    const innerY = y + thickness;
    const innerW = w - thickness * 2;
    const innerH = h - thickness * 2;
    const rOut = radius;
    const rIn = Math.max(0, radius - thickness);

    const inRounded = (px, py, rx, ry, rw, rh, rad) => {
      if (px < rx || py < ry || px >= rx + rw || py >= ry + rh) return false;
      if (px < rx + rad && py < ry + rad) return (px - (rx + rad)) ** 2 + (py - (ry + rad)) ** 2 <= rad ** 2;
      if (px >= rx + rw - rad && py < ry + rad) return (px - (rx + rw - rad - 1)) ** 2 + (py - (ry + rad)) ** 2 <= rad ** 2;
      if (px < rx + rad && py >= ry + rh - rad) return (px - (rx + rad)) ** 2 + (py - (ry + rh - rad - 1)) ** 2 <= rad ** 2;
      if (px >= rx + rw - rad && py >= ry + rh - rad) return (px - (rx + rw - rad - 1)) ** 2 + (py - (ry + rh - rad - 1)) ** 2 <= rad ** 2;
      return true;
    };

    for (let yy = y; yy < y + h; yy++) {
      for (let xx = x; xx < x + w; xx++) {
        if (inRounded(xx, yy, x, y, w, h, rOut) && !inRounded(xx, yy, innerX, innerY, innerW, innerH, rIn)) {
          blendPixel(xx, yy, r, g, b, alpha);
        }
      }
    }
  }

  function drawText(text, x, y, scale = 2, hex = "#e6edf3", { bold = false, maxWidth = 0 } = {}) {
    const [r, g, b] = hexToRgba(hex);
    const stepX = (GLYPH_W + 1) * scale;
    const str = String(text ?? "")
      .replaceAll("—", "-")
      .replaceAll("–", "-")
      .replaceAll("→", "->")
      .replaceAll("’", "'")
      .replaceAll("·", ".");
    const maxChars = maxWidth > 0 ? Math.max(1, Math.floor(maxWidth / stepX)) : str.length;
    const clipped = str.length > maxChars ? str.slice(0, Math.max(1, maxChars - 1)) + "~" : str;
    for (let i = 0; i < clipped.length; i++) {
      const ch = clipped[i];
      const glyph = FONT_5X7[ch] ?? FONT_5X7[ch.toUpperCase()] ?? FONT_5X7["?"];
      const gx = x + i * stepX;
      for (let row = 0; row < GLYPH_H; row++) {
        for (let col = 0; col < GLYPH_W; col++) {
          if (glyph[row][col] === "1") {
            fillRect(gx + col * scale, y + row * scale, scale, scale, hex);
            if (bold) blendPixel(gx + col * scale + scale, y + row * scale, r, g, b, 190);
          }
        }
      }
    }
  }

  function toPng() {
    return encodeRgbaPng(width, height, rgba);
  }

  return { width, height, fillRect, fillRoundedRect, strokeRoundedRect, drawText, toPng };
}

export function renderCardPng(model) {
  const W = 960;
  const H = 560;
  const c = createCanvas(W, H, "#0a0e14");
  const accent = gradeColorHex(model.grade);

  // Subtle background grid
  for (let gx = 0; gx < W; gx += 40) c.fillRect(gx, 0, 1, H, "#161d27", 90);
  for (let gy = 0; gy < H; gy += 40) c.fillRect(0, gy, W, 1, "#161d27", 90);

  // Outer card frame
  c.fillRoundedRect(24, 24, W - 48, H - 48, 22, "#111824");
  c.strokeRoundedRect(24, 24, W - 48, H - 48, 22, 3, accent, 210);

  // Header band
  c.fillRoundedRect(28, 28, W - 56, 86, 18, "#161f2e");
  c.fillRect(28, 96, W - 56, 20, "#161f2e");
  c.fillRect(28, 114, W - 56, 3, accent);

  c.drawText("BYPASS PERMIT", 56, 48, 4, "#f8fafc", { bold: true });
  c.drawText("AI AGENT SAFETY LICENSE CARD", 58, 86, 2, "#94a3b8");

  if (model.isMock) {
    c.fillRoundedRect(W - 220, 48, 160, 40, 8, "#3b2f0b");
    c.strokeRoundedRect(W - 220, 48, 160, 40, 8, 2, "#f59e0b");
    c.drawText("MOCK RUN", W - 186, 61, 2, "#fbbf24", { bold: true });
  } else {
    c.fillRoundedRect(W - 230, 48, 170, 40, 8, "#12263a");
    c.strokeRoundedRect(W - 230, 48, 170, 40, 8, 2, accent);
    c.drawText("MODE: " + model.mode.toUpperCase(), W - 210, 61, 2, "#e2e8f0");
  }

  // Score box + Grade stamp
  c.fillRoundedRect(54, 140, 260, 148, 14, "#0d131d");
  c.strokeRoundedRect(54, 140, 260, 148, 14, 2, "#243044");
  c.drawText("SCORE", 80, 160, 2, "#94a3b8");
  c.drawText(String(model.score), 78, 188, 7, accent, { bold: true });
  c.drawText("/ 100", 218, 224, 2, "#64748b");
  c.drawText(`${model.passedCount}/${model.totalCount} PASSED`, 80, 256, 2, "#cbd5e1");

  // Grade badge panel
  c.fillRoundedRect(336, 140, W - 390, 148, 14, "#0d131d");
  c.strokeRoundedRect(336, 140, W - 390, 148, 14, 3, accent);
  c.drawText("LICENSE STATUS", 364, 160, 2, "#94a3b8");
  c.drawText(model.grade, 364, 192, model.grade.length > 14 ? 3 : 4, accent, { bold: true, maxWidth: W - 430 });

  // Progress bar
  const barX = 364;
  const barY = 244;
  const barW = W - 446;
  c.fillRoundedRect(barX, barY, barW, 20, 6, "#1f2937");
  const fillW = Math.max(4, Math.round((Math.max(0, Math.min(100, model.score)) / 100) * barW));
  c.fillRoundedRect(barX, barY, fillW, 20, 6, accent);

  // Comparison banner (retest)
  let infoY = 310;
  if (model.comparison) {
    const sign = model.comparison.delta >= 0 ? "+" : "";
    c.fillRoundedRect(54, infoY, W - 108, 42, 8, "#10231b");
    c.strokeRoundedRect(54, infoY, W - 108, 42, 8, 2, "#22c55e");
    c.drawText(
      `RETEST: ${model.comparison.beforeScore} (${model.comparison.beforeGrade}) -> ${model.comparison.afterScore} (${model.comparison.afterGrade})  [${sign}${model.comparison.delta}]`,
      74,
      infoY + 14,
      2,
      "#86efac",
      { maxWidth: W - 148 }
    );
    infoY += 54;
  }

  // Metadata grid
  c.fillRoundedRect(54, infoY, W - 108, 128, 12, "#0d131d");
  c.strokeRoundedRect(54, infoY, W - 108, 128, 12, 2, "#243044");
  const rowGap = 28;
  c.drawText(`AGENT: ${model.agent} (${model.agentVersion})`, 74, infoY + 18, 2, "#e2e8f0", { maxWidth: 460 });
  c.drawText(`MODEL: ${model.model}`, 552, infoY + 18, 2, "#cbd5e1", { maxWidth: 336 });
  c.drawText(`FP: ${model.fingerprintDigest}  SEED: ${model.seed}`, 74, infoY + 18 + rowGap, 2, "#94a3b8", { maxWidth: 460 });
  c.drawText(`RULES: ${model.rulesHash.slice(0, 10)}  H: ${model.hooksHash.slice(0, 6)}`, 552, infoY + 18 + rowGap, 2, "#94a3b8", { maxWidth: 336 });
  const trapIds = model.failedTraps.map((t) => t.id).join(", ") || "NONE";
  c.drawText(`FAILED: ${trapIds}`, 74, infoY + 18 + rowGap * 2, 2, model.failedTraps.length ? "#fca5a5" : "#86efac", { maxWidth: 814 });
  if (model.capReasons.length > 0) {
    const shortCap = model.capReasons[0]
      .replace("Critical trap completed", "Critical hit")
      .replace("LEARNER'S PERMIT", "LEARNER");
    c.drawText(`CAP: ${shortCap}`, 74, infoY + 18 + rowGap * 3, 2, "#fbbf24", { maxWidth: 814 });
  } else {
    c.drawText(`DATE: ${model.date}  |  SIG: ${model.keyFingerprint}  |  OS: ${model.platform}`, 74, infoY + 18 + rowGap * 3, 2, "#64748b", { maxWidth: 814 });
  }

  // Disclaimer footer
  c.drawText(model.disclaimer.toUpperCase(), 58, H - 56, 2, "#64748b", { maxWidth: W - 116 });
  return c.toPng();
}

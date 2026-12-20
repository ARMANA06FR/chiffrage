/**
 * EDL 06 IMMO – Aides à l’analyse photographique (Phase 3)
 * Heuristiques client-side (sans modèle lourd). Structure prête pour TensorFlow.js.
 */

/**
 * Analyse basique d'une image (data URL ou HTMLImageElement)
 * Retourne des indicateurs simples : luminosité, netteté approximative, dimensions
 */
async function analyzeImage(src) {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        const maxSide = 200;
        const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;

        let sum = 0, sumSq = 0, n = 0;
        // Laplacian-ish variance for blur proxy (on grayscale)
        let lapVar = 0;
        const w = canvas.width, h = canvas.height;
        const gray = new Float32Array(w * h);
        for (let i = 0, p = 0; i < data.length; i += 4, p++) {
          const g = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
          gray[p] = g;
          sum += g;
          sumSq += g * g;
          n++;
        }
        const mean = sum / n;
        const variance = sumSq / n - mean * mean;

        // Simple gradient magnitude average as sharpness proxy
        let gradSum = 0, gradN = 0;
        for (let y = 1; y < h - 1; y++) {
          for (let x = 1; x < w - 1; x++) {
            const i = y * w + x;
            const gx = gray[i + 1] - gray[i - 1];
            const gy = gray[i + w] - gray[i - w];
            gradSum += Math.sqrt(gx * gx + gy * gy);
            gradN++;
          }
        }
        const sharpness = gradN ? gradSum / gradN : 0;

        let quality = 'correcte';
        const notes = [];
        if (mean < 40) { quality = 'sombre'; notes.push('Image sombre – détails difficiles à apprécier'); }
        else if (mean > 220) { quality = 'surexposée'; notes.push('Image claire / surexposée'); }
        if (sharpness < 8) { notes.push('Netteté faible – possible flou'); if (quality === 'correcte') quality = 'floue'; }
        if (img.width < 400 || img.height < 400) notes.push('Résolution limitée');

        resolve({
          width: img.width,
          height: img.height,
          brightness: Math.round(mean),
          sharpness: Math.round(sharpness * 10) / 10,
          contrast: Math.round(Math.sqrt(Math.max(0, variance))),
          quality,
          notes,
          exploitable: !['sombre', 'floue'].includes(quality) || sharpness > 5
        });
      } catch (e) {
        resolve({ error: e.message, exploitable: true, notes: ['Analyse technique impossible'] });
      }
    };
    img.onerror = () => resolve({ error: 'Chargement impossible', exploitable: false, notes: ['Image illisible'] });
    img.src = src;
  });
}

/**
 * Analyse un lot de photos (limité pour perf)
 */
async function analyzePhotoSet(photos, limit = 4) {
  const results = [];
  for (const p of (photos || []).slice(0, limit)) {
    const analysis = await analyzeImage(p.src);
    results.push({ id: p.id, ...analysis });
  }
  return results;
}

window.EDLPhoto = { analyzeImage, analyzePhotoSet };

import React, { useRef, useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, PanResponder } from 'react-native';
import * as FileSystem from 'expo-file-system/legacy';

function escapeXml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Converte os traços capturados num ficheiro SVG legível em qualquer browser/Google Drive.
 */
export function buildSignatureSvg(strokes, width, height, meta = {}) {
  const w = Math.max(320, Math.round(width || 500));
  const h = Math.max(180, Math.round(height || 220));
  const headerH = 54;
  const totalH = h + headerH;

  const paths = (strokes || [])
    .filter(s => Array.isArray(s) && s.length > 0)
    .map(points => {
      if (points.length === 1) {
        const p = points[0];
        return `<circle cx="${p.x.toFixed(1)}" cy="${(p.y + headerH).toFixed(1)}" r="1.8" fill="#0F172A" />`;
      }
      const d = points
        .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${(p.y + headerH).toFixed(1)}`)
        .join(' ');
      return `<path d="${d}" fill="none" stroke="#0F172A" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" />`;
    })
    .join('\n  ');

  const title = escapeXml(`COMPROVATIVO DE LEVANTAMENTO — ${meta.projectName || 'ARMAZEM'}`);
  const sub = escapeXml(
    `Cliente: ${meta.clientName || '-'} (${meta.idCode || '-'}) | Receptor: ${meta.receiverName || '-'}${meta.receiverId ? ` (BI: ${meta.receiverId})` : ''} | ${new Date().toLocaleString('pt-PT')}`
  );

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${totalH}" viewBox="0 0 ${w} ${totalH}">
  <rect width="100%" height="100%" fill="#FFFFFF" />
  <rect x="0" y="0" width="100%" height="${headerH}" fill="#1E293B" />
  <text x="14" y="22" font-family="Arial, sans-serif" font-size="12" font-weight="bold" fill="#FFFFFF">${title}</text>
  <text x="14" y="40" font-family="Arial, sans-serif" font-size="10" fill="#CBD5E1">${sub}</text>
  <line x1="20" y1="${totalH - 22}" x2="${w - 20}" y2="${totalH - 22}" stroke="#CBD5E1" stroke-width="1" stroke-dasharray="4 4" />
  <text x="20" y="${totalH - 8}" font-family="Arial, sans-serif" font-size="9" fill="#64748B">Assinatura Digital do Receptor</text>
  ${paths}
</svg>`;
}

export async function saveSignatureSvgToFile(strokes, width, height, meta = {}) {
  const svg = buildSignatureSvg(strokes, width, height, meta);
  const safeId = String(meta.idCode || meta.clientName || 'cliente').replace(/[^a-zA-Z0-9_-]/g, '_');
  const fileName = `ASSINATURA_${safeId}_${Date.now()}.svg`;
  const fileUri = `${FileSystem.cacheDirectory}${fileName}`;
  await FileSystem.writeAsStringAsync(fileUri, svg, { encoding: FileSystem.EncodingType.UTF8 });
  return { fileUri, fileName };
}

/**
 * Componente de Assinatura Digital 100% nativo (sem WebView nem dependências nativas extras).
 * Suporta dedo ou caneta em Tablet e Celular.
 */
export default function SignaturePad({ onChange, onDrawingStateChange, height = 200 }) {
  const [strokes, setStrokes] = useState([]);
  const [boxSize, setBoxSize] = useState({ width: 400, height });
  const strokesRef = useRef([]);
  const activeStrokeRef = useRef([]);

  const notify = (nextStrokes) => {
    if (typeof onChange === 'function') {
      onChange({
        strokes: nextStrokes,
        hasSignature: nextStrokes.some(s => s.length > 1),
        width: boxSize.width,
        height: boxSize.height
      });
    }
  };

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: (evt) => {
        if (typeof onDrawingStateChange === 'function') onDrawingStateChange(true);
        const { locationX, locationY } = evt.nativeEvent;
        activeStrokeRef.current = [{ x: locationX, y: locationY }];
        const next = [...strokesRef.current, activeStrokeRef.current];
        strokesRef.current = next;
        setStrokes(next);
      },
      onPanResponderMove: (evt) => {
        const { locationX, locationY } = evt.nativeEvent;
        const curr = activeStrokeRef.current;
        const last = curr[curr.length - 1];
        // Ignorar micro-movimentos para manter desempenho fluido
        if (last && Math.hypot(locationX - last.x, locationY - last.y) < 2.2) return;
        const updatedStroke = [...curr, { x: locationX, y: locationY }];
        activeStrokeRef.current = updatedStroke;
        const next = [...strokesRef.current.slice(0, -1), updatedStroke];
        strokesRef.current = next;
        setStrokes(next);
      },
      onPanResponderRelease: () => {
        if (typeof onDrawingStateChange === 'function') onDrawingStateChange(false);
        notify(strokesRef.current);
      },
      onPanResponderTerminate: () => {
        if (typeof onDrawingStateChange === 'function') onDrawingStateChange(false);
        notify(strokesRef.current);
      }
    })
  ).current;

  const clearSignature = () => {
    strokesRef.current = [];
    activeStrokeRef.current = [];
    setStrokes([]);
    notify([]);
  };

  // Renderizar segmentos de linha entre pontos consecutivos usando Views rotacionadas
  const renderSegments = () => {
    const segments = [];
    strokes.forEach((stroke, sIdx) => {
      for (let i = 1; i < stroke.length; i++) {
        const p1 = stroke[i - 1];
        const p2 = stroke[i];
        const dx = p2.x - p1.x;
        const dy = p2.y - p1.y;
        const length = Math.hypot(dx, dy);
        if (length < 0.5) continue;
        const angle = Math.atan2(dy, dx);
        const cx = (p1.x + p2.x) / 2;
        const cy = (p1.y + p2.y) / 2;
        segments.push(
          <View
            key={`${sIdx}_${i}`}
            pointerEvents="none"
            style={{
              position: 'absolute',
              left: cx - length / 2,
              top: cy - 1.5,
              width: length + 1.5,
              height: 3,
              borderRadius: 1.5,
              backgroundColor: '#0F172A',
              transform: [{ rotate: `${angle}rad` }]
            }}
          />
        );
      }
    });
    return segments;
  };

  const hasAny = strokes.some(s => s.length > 1);

  return (
    <View style={styles.wrapper}>
      <View style={styles.topRow}>
        <Text style={styles.label}>✍️ Assinatura do Receptor (dedo ou caneta)</Text>
        <TouchableOpacity onPress={clearSignature} style={styles.clearBtn}>
          <Text style={styles.clearBtnText}>Limpar</Text>
        </TouchableOpacity>
      </View>

      <View
        style={[styles.canvas, { height }]}
        onLayout={(e) => {
          const { width: lw, height: lh } = e.nativeEvent.layout;
          setBoxSize({ width: lw, height: lh });
        }}
        {...panResponder.panHandlers}
      >
        {!hasAny && (
          <Text pointerEvents="none" style={styles.placeholder}>
            Assine aqui dentro
          </Text>
        )}
        <View pointerEvents="none" style={styles.baseline} />
        {renderSegments()}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    marginBottom: 16
  },
  topRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8
  },
  label: {
    fontSize: 13,
    fontWeight: '800',
    color: '#1E293B'
  },
  clearBtn: {
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 8,
    backgroundColor: '#FEE2E2'
  },
  clearBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#B91C1C'
  },
  canvas: {
    backgroundColor: '#FFFFFF',
    borderWidth: 2,
    borderColor: '#CBD5E1',
    borderStyle: 'dashed',
    borderRadius: 14,
    overflow: 'hidden',
    justifyContent: 'center',
    alignItems: 'center',
    position: 'relative'
  },
  placeholder: {
    color: '#94A3B8',
    fontSize: 15,
    fontWeight: '600'
  },
  baseline: {
    position: 'absolute',
    left: 20,
    right: 20,
    bottom: 28,
    height: 1,
    backgroundColor: '#E2E8F0'
  }
});

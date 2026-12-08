import { createWorker } from 'tesseract.js';

export interface ReceiptOcrResult {
  rawText: string;
  detectedMerchant: string;
  detectedDate: string;
  detectedAmount: string;
  confidence: number;
}

function normalizeDateFromReceipt(text: string): string {
  // Match YYYY-MM-DD
  const isoMatch = text.match(/\b(20[0-9]{2})[-/](0?[1-9]|1[0-2])[-/](0?[1-9]|[12][0-9]|3[01])\b/);
  if (isoMatch) {
    return `${isoMatch[1]}-${isoMatch[2].padStart(2, '0')}-${isoMatch[3].padStart(2, '0')}`;
  }

  // Match DD/MM/YYYY or DD-MM-YYYY
  const dmyMatch = text.match(/\b(0?[1-9]|[12][0-9]|3[01])[-/](0?[1-9]|1[0-2])[-/](20[0-9]{2}|[0-9]{2})\b/);
  if (dmyMatch) {
    const year = dmyMatch[3].length === 2 ? `20${dmyMatch[3]}` : dmyMatch[3];
    return `${year}-${dmyMatch[2].padStart(2, '0')}-${dmyMatch[1].padStart(2, '0')}`;
  }

  return new Date().toISOString().slice(0, 10);
}

function detectTotalAmount(text: string): string {
  const lines = text.split('\n').map((l) => l.trim()).filter(Boolean);
  const totalKeywords = /(grand\s*total|net\s*amount|total\s*due|amount\s*paid|total|payable)/i;

  for (let i = lines.length - 1; i >= 0; i--) {
    if (totalKeywords.test(lines[i])) {
      const m = lines[i].match(/(?:₹|rs\.?|inr|\$|€|£)?\s*([0-9]{1,3}(?:,[0-9]{2,3})*(?:\.[0-9]{1,2})?|[0-9]+(?:\.[0-9]{1,2})?)/i);
      if (m) {
        return m[1].replace(/,/g, '');
      }
    }
  }

  // Fallback: largest currency-formatted decimal number
  const allMatches = Array.from(text.matchAll(/([0-9]+(?:,[0-9]{2,3})*\.[0-9]{2})/g)).map((m) =>
    Number(m[1].replace(/,/g, ''))
  );
  if (allMatches.length > 0) {
    return Math.max(...allMatches).toFixed(2);
  }
  return '';
}

function detectMerchant(text: string): string {
  const lines = text
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l.length >= 3 && !/^[0-9\s\-/:.]+$/.test(l));
  if (lines.length === 0) return '';
  return lines[0].slice(0, 60);
}

export async function scanReceiptImage(
  fileOrBlob: File | Blob,
  onProgress?: (progressPercent: number) => void
): Promise<ReceiptOcrResult> {
  const worker = await createWorker('eng', 1, {
    logger: (m) => {
      if (m.status === 'recognizing text' && onProgress) {
        onProgress(Math.round((m.progress || 0) * 100));
      }
    },
  });

  try {
    const result = await worker.recognize(fileOrBlob);
    const rawText = result.data.text || '';
    return {
      rawText,
      detectedMerchant: detectMerchant(rawText),
      detectedDate: normalizeDateFromReceipt(rawText),
      detectedAmount: detectTotalAmount(rawText),
      confidence: Math.round(result.data.confidence || 0),
    };
  } finally {
    await worker.terminate();
  }
}

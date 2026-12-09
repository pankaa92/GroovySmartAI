import { useEffect, useState, type ChangeEvent } from 'react';
import { Camera, FileText, Loader2, Upload } from 'lucide-react';
import { Modal } from '../shared/Modal';
import { scanReceiptImage, type ReceiptOcrResult } from '../../services/ocrService';
import { useToast } from '../../contexts/ToastContext';

interface ReceiptScannerModalProps {
  open: boolean;
  onClose: () => void;
  onUseResult: (data: {
    title: string;
    merchant: string;
    amount: string;
    transactionDate: string;
    receiptSummary: string;
  }) => void;
}

const fieldCls =
  'w-full rounded-xl border border-slate-300 dark:border-white/10 bg-white dark:bg-[#0D1530] px-3 py-2 text-sm text-slate-900 dark:text-[#F5F7FF] focus:outline-none focus:ring-2 focus:ring-[#00D6B3]/40';

export function ReceiptScannerModal({ open, onClose, onUseResult }: ReceiptScannerModalProps) {
  const { showToast } = useToast();
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [scanning, setScanning] = useState(false);
  const [progress, setProgress] = useState(0);
  const [ocrResult, setOcrResult] = useState<ReceiptOcrResult | null>(null);

  const [merchant, setMerchant] = useState('');
  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState('');
  const [txDate, setTxDate] = useState(new Date().toISOString().slice(0, 10));

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const handleFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (previewUrl) URL.revokeObjectURL(previewUrl);
    const url = URL.createObjectURL(file);
    setPreviewUrl(url);
    setOcrResult(null);
    setScanning(true);
    setProgress(0);

    try {
      const result = await scanReceiptImage(file, (pct) => setProgress(pct));
      setOcrResult(result);
      setMerchant(result.detectedMerchant);
      setTitle(result.detectedMerchant ? `Purchase at ${result.detectedMerchant}` : 'Receipt Purchase');
      setAmount(result.detectedAmount);
      setTxDate(result.detectedDate);
      showToast('Receipt scanned locally', 'success', 'Review extracted values before saving.');
    } catch (err) {
      showToast(
        'OCR failed',
        'error',
        err instanceof Error ? err.message : 'Unable to process receipt image.'
      );
    } finally {
      setScanning(false);
    }
  };

  const handleConfirm = () => {
    if (!amount || Number(amount) <= 0) {
      showToast('Valid amount required', 'error', 'Please enter or correct the receipt total.');
      return;
    }
    const summary = ocrResult
      ? `OCR (${ocrResult.confidence}% conf.): ${ocrResult.rawText.replace(/\s+/g, ' ').slice(0, 420)}`
      : '';
    onUseResult({
      title: title.trim() || merchant.trim() || 'Receipt Purchase',
      merchant: merchant.trim(),
      amount,
      transactionDate: txDate,
      receiptSummary: summary,
    });
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Scan Receipt (Free Browser OCR)"
      subtitle="Runs 100% locally in your browser using Tesseract.js — images never leave your device."
      maxWidth="xl"
    >
      <div className="space-y-4">
        <div className="rounded-xl border border-[#19A7FF]/25 bg-[#19A7FF]/10 p-3 text-xs text-sky-900 dark:text-[#BAE6FD]">
          OCR accuracy depends on lighting, focus, and receipt contrast. Transactions are never created automatically — verify every field before confirming.
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-slate-300 dark:border-white/15 bg-slate-50 dark:bg-[#0D1530]/75 px-4 py-4 text-sm font-medium text-slate-700 dark:text-[#F5F7FF] hover:border-[#19A7FF] transition-colors">
            <Upload className="h-4 w-4 text-[#19A7FF]" />
            <span>Upload Receipt Image</span>
            <input type="file" accept="image/*" onChange={handleFile} className="hidden" />
          </label>

          <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-slate-300 dark:border-white/15 bg-slate-50 dark:bg-[#0D1530]/75 px-4 py-4 text-sm font-medium text-slate-700 dark:text-[#F5F7FF] hover:border-[#635BFF] transition-colors">
            <Camera className="h-4 w-4 text-[#635BFF] dark:text-[#A78BFA]" />
            <span>Capture via Camera</span>
            <input type="file" accept="image/*" capture="environment" onChange={handleFile} className="hidden" />
          </label>
        </div>

        {scanning && (
          <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0D1530]/75 p-4 flex items-center gap-3">
            <Loader2 className="h-5 w-5 animate-spin text-[#00D6B3] shrink-0" />
            <div className="flex-1">
              <div className="flex justify-between text-xs font-medium text-slate-700 dark:text-[#F5F7FF]">
                <span>Recognizing receipt text locally...</span>
                <span className="font-mono tabular-nums">{progress}%</span>
              </div>
              <div className="mt-1.5 h-2 w-full rounded-full bg-slate-200 dark:bg-[#080D24] overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-[#19A7FF] to-[#00D6B3] transition-all"
                  style={{ width: `${progress}%` }}
                />
              </div>
            </div>
          </div>
        )}

        {(previewUrl || ocrResult) && !scanning && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
            {previewUrl && (
              <div className="rounded-xl border border-slate-200 dark:border-white/10 bg-slate-100 dark:bg-[#0D1530] p-2 flex flex-col items-center justify-center max-h-64 overflow-hidden">
                <img
                  src={previewUrl}
                  alt="Uploaded receipt preview"
                  className="max-h-56 w-auto object-contain rounded-lg"
                />
              </div>
            )}

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-[#9AA9C8] mb-1">
                  Transaction Title
                </label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  maxLength={120}
                  className={fieldCls}
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-[#9AA9C8] mb-1">
                  Detected Merchant
                </label>
                <input
                  type="text"
                  value={merchant}
                  onChange={(e) => setMerchant(e.target.value)}
                  maxLength={80}
                  className={fieldCls}
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-[#9AA9C8] mb-1">
                    Detected Amount
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    className={`${fieldCls} tabular-nums`}
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-[#9AA9C8] mb-1">
                    Detected Date
                  </label>
                  <input
                    type="date"
                    value={txDate}
                    onChange={(e) => setTxDate(e.target.value)}
                    className={fieldCls}
                  />
                </div>
              </div>
            </div>
          </div>
        )}

        {ocrResult?.rawText && (
          <details className="rounded-xl border border-slate-200 dark:border-white/10 p-3 text-xs">
            <summary className="cursor-pointer font-medium text-slate-700 dark:text-[#F5F7FF] inline-flex items-center gap-1.5">
              <FileText className="h-3.5 w-3.5 text-[#00D6B3]" />
              View raw extracted OCR text ({ocrResult.confidence}% confidence)
            </summary>
            <pre className="mt-2 whitespace-pre-wrap font-mono text-[11px] text-slate-600 dark:text-[#9AA9C8] max-h-36 overflow-y-auto">
              {ocrResult.rawText}
            </pre>
          </details>
        )}

        <div className="flex justify-end gap-3 pt-3 border-t border-slate-200 dark:border-white/10">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-slate-200 dark:border-white/10 px-4 py-2 text-sm font-medium text-slate-700 dark:text-[#F5F7FF] hover:bg-slate-50 dark:hover:bg-white/5"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            disabled={!ocrResult && !amount}
            className="rounded-xl bg-gradient-to-r from-[#19A7FF] to-[#00D6B3] px-4 py-2 text-sm font-semibold text-[#080D24] shadow-lg shadow-[#00D6B3]/15 hover:opacity-95 disabled:opacity-50"
          >
            Review in Transaction Form
          </button>
        </div>
      </div>
    </Modal>
  );
}

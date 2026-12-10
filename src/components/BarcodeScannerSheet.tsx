import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle, Camera, Flashlight, Package, RefreshCw, ScanBarcode, Search, ShoppingBag,
} from 'lucide-react';
import {
  BarcodeFormat,
  BinaryBitmap,
  DecodeHintType,
  GlobalHistogramBinarizer,
  HybridBinarizer,
  MultiFormatReader,
  RGBLuminanceSource,
} from '@zxing/library';
import { Sheet, Pill, TextInput } from '@/src/components/ui-kit';
import { Product } from '@/src/types/store';

interface BarcodeDetectorResult {
  rawValue?: string;
}

interface BarcodeDetectorInstance {
  detect: (source: HTMLVideoElement | HTMLCanvasElement) => Promise<BarcodeDetectorResult[]>;
}

interface BarcodeDetectorConstructor {
  new (options?: { formats?: string[] }): BarcodeDetectorInstance;
}

const SUPPORTED_FORMATS = [
  'ean_13',
  'ean_8',
  'upc_a',
  'upc_e',
  'code_128',
  'code_39',
  'code_93',
  'itf',
  'codabar',
  'qr_code',
];

const ZXING_FORMATS = [
  BarcodeFormat.CODE_128,
  BarcodeFormat.EAN_13,
  BarcodeFormat.EAN_8,
  BarcodeFormat.UPC_A,
  BarcodeFormat.UPC_E,
  BarcodeFormat.CODE_39,
  BarcodeFormat.CODE_93,
  BarcodeFormat.ITF,
  BarcodeFormat.CODABAR,
  BarcodeFormat.QR_CODE,
];

function createZxingReader(): MultiFormatReader {
  const reader = new MultiFormatReader();
  const hints = new Map();
  hints.set(DecodeHintType.POSSIBLE_FORMATS, ZXING_FORMATS);
  hints.set(DecodeHintType.TRY_HARDER, true);
  reader.setHints(hints);
  return reader;
}

function decodeCanvasWithZxing(
  canvas: HTMLCanvasElement,
  ctx: CanvasRenderingContext2D,
  reader: MultiFormatReader,
  video: HTMLVideoElement
): string | null {
  const vw = video.videoWidth;
  const vh = video.videoHeight;
  if (!vw || !vh) return null;

  const targetW = Math.min(vw, 960);
  const scale = targetW / vw;
  const targetH = Math.max(120, Math.round(vh * scale));

  if (canvas.width !== targetW || canvas.height !== targetH) {
    canvas.width = targetW;
    canvas.height = targetH;
  }

  ctx.drawImage(video, 0, 0, targetW, targetH);

  // Crop central reticle region first for sharp, fast 1D barcode locking
  const cropY = Math.floor(targetH * 0.18);
  const cropH = Math.max(60, Math.floor(targetH * 0.64));
  const imgData = ctx.getImageData(0, cropY, targetW, cropH);
  const rgba = imgData.data;
  const lum = new Uint8ClampedArray(targetW * cropH);

  for (let i = 0, p = 0; i < lum.length; i++, p += 4) {
    // Rec. 601 luminance
    lum[i] = (rgba[p] * 77 + rgba[p + 1] * 150 + rgba[p + 2] * 29) >> 8;
  }

  const source = new RGBLuminanceSource(lum, targetW, cropH);

  try {
    const res = reader.decodeWithState(new BinaryBitmap(new HybridBinarizer(source)));
    const text = res.getText()?.trim();
    if (text) return text;
  } catch {
    // try GlobalHistogramBinarizer next (handles screen glare / low contrast well)
  }

  try {
    const res = reader.decodeWithState(new BinaryBitmap(new GlobalHistogramBinarizer(source)));
    const text = res.getText()?.trim();
    if (text) return text;
  } catch {
    // not found in this frame
  }

  return null;
}

export interface BarcodeScannerSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  products: Product[];
  money: (amount: number) => string;
  autoAddOnScan?: boolean;
  onScanCode?: (scannedId: string, product?: Product) => void;
  onAddToPos?: (product: Product) => void;
  onViewProduct?: (product: Product) => void;
  onFilterSalesByProduct?: (product: Product) => void;
  matchingSalesCount?: (product: Product) => number;
}

export function BarcodeScannerSheet({
  open,
  onOpenChange,
  products,
  money,
  autoAddOnScan = false,
  onScanCode,
  onAddToPos,
  onViewProduct,
  onFilterSalesByProduct,
  matchingSalesCount,
}: BarcodeScannerSheetProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const scanTimerRef = useRef<number | null>(null);
  const detectorRef = useRef<BarcodeDetectorInstance | null>(null);
  const zxingReaderRef = useRef<MultiFormatReader | null>(null);
  const offscreenCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const scanSessionRef = useRef<number>(0);
  const scanLockRef = useRef<boolean>(false);

  const [cameraState, setCameraState] = useState<'idle' | 'starting' | 'active' | 'error'>('idle');
  const [cameraError, setCameraError] = useState<string>('');
  const [detectorSupported, setDetectorSupported] = useState<boolean>(true);
  const [torchSupported, setTorchSupported] = useState<boolean>(false);
  const [torchOn, setTorchOn] = useState<boolean>(false);

  const [manualCode, setManualCode] = useState<string>('');
  const [scannedCode, setScannedCode] = useState<string>('');
  const [matchedProduct, setMatchedProduct] = useState<Product | null>(null);
  const [notFoundCode, setNotFoundCode] = useState<string>('');

  const stopCamera = useCallback(() => {
    scanSessionRef.current += 1;
    if (scanTimerRef.current !== null) {
      window.clearTimeout(scanTimerRef.current);
      scanTimerRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => {
        try {
          track.stop();
        } catch {
          // ignore
        }
      });
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setTorchOn(false);
    setTorchSupported(false);
  }, []);

  const lookupCode = useCallback(
    (raw: string, fromCamera = false) => {
      const clean = raw.trim();
      if (!clean) return;
      if (fromCamera && scanLockRef.current) return;

      const lower = clean.toLowerCase();

      const exact =
        products.find((p) => p.barcode?.trim().toLowerCase() === lower) ||
        products.find((p) => p.sku?.trim().toLowerCase() === lower) ||
        products.find((p) => p.id?.trim().toLowerCase() === lower) ||
        products.find((p) =>
          (p.variants || []).some(
            (v) =>
              v.sku?.trim().toLowerCase() === lower ||
              v.id?.trim().toLowerCase() === lower
          )
        );

      const partial =
        exact ||
        products.find(
          (p) =>
            (p.barcode && p.barcode.toLowerCase().includes(lower)) ||
            (p.sku && p.sku.toLowerCase().includes(lower)) ||
            p.id.toLowerCase().includes(lower) ||
            p.name.toLowerCase().includes(lower)
        );

      setScannedCode(clean);
      setManualCode(clean);
      if (partial) {
        if (fromCamera) scanLockRef.current = true;
        setMatchedProduct(partial);
        setNotFoundCode('');
        stopCamera();
        setCameraState('idle');
        if (autoAddOnScan) {
          if (onScanCode) {
            onScanCode(clean, partial);
          } else if (onAddToPos) {
            onAddToPos(partial);
          }
        }
      } else {
        setMatchedProduct(null);
        setNotFoundCode(clean);
        if (!fromCamera && autoAddOnScan && onScanCode) {
          onScanCode(clean, undefined);
        }
      }
    },
    [autoAddOnScan, onAddToPos, onScanCode, products, stopCamera]
  );

  const startCamera = useCallback(async () => {
    stopCamera();
    scanLockRef.current = false;
    setMatchedProduct(null);
    setNotFoundCode('');
    setCameraError('');

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setCameraState('error');
      setCameraError('Camera access is not available in this browser. Enter a barcode or SKU below.');
      return;
    }

    const sessionId = ++scanSessionRef.current;
    setCameraState('starting');
    try {
      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: 'environment' },
            width: { ideal: 1920 },
            height: { ideal: 1080 },
          },
          audio: false,
        });
      } catch {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' } },
          audio: false,
        });
      }

      if (sessionId !== scanSessionRef.current) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }

      streamRef.current = stream;

      const videoTrack = stream.getVideoTracks()[0];
      if (videoTrack) {
        if (typeof videoTrack.getCapabilities === 'function') {
          const caps = videoTrack.getCapabilities() as MediaTrackCapabilities & {
            torch?: boolean;
            focusMode?: string[];
          };
          setTorchSupported(Boolean(caps?.torch));
          if (Array.isArray(caps?.focusMode) && caps.focusMode.includes('continuous')) {
            void videoTrack
              .applyConstraints({
                advanced: [{ focusMode: 'continuous' } as MediaTrackConstraintSet],
              })
              .catch(() => {});
          }
        }
      }

      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play().catch(() => {});
      }

      const DetectorCtor = (window as unknown as { BarcodeDetector?: BarcodeDetectorConstructor })
        .BarcodeDetector;

      if (DetectorCtor) {
        try {
          detectorRef.current = new DetectorCtor({ formats: SUPPORTED_FORMATS });
        } catch {
          detectorRef.current = new DetectorCtor();
        }
      } else {
        detectorRef.current = null;
      }

      if (!zxingReaderRef.current) {
        zxingReaderRef.current = createZxingReader();
      }
      if (!offscreenCanvasRef.current) {
        offscreenCanvasRef.current = document.createElement('canvas');
      }

      setDetectorSupported(true);
      setCameraState('active');

      const runFrame = async () => {
        if (sessionId !== scanSessionRef.current || scanLockRef.current) return;
        const video = videoRef.current;
        if (video && video.readyState >= 2) {
          let detected: string | null = null;

          if (detectorRef.current) {
            try {
              const barcodes = await detectorRef.current.detect(video);
              const firstVal = barcodes.find((b) => b.rawValue && b.rawValue.trim())?.rawValue;
              if (firstVal) detected = firstVal.trim();
            } catch {
              // ignore transient native detector error
            }
          }

          if (!detected && zxingReaderRef.current && offscreenCanvasRef.current) {
            const ctx = offscreenCanvasRef.current.getContext('2d', { willReadFrequently: true });
            if (ctx) {
              detected = decodeCanvasWithZxing(
                offscreenCanvasRef.current,
                ctx,
                zxingReaderRef.current,
                video
              );
            }
          }

          if (detected && sessionId === scanSessionRef.current) {
            lookupCode(detected, true);
          }
        }

        if (sessionId === scanSessionRef.current && !scanLockRef.current) {
          scanTimerRef.current = window.setTimeout(() => {
            void runFrame();
          }, 140);
        }
      };

      scanTimerRef.current = window.setTimeout(() => {
        void runFrame();
      }, 180);
    } catch (err) {
      stopCamera();
      setCameraState('error');
      const msg =
        err instanceof Error && err.name === 'NotAllowedError'
          ? 'Camera permission was denied. Allow camera access or enter a barcode manually below.'
          : err instanceof Error && err.name === 'NotFoundError'
          ? 'No camera device found. Enter a barcode or SKU manually below.'
          : 'Unable to open camera. Enter a barcode or SKU manually below.';
      setCameraError(msg);
    }
  }, [lookupCode, stopCamera]);

  useEffect(() => {
    if (open) {
      scanLockRef.current = false;
      setScannedCode('');
      setManualCode('');
      setMatchedProduct(null);
      setNotFoundCode('');
      void startCamera();
    } else {
      stopCamera();
      setCameraState('idle');
    }
    return () => {
      stopCamera();
    };
  }, [open, startCamera, stopCamera]);

  // Also capture USB/Bluetooth HID hardware barcode scanner bursts while this sheet is open
  const wedgeBufRef = useRef('');
  const lastWedgeTimeRef = useRef(0);
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      const isInput = tag === 'input' || tag === 'textarea' || tag === 'select';
      const now = Date.now();
      const delta = now - lastWedgeTimeRef.current;
      if (delta > 90) wedgeBufRef.current = '';
      lastWedgeTimeRef.current = now;

      if (e.key === 'Enter' || e.key === 'Tab') {
        const code = wedgeBufRef.current.trim();
        wedgeBufRef.current = '';
        if (!isInput && code.length >= 3) {
          e.preventDefault();
          lookupCode(code, false);
        }
        return;
      }
      if (!isInput && e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
        wedgeBufRef.current += e.key;
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [lookupCode, open]);

  const toggleTorch = async () => {
    const track = streamRef.current?.getVideoTracks()[0];
    if (!track) return;
    const next = !torchOn;
    try {
      await track.applyConstraints({
        advanced: [{ torch: next } as MediaTrackConstraintSet],
      });
      setTorchOn(next);
    } catch {
      // ignore if unsupported by hardware
    }
  };

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualCode.trim()) return;
    lookupCode(manualCode, false);
  };

  const salesHits = matchedProduct && matchingSalesCount ? matchingSalesCount(matchedProduct) : 0;

  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      title="Scan Product Barcode"
      description="Point your camera at a barcode or search by code for quick product lookup."
    >
      <div className="space-y-4">
        {/* Live Camera Viewfinder (shown while scanning or when no product locked yet) */}
        {!matchedProduct && (
          <div className="relative rounded-2xl overflow-hidden bg-slate-950 border border-border aspect-[4/3] flex items-center justify-center">
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              className={`w-full h-full object-cover ${cameraState === 'active' ? 'opacity-100' : 'opacity-0'}`}
            />

            {/* Reticle overlay */}
            {cameraState === 'active' && (
              <div className="absolute inset-0 pointer-events-none flex flex-col items-center justify-center">
                <div className="w-[78%] h-[48%] rounded-2xl border-2 border-primary/90 shadow-[0_0_0_9999px_rgba(2,6,23,0.45)] relative">
                  <div className="absolute inset-x-3 top-1/2 h-0.5 bg-primary/80 animate-pulse" />
                </div>
                <span className="mt-4 px-3 py-1 rounded-full bg-slate-900/80 text-white text-[11px] font-semibold backdrop-blur-xs">
                  {detectorSupported
                    ? 'Align barcode inside the frame'
                    : 'Camera preview active · enter code below'}
                </span>
              </div>
            )}

            {/* Torch button */}
            {cameraState === 'active' && torchSupported && (
              <button
                type="button"
                onClick={toggleTorch}
                aria-label="Toggle flashlight"
                className={`absolute top-3 right-3 w-9 h-9 rounded-full flex items-center justify-center backdrop-blur-md transition-colors ${
                  torchOn ? 'bg-amber-400 text-slate-950' : 'bg-slate-900/70 text-white'
                }`}
              >
                <Flashlight className="w-4 h-4" />
              </button>
            )}

            {/* Loading state */}
            {cameraState === 'starting' && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-white/90">
                <Camera className="w-7 h-7 animate-pulse text-primary" />
                <span className="text-[12px] font-semibold">Starting camera...</span>
              </div>
            )}

            {/* Error state */}
            {cameraState === 'error' && (
              <div className="absolute inset-0 p-5 flex flex-col items-center justify-center text-center gap-2.5 bg-slate-950 text-white">
                <div className="w-11 h-11 rounded-2xl bg-rose-500/15 text-rose-400 flex items-center justify-center">
                  <AlertCircle className="w-5 h-5" />
                </div>
                <p className="text-[12px] text-slate-300 leading-relaxed max-w-[280px]">
                  {cameraError}
                </p>
                <button
                  type="button"
                  onClick={() => void startCamera()}
                  className="mt-1 px-3.5 py-2 rounded-full bg-primary text-primary-foreground text-[12px] font-bold inline-flex items-center gap-1.5 press"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Retry Camera
                </button>
              </div>
            )}
          </div>
        )}

        {/* Not Found Banner */}
        {notFoundCode && !matchedProduct && (
          <div className="p-3 rounded-2xl border border-amber-300/60 bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300 text-[12px] flex items-center justify-between gap-2">
            <span>
              No product matched barcode <strong className="font-mono">{notFoundCode}</strong>.
            </span>
            <button
              type="button"
              onClick={() => setNotFoundCode('')}
              className="text-[11px] font-bold underline shrink-0"
            >
              Clear
            </button>
          </div>
        )}

        {/* Matched Product Quick Lookup Card */}
        {matchedProduct && (
          <div className="rounded-2xl border border-primary/30 bg-card p-4 space-y-3.5 shadow-sm">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                {matchedProduct.image ? (
                  <img
                    src={matchedProduct.image}
                    alt={matchedProduct.name}
                    className="w-12 h-12 rounded-xl object-cover border border-border shrink-0"
                  />
                ) : (
                  <div className="w-12 h-12 rounded-xl bg-primary/10 text-primary flex items-center justify-center text-xl shrink-0">
                    {matchedProduct.emoji || <Package className="w-5 h-5" />}
                  </div>
                )}
                <div className="min-w-0">
                  <div className="font-heading text-[14.5px] font-extrabold text-foreground truncate">
                    {matchedProduct.name}
                  </div>
                  <div className="text-[11.5px] text-muted-foreground truncate mt-0.5">
                    {matchedProduct.brand ? `${matchedProduct.brand} · ` : ''}
                    SKU: <span className="font-mono">{matchedProduct.sku || '—'}</span>
                  </div>
                  <div className="text-[11px] text-muted-foreground font-mono mt-0.5">
                    Barcode: {matchedProduct.barcode || scannedCode}
                  </div>
                </div>
              </div>
              <Pill
                status={
                  matchedProduct.status !== 'active'
                    ? 'inactive'
                    : matchedProduct.stock <= 0
                    ? 'cancelled'
                    : matchedProduct.stock <= (matchedProduct.reorderLevel || 5)
                    ? 'partial'
                    : 'paid'
                }
                label={
                  matchedProduct.status !== 'active'
                    ? 'Inactive'
                    : matchedProduct.stock <= 0
                    ? 'Out of stock'
                    : `${matchedProduct.stock} ${matchedProduct.unit || 'pc'}`
                }
              />
            </div>

            <div className="grid grid-cols-3 gap-2 pt-2 border-t border-border/70">
              <div className="rounded-xl bg-muted/50 p-2.5">
                <div className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                  Retail
                </div>
                <div className="tnum font-heading text-[14px] font-extrabold text-foreground mt-0.5">
                  {money(matchedProduct.price)}
                </div>
                <div className="text-[10px] text-muted-foreground">/{matchedProduct.unit || 'pc'}</div>
              </div>
              <div className="rounded-xl bg-muted/50 p-2.5">
                <div className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                  Wholesale
                </div>
                <div className="tnum font-heading text-[14px] font-extrabold text-primary mt-0.5">
                  {money(matchedProduct.wholesalePrice || matchedProduct.price)}
                </div>
                <div className="text-[10px] text-muted-foreground">
                  {matchedProduct.wholesaleUnit
                    ? `${matchedProduct.unitsPerPack || 1} ${matchedProduct.unit}/${matchedProduct.wholesaleUnit}`
                    : `/${matchedProduct.unit || 'pc'}`}
                </div>
              </div>
              <div className="rounded-xl bg-muted/50 p-2.5">
                <div className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                  Cost
                </div>
                <div className="tnum font-heading text-[14px] font-extrabold text-foreground mt-0.5">
                  {money(matchedProduct.purchasePrice)}
                </div>
                <div className="text-[10px] text-muted-foreground">
                  {salesHits} sale{salesHits === 1 ? '' : 's'}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 pt-1">
              {onAddToPos && (
                <button
                  type="button"
                  disabled={matchedProduct.status !== 'active' || matchedProduct.stock <= 0}
                  onClick={() => onAddToPos(matchedProduct)}
                  className="py-2.5 px-3 rounded-xl bg-primary text-primary-foreground text-[12.5px] font-bold inline-flex items-center justify-center gap-1.5 disabled:opacity-40 press"
                >
                  <ShoppingBag className="w-4 h-4" />
                  Sell in POS
                </button>
              )}
              {onFilterSalesByProduct && (
                <button
                  type="button"
                  onClick={() => onFilterSalesByProduct(matchedProduct)}
                  className="py-2.5 px-3 rounded-xl border border-border bg-background text-foreground text-[12.5px] font-bold inline-flex items-center justify-center gap-1.5 press"
                >
                  <Search className="w-4 h-4" />
                  Filter Sales ({salesHits})
                </button>
              )}
              {onViewProduct && (
                <button
                  type="button"
                  onClick={() => onViewProduct(matchedProduct)}
                  className="py-2.5 px-3 rounded-xl border border-border bg-background text-foreground text-[12.5px] font-bold inline-flex items-center justify-center gap-1.5 press"
                >
                  <Package className="w-4 h-4" />
                  Product Details
                </button>
              )}
              <button
                type="button"
                onClick={() => void startCamera()}
                className="py-2.5 px-3 rounded-xl border border-primary/40 bg-primary/5 text-primary text-[12.5px] font-bold inline-flex items-center justify-center gap-1.5 press"
              >
                <ScanBarcode className="w-4 h-4" />
                Scan Another
              </button>
            </div>
          </div>
        )}

        {/* Manual / Fallback Barcode Input */}
        <form onSubmit={handleManualSubmit} className="flex items-center gap-2">
          <div className="flex-1">
            <TextInput
              value={manualCode}
              onChange={(e) => setManualCode(e.target.value)}
              leftIcon={<ScanBarcode className="w-4 h-4" />}
              placeholder="Or type barcode / SKU to lookup..."
            />
          </div>
          <button
            type="submit"
            className="h-11 px-4 rounded-xl bg-slate-900 dark:bg-slate-700 text-white text-[12.5px] font-bold shrink-0 press"
          >
            Lookup
          </button>
        </form>
      </div>
    </Sheet>
  );
}

import { useCallback, useEffect, useRef, useState } from "react";
import { useI18n } from "../i18n/index.tsx";

const BOX = 280;
const EXPORT_SIZE = 256;

type Props = {
  file: File;
  onCancel: () => void;
  onReady: (blob: Blob) => void;
  busy?: boolean;
};

function coverScale(image: HTMLImageElement, box: number): number {
  return Math.max(box / image.width, box / image.height);
}

function draw(
  ctx: CanvasRenderingContext2D,
  image: HTMLImageElement,
  box: number,
  zoom: number,
  offset: { x: number; y: number },
) {
  const scale = coverScale(image, box) * zoom;
  const width = image.width * scale;
  const height = image.height * scale;
  ctx.clearRect(0, 0, box, box);
  ctx.drawImage(image, (box - width) / 2 + offset.x, (box - height) / 2 + offset.y, width, height);
}

function clampOffset(image: HTMLImageElement, box: number, zoom: number, offset: { x: number; y: number }) {
  const scale = coverScale(image, box) * zoom;
  const maxX = Math.max(0, (image.width * scale - box) / 2);
  const maxY = Math.max(0, (image.height * scale - box) / 2);
  return {
    x: Math.min(maxX, Math.max(-maxX, offset.x)),
    y: Math.min(maxY, Math.max(-maxY, offset.y)),
  };
}

/**
 * Square crop before upload. The picture is drawn at cover size, the person drags it and zooms
 * with one slider, and only the square that is on screen is sent: a phone photo of a whole room
 * becomes a 256x256 face instead of a 4 MB file nobody can see in a 40px circle.
 */
export function AvatarCropper({ file, onCancel, onReady, busy = false }: Props) {
  const { t } = useI18n();
  const canvas = useRef<HTMLCanvasElement | null>(null);
  const image = useRef<HTMLImageElement | null>(null);
  const drag = useRef<{ x: number; y: number; ox: number; oy: number } | null>(null);
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [ready, setReady] = useState(false);

  const paint = useCallback(() => {
    const ctx = canvas.current?.getContext("2d");
    if (!ctx || !image.current) return;
    draw(ctx, image.current, BOX, zoom, offset);
  }, [zoom, offset]);

  useEffect(() => {
    const url = URL.createObjectURL(file);
    const element = new Image();
    element.onload = () => {
      image.current = element;
      setReady(true);
    };
    element.src = url;
    return () => URL.revokeObjectURL(url);
  }, [file]);

  useEffect(() => {
    paint();
  }, [paint, ready]);

  function move(event: React.PointerEvent<HTMLCanvasElement>) {
    if (!drag.current || !image.current) return;
    const next = clampOffset(image.current, BOX, zoom, {
      x: drag.current.ox + (event.clientX - drag.current.x),
      y: drag.current.oy + (event.clientY - drag.current.y),
    });
    setOffset(next);
  }

  function exportSquare() {
    if (!image.current) return;
    const out = document.createElement("canvas");
    out.width = EXPORT_SIZE;
    out.height = EXPORT_SIZE;
    const ctx = out.getContext("2d");
    if (!ctx) return;
    draw(ctx, image.current, EXPORT_SIZE, zoom, {
      x: (offset.x / BOX) * EXPORT_SIZE,
      y: (offset.y / BOX) * EXPORT_SIZE,
    });
    out.toBlob((blob) => {
      if (blob) onReady(blob);
    }, "image/jpeg", 0.9);
  }

  return (
    <div className="crop-overlay" role="dialog" aria-modal="true" aria-label={t("profile.cropTitle")}>
      <div className="crop-card">
        <h2>{t("profile.cropTitle")}</h2>
        <p className="panel-intro">{t("profile.cropHint")}</p>
        <canvas
          ref={canvas}
          width={BOX}
          height={BOX}
          className="crop-canvas"
          onPointerDown={(event) => {
            event.currentTarget.setPointerCapture(event.pointerId);
            drag.current = { x: event.clientX, y: event.clientY, ox: offset.x, oy: offset.y };
          }}
          onPointerMove={move}
          onPointerUp={() => {
            drag.current = null;
          }}
          onPointerCancel={() => {
            drag.current = null;
          }}
        />
        <label htmlFor="crop-zoom" className="crop-zoom-label">{t("profile.cropZoom")}</label>
        <input
          id="crop-zoom"
          type="range"
          min={1}
          max={3}
          step={0.01}
          value={zoom}
          className="crop-zoom"
          onChange={(event) => {
            const next = Number(event.target.value);
            setZoom(next);
            if (image.current) setOffset((current) => clampOffset(image.current!, BOX, next, current));
          }}
        />
        <div className="account-actions">
          <button type="button" className="primary-button" disabled={!ready || busy} onClick={exportSquare}>
            {busy ? t("profile.saving") : t("profile.cropUse")}
          </button>
          <button type="button" className="text-button" onClick={onCancel}>
            {t("profile.cropCancel")}
          </button>
        </div>
      </div>
    </div>
  );
}

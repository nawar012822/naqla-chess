import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useI18n, type MessageKey } from "../i18n/index.tsx";
import { loadImageFromFile, type ImageKind } from "../lib/image.ts";

const BOX = 280;
const EXPORT_SIZE = 256;

type Props = {
  file: File;
  kind?: ImageKind;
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
 * Square crop before upload. The picture is drawn at cover size, the person drags it and zooms with
 * one slider, and only the square on screen is sent: a 12 MB phone photo becomes a 256x256 JPEG.
 *
 * It is rendered into the document body rather than inside the form, because a fixed overlay inside
 * a transformed or scrolled container can land off-screen on a phone. A picture this browser cannot
 * decode says so, with a different sentence for iPhone HEIC, which Chrome cannot open at all.
 */
export function AvatarCropper({ file, kind, onCancel, onReady, busy = false }: Props) {
  const { t } = useI18n();
  const canvas = useRef<HTMLCanvasElement | null>(null);
  const image = useRef<HTMLImageElement | null>(null);
  const drag = useRef<{ x: number; y: number; ox: number; oy: number } | null>(null);
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [errorKey, setErrorKey] = useState<MessageKey>("profile.imageRead");

  const paint = useCallback(() => {
    const ctx = canvas.current?.getContext("2d");
    if (!ctx || !image.current) return;
    draw(ctx, image.current, BOX, zoom, offset);
  }, [zoom, offset]);

  useEffect(() => {
    let cancelled = false;
    setState("loading");
    void loadImageFromFile(file)
      .then((element) => {
        if (cancelled) return;
        image.current = element;
        setState("ready");
      })
      .catch(() => {
        if (cancelled) return;
        setErrorKey(kind === "heic" ? "profile.imageHeic" : "profile.imageRead");
        setState("error");
      });
    return () => {
      cancelled = true;
    };
  }, [file, kind]);

  useEffect(() => {
    if (state === "ready") paint();
  }, [paint, state]);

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
    out.toBlob(
      (blob) => {
        if (blob) onReady(blob);
      },
      "image/jpeg",
      0.9,
    );
  }

  const overlay = (
    <div className="crop-overlay" role="dialog" aria-modal="true" aria-label={t("profile.cropTitle")}>
      <div className="crop-card">
        <h2>{t("profile.cropTitle")}</h2>

        {state === "error" ? (
          <>
            <p className="coach-error" role="alert">{t(errorKey)}</p>
            <div className="account-actions">
              <button type="button" className="primary-button" onClick={onCancel}>
                {t("profile.cropClose")}
              </button>
            </div>
          </>
        ) : (
          <>
            <p className="panel-intro">{t("profile.cropHint")}</p>
            <canvas
              ref={canvas}
              width={BOX}
              height={BOX}
              className="crop-canvas"
              onPointerDown={(event) => {
                if (state !== "ready") return;
                event.currentTarget.setPointerCapture(event.pointerId);
                drag.current = { x: event.clientX, y: event.clientY, ox: offset.x, oy: offset.y };
              }}
              onPointerMove={(event) => {
                if (!drag.current || !image.current) return;
                setOffset(
                  clampOffset(image.current, BOX, zoom, {
                    x: drag.current.ox + (event.clientX - drag.current.x),
                    y: drag.current.oy + (event.clientY - drag.current.y),
                  }),
                );
              }}
              onPointerUp={() => {
                drag.current = null;
              }}
              onPointerCancel={() => {
                drag.current = null;
              }}
            />
            {state === "loading" && <p className="field-hint" role="status">{t("profile.imagePreparing")}</p>}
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
              <button
                type="button"
                className="primary-button"
                disabled={state !== "ready" || busy}
                onClick={exportSquare}
              >
                {busy ? t("profile.saving") : t("profile.cropUse")}
              </button>
              <button type="button" className="text-button" onClick={onCancel}>
                {t("profile.cropCancel")}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );

  return createPortal(overlay, document.body);
}

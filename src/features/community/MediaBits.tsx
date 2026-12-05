import { useRef, useState } from "react";
import { useI18n } from "../../i18n/index.tsx";
import { communityImageUrl, STICKERS, stickerLabel, stickerUrl, uploadCommunityImage, type MediaError, type UploadedImage } from "./media.ts";

const errorKey: Record<MediaError, string> = {
  type: "community.errImageType",
  size: "community.errImageSize",
  offline: "community.errImageFailed",
  failed: "community.errImageFailed",
  heic: "community.errImageHeic",
};

/** One picture and one sticker per message, chosen with two small buttons. */
export function MediaPicker({
  image,
  sticker,
  onChange,
  disabled,
  onError,
}: {
  image: UploadedImage | null;
  sticker: string | null;
  onChange: (next: { image: UploadedImage | null; sticker: string | null }) => void;
  disabled?: boolean;
  onError: (message: string) => void;
}) {
  const { t, locale } = useI18n();
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [uploading, setUploading] = useState(false);

  async function pick(file: File | undefined) {
    if (!file) return;
    setUploading(true);
    const result = await uploadCommunityImage(file);
    setUploading(false);
    if (!result.ok) {
      onError(t(errorKey[result.error] as never));
      return;
    }
    onChange({ image: result.image, sticker: null });
  }

  return (
    <div className="media-picker">
      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        className="media-file"
        aria-label={t("community.attachImage")}
        onChange={(event) => {
          void pick(event.target.files?.[0]);
          event.target.value = "";
        }}
      />
      <button
        type="button"
        className="media-button"
        onClick={() => fileRef.current?.click()}
        disabled={disabled || uploading}
        aria-label={t("community.attachImage")}
        title={t("community.attachImage")}
      >
        {uploading ? "…" : "📷"}
      </button>
      <button
        type="button"
        className={`media-button${pickerOpen ? " is-on" : ""}`}
        onClick={() => setPickerOpen((open) => !open)}
        disabled={disabled}
        aria-label={t("community.stickers")}
        aria-expanded={pickerOpen}
        title={t("community.stickers")}
      >
        😀
      </button>

      {image && (
        <span className="media-chip">
          <img src={image.url} alt="" />
          <button type="button" onClick={() => onChange({ image: null, sticker })} aria-label={t("community.removeMedia")}>×</button>
        </span>
      )}
      {sticker && (
        <span className="media-chip media-chip-sticker">
          <img src={stickerUrl(sticker)} alt={stickerLabel(sticker, locale)} />
          <button type="button" onClick={() => onChange({ image, sticker: null })} aria-label={t("community.removeMedia")}>×</button>
        </span>
      )}

      {pickerOpen && (
        <div className="sticker-grid" role="listbox" aria-label={t("community.stickers")}>
          {STICKERS.map((item) => (
            <button
              key={item.code}
              type="button"
              role="option"
              aria-selected={sticker === item.code}
              className={`sticker-option${sticker === item.code ? " is-on" : ""}`}
              onClick={() => {
                onChange({ image: null, sticker: item.code });
                setPickerOpen(false);
              }}
              title={stickerLabel(item.code, locale)}
            >
              <img src={stickerUrl(item.code)} alt={stickerLabel(item.code, locale)} />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/** The picture or sticker as it appears in a post, a comment or a chat bubble. */
export function MediaView({ imagePath, sticker, compact }: { imagePath?: string | null; sticker?: string | null; compact?: boolean }) {
  const { locale } = useI18n();
  if (sticker) {
    return <img className={`media-sticker${compact ? " is-compact" : ""}`} src={stickerUrl(sticker)} alt={stickerLabel(sticker, locale)} loading="lazy" />;
  }
  if (!imagePath) return null;
  return (
    <a className={`media-image${compact ? " is-compact" : ""}`} href={communityImageUrl(imagePath)} target="_blank" rel="noreferrer noopener">
      <img src={communityImageUrl(imagePath)} alt="" loading="lazy" />
    </a>
  );
}

/** A small picture beside a name, or the first letter when there is no picture. */
export function AuthorAvatar({ name, url, small }: { name: string; url?: string | null; small?: boolean }) {
  return (
    <span className={`author-avatar${small ? " is-small" : ""}`} aria-hidden="true">
      {url ? <img src={url} alt="" loading="lazy" /> : <span>{(name || "?").trim().charAt(0)}</span>}
    </span>
  );
}

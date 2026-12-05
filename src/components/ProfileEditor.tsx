import { useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { useI18n, type MessageKey } from "../i18n/index.tsx";
import {
  handleTaken,
  removeAvatar,
  saveMyProfile,
  uploadAvatar,
  type ProfileRow,
} from "../lib/supabase.ts";
import { Avatar } from "./Avatar.tsx";
import { AvatarCropper } from "./AvatarCropper.tsx";
import { detectImageKind, MAX_SOURCE_BYTES, type ImageKind } from "../lib/image.ts";
import {
  readPrivacy,
  validateBio,
  validateDisplayName,
  validateHandle,
  type FieldProblem,
} from "../features/account/profile.ts";

// The picker is opened for any picture: filtering here hides HEIC photos on some phones, and the
// real decision is made from the bytes a moment later.
const AVATAR_ACCEPT = "image/*";

function problemKey(problem: FieldProblem, field: "handle" | "name" | "bio"): MessageKey | null {
  if (!problem) return null;
  if (field === "handle") {
    if (problem === "reserved") return "profile.handleReserved";
    return "profile.handleFormat";
  }
  if (field === "name") return problem === "long" ? "profile.nameLong" : "profile.nameShort";
  return "profile.bioLong";
}

/** Name, username, bio and picture. Everything is saved to the account, nothing is stored locally. */
export function ProfileEditor({ profile, onSaved }: { profile: ProfileRow; onSaved: (next: ProfileRow) => void }) {
  const { t } = useI18n();
  const [displayName, setDisplayName] = useState(profile.display_name ?? "");
  const [handle, setHandle] = useState(profile.handle ?? "");
  const [bio, setBio] = useState(profile.bio ?? "");
  const [avatar, setAvatar] = useState<string | null>(profile.avatar_url);
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [pending, setPending] = useState<File | null>(null);
  const [pendingKind, setPendingKind] = useState<ImageKind>(null);
  const [avatarErrorKey, setAvatarErrorKey] = useState<MessageKey | null>(null);
  const [errorKey, setErrorKey] = useState<MessageKey | null>(null);
  const [noticeKey, setNoticeKey] = useState<MessageKey | null>(null);
  const fileInput = useRef<HTMLInputElement | null>(null);

  /**
   * Every answer is visible right under the picture, because on a phone the bottom of the form is
   * often off-screen and a message there reads as nothing happening at all.
   */
  async function pickAvatar(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    // Clearing the value first means picking the same file again still fires a change.
    event.target.value = "";
    if (!file) return;
    setErrorKey(null);
    setNoticeKey(null);
    setAvatarErrorKey(null);

    if (file.size === 0) {
      setAvatarErrorKey("profile.imageRead");
      return;
    }
    if (file.size > MAX_SOURCE_BYTES) {
      setAvatarErrorKey("profile.imageTooBig");
      return;
    }
    const kind = await detectImageKind(file);
    if (!kind) {
      setAvatarErrorKey("profile.imageType");
      return;
    }
    setPendingKind(kind);
    setPending(file);
  }

  async function saveCropped(blob: Blob) {
    setUploading(true);
    setErrorKey(null);
    try {
      const result = await uploadAvatar(blob);
      setAvatar(result.url);
      onSaved({ ...profile, avatar_url: result.url });
      setNoticeKey("profile.saved");
      setPending(null);
    } catch {
      setErrorKey("profile.saveFailed");
    } finally {
      setUploading(false);
    }
  }

  async function clearAvatar() {
    setUploading(true);
    setErrorKey(null);
    try {
      await removeAvatar();
      setAvatar(null);
      onSaved({ ...profile, avatar_url: null });
      setNoticeKey("profile.avatarRemoved");
    } catch {
      setErrorKey("profile.saveFailed");
    } finally {
      setUploading(false);
    }
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    setErrorKey(null);
    setNoticeKey(null);

    const nameProblem = validateDisplayName(displayName);
    if (nameProblem) {
      setErrorKey(problemKey(nameProblem, "name"));
      return;
    }
    const cleanHandle = handle.trim().toLowerCase();
    const handleProblem = cleanHandle ? validateHandle(cleanHandle) : null;
    if (handleProblem) {
      setErrorKey(problemKey(handleProblem, "handle"));
      return;
    }
    const bioProblem = validateBio(bio);
    if (bioProblem) {
      setErrorKey(problemKey(bioProblem, "bio"));
      return;
    }

    setBusy(true);
    try {
      if (cleanHandle && cleanHandle !== (profile.handle ?? "")) {
        if (await handleTaken(cleanHandle)) {
          setErrorKey("profile.handleTaken");
          return;
        }
      }
      const saved = await saveMyProfile({
        display_name: displayName.trim(),
        handle: cleanHandle || null,
        bio: bio.trim() ? bio.trim() : null,
        privacy: readPrivacy(profile.privacy) as unknown as Record<string, boolean>,
      });
      if (saved) onSaved(saved);
      setNoticeKey("profile.saved");
    } catch {
      setErrorKey("profile.saveFailed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="profile-editor" onSubmit={(event) => void submit(event)}>
      <div className="avatar-row">
        {/* The picture itself is a button too: on a phone, tapping the empty circle is the first
            thing people try, and a dead circle reads as a broken page. */}
        <button
          type="button"
          className="avatar-pick"
          onClick={() => fileInput.current?.click()}
          aria-label={t("profile.avatarChange")}
          disabled={uploading}
        >
          <Avatar url={avatar} name={displayName} className="avatar-large profile-avatar" decorative={false} />
        </button>
        <div className="avatar-controls">
          <strong>{t("profile.avatar")}</strong>
          <small>{t("profile.avatarHint")}</small>
          {avatarErrorKey && (
            <p className="coach-error" role="alert" data-avatar-error>
              {t(avatarErrorKey)}
            </p>
          )}
          {uploading && <p className="field-hint" role="status">{t("profile.saving")}</p>}
          <div className="avatar-buttons">
            <button type="button" className="secondary-button" disabled={uploading} onClick={() => fileInput.current?.click()}>
              {uploading ? t("profile.saving") : t("profile.avatarChange")}
            </button>
            {avatar && (
              <button
                type="button"
                className="text-button"
                disabled={uploading}
                onClick={() => void clearAvatar()}
              >
                {t("profile.avatarRemove")}
              </button>
            )}
          </div>
          {/* Visually hidden rather than `hidden`: some phone browsers ignore a click on a display:none input. */}
          <input
            ref={fileInput}
            type="file"
            accept={AVATAR_ACCEPT}
            className="media-file"
            aria-label={t("profile.avatarChange")}
            onChange={(event) => void pickAvatar(event)}
          />
        </div>
      </div>

      <label htmlFor="profile-name">{t("profile.displayName")}</label>
      <input
        id="profile-name"
        className="import-input"
        value={displayName}
        maxLength={40}
        onChange={(event) => setDisplayName(event.target.value)}
      />

      <label htmlFor="profile-handle">{t("profile.handle")}</label>
      <input
        id="profile-handle"
        className="import-input"
        dir="ltr"
        value={handle}
        maxLength={20}
        placeholder="naqla_player"
        onChange={(event) => setHandle(event.target.value.toLowerCase())}
      />
      <small className="field-hint">{t("profile.handleHint")}</small>

      <label htmlFor="profile-bio">{t("profile.bio")}</label>
      <textarea
        id="profile-bio"
        className="profile-bio-input"
        value={bio}
        maxLength={320}
        rows={3}
        onChange={(event) => setBio(event.target.value)}
      />
      <small className="field-hint">{t("profile.bioHint")}</small>

      <div className="account-actions">
        <button type="submit" className="primary-button" disabled={busy || uploading}>
          {busy ? t("profile.saving") : t("profile.save")}
        </button>
      </div>
      {errorKey && <p className="coach-error" role="alert">{t(errorKey)}</p>}
      {noticeKey && <p className="account-notice" role="status">{t(noticeKey)}</p>}

      {pending && (
        <AvatarCropper
          file={pending}
          kind={pendingKind}
          busy={uploading}
          onCancel={() => setPending(null)}
          onReady={(blob) => void saveCropped(blob)}
        />
      )}
    </form>
  );
}

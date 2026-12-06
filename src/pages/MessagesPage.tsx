import { useCallback, useEffect, useRef, useState } from "react";
import { PageHeading } from "../components/PageHeading.tsx";
import { useAuth } from "../features/auth/useAuth.ts";
import { useI18n } from "../i18n/index.tsx";
import { Link } from "../lib/router.tsx";
import { reportMessage } from "../features/social/api.ts";
import {
  currentUserId, hideMessage, loadMessages, loadThreads, markThreadRead, openThread, sendMessage,
  subscribeToThread, subscribeToThreads,
  type DmMessage, type DmThread,
} from "../features/social/messages.ts";
import type { MessageKey } from "../i18n/translate.ts";
import { SessionSkeleton } from "../components/SessionSkeleton.tsx";

const REASONS = ["abuse", "spam", "other"] as const;

function wantedPartner(): string {
  return (new URLSearchParams(window.location.search).get("with") ?? "").trim();
}

function timeLabel(iso: string, locale: string): string {
  const date = new Date(iso);
  const sameDay = date.toDateString() === new Date().toDateString();
  const format: Intl.DateTimeFormatOptions = sameDay ? { hour: "2-digit", minute: "2-digit" } : { day: "numeric", month: "short" };
  return new Intl.DateTimeFormat(locale === "en" ? "en-GB" : "ar-EG", format).format(date);
}

export function MessagesPage() {
  const { t, locale } = useI18n();
  const auth = useAuth();
  const signedIn = auth.status === "signedIn";
  const [me, setMe] = useState<string | null>(null);
  const [threads, setThreads] = useState<DmThread[] | null>(null);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [messages, setMessages] = useState<DmMessage[] | null>(null);
  const [draft, setDraft] = useState("");
  const [errorKey, setErrorKey] = useState<MessageKey | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [reportFor, setReportFor] = useState<string | null>(null);
  const [reason, setReason] = useState<(typeof REASONS)[number]>("abuse");
  const [details, setDetails] = useState("");
  const endRef = useRef<HTMLDivElement | null>(null);

  const loadAll = useCallback(async () => {
    try {
      setThreads(await loadThreads());
      const partner = wantedPartner();
      if (partner) {
        try {
          setActiveId(await openThread(partner));
          setThreads(await loadThreads());
        } catch {
          setErrorKey("social.dmNotFriends");
        }
      }
    } catch {
      setErrorKey("social.errGeneric");
    }
  }, []);

  useEffect(() => {
    if (!signedIn) return;
    void currentUserId().then(setMe).catch(() => setMe(null));
    void loadAll();
  }, [signedIn, loadAll]);

  useEffect(() => {
    if (!activeId) return;
    let cancelled = false;
    void loadMessages(activeId)
      .then(async (list) => {
        if (cancelled) return;
        setMessages(list);
        await markThreadRead(activeId);
        if (!cancelled) setThreads(await loadThreads());
      })
      .catch(() => { if (!cancelled) setErrorKey("social.dmNotFriends"); });
    return () => { cancelled = true; };
  }, [activeId]);

  // The open thread: an incoming message is appended as it lands, so neither side has to reload.
  useEffect(() => {
    if (!activeId) return;
    return subscribeToThread(activeId, (incoming) => {
      setMessages((current) => {
        if (!current) return current;
        if (current.some((message) => message.id === incoming.id)) return current;
        return [...current, incoming];
      });
      // Read first, then refresh the list: otherwise the list can show an unread badge for a message
      // the person is looking at right now.
      void markThreadRead(activeId)
        .then(() => loadThreads())
        .then(setThreads)
        .catch(() => null);
    });
  }, [activeId]);

  // The thread list: a new message anywhere moves the last line and the unread badge.
  useEffect(() => {
    if (!signedIn) return;
    return subscribeToThreads(() => {
      void loadThreads().then(setThreads).catch(() => null);
    });
  }, [signedIn]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "end" });
  }, [messages]);

  async function send() {
    const body = draft.trim();
    if (!body || !activeId) return;
    setBusy(true);
    setErrorKey(null);
    try {
      await sendMessage(activeId, body);
      setDraft("");
      setMessages(await loadMessages(activeId));
      setThreads(await loadThreads());
    } catch {
      setErrorKey("social.dmNotFriends");
    } finally {
      setBusy(false);
    }
  }

  async function hide(id: string) {
    try {
      await hideMessage(id);
      if (activeId) setMessages(await loadMessages(activeId));
      setNotice(t("social.dmHidden"));
    } catch {
      setErrorKey("social.errGeneric");
    }
  }

  async function report() {
    if (!reportFor) return;
    setBusy(true);
    try {
      await reportMessage(reportFor, t("social.dmReportLabel"), reason, details);
      setReportFor(null);
      setDetails("");
      setNotice(t("social.dmReported"));
    } catch {
      setErrorKey("social.errGeneric");
    } finally {
      setBusy(false);
    }
  }

  if (auth.status === "loading") {
    return (
      <section className="content-page">
        <PageHeading eyebrow={t("social.eyebrow")} title={t("social.dmTitle")} intro={t("social.dmIntro")} />
        <SessionSkeleton />
      </section>
    );
  }

  if (!signedIn) {
    return (
      <section className="content-page">
        <PageHeading eyebrow={t("social.eyebrow")} title={t("social.dmTitle")} intro={t("social.dmIntro")} />
        <p className="social-muted">{t("social.signInFirst")}</p>
        <Link className="secondary-button" to="/account">{t("nav.account")}</Link>
      </section>
    );
  }

  const active = threads?.find((thread) => thread.thread_id === activeId) ?? null;

  return (
    <section className="content-page dm-page">
      <PageHeading eyebrow={t("social.eyebrow")} title={t("social.dmTitle")} intro={t("social.dmIntro")} />
      {errorKey ? <p className="error-message" role="alert">{t(errorKey)}</p> : null}
      {notice ? <p className="social-ok" role="status">{notice}</p> : null}
      {threads === null ? <p className="social-muted" role="status">{t("social.loading")}</p> : null}

      {threads && threads.length === 0 && !activeId ? (
        <div className="social-empty">
          <strong>{t("social.dmEmpty")}</strong>
          <p>{t("social.dmEmptyBody")}</p>
          <Link className="secondary-button" to="/friends">{t("social.backToFriends")}</Link>
        </div>
      ) : null}

      {threads && threads.length > 0 ? (
        <ul className="dm-thread-list">
          {threads.map((thread) => (
            <li key={thread.thread_id}>
              <button
                type="button"
                className={`dm-thread ${thread.thread_id === activeId ? "is-active" : ""}`}
                onClick={() => { setActiveId(thread.thread_id); setMessages(null); }}
              >
                <span className="dm-avatar" aria-hidden="true">{(thread.other_name ?? "?").slice(0, 1)}</span>
                <span className="dm-thread-body">
                  <strong>{thread.other_name ?? t("social.unnamed")}</strong>
                  <small>{thread.last_body ?? ""}</small>
                </span>
                <span className="dm-thread-meta">
                  <small>{timeLabel(thread.last_at, locale)}</small>
                  {Number(thread.unread) > 0 ? <span className="dm-unread">{thread.unread}</span> : null}
                </span>
              </button>
            </li>
          ))}
        </ul>
      ) : null}

      {activeId ? (
        <div className="dm-conversation">
          <div className="dm-conversation-head">
            <strong>{active?.other_name ?? t("social.unnamed")}</strong>
            {active ? <Link className="text-button" to={`/players/${active.other_id}`}>{t("social.viewProfile")}</Link> : null}
          </div>
          <div className="dm-messages" aria-live="polite">
            {messages === null ? <p className="social-muted">{t("social.loading")}</p> : null}
            {messages?.length === 0 ? <p className="social-muted">{t("social.dmStart")}</p> : null}
            {messages?.map((message) => (
              <div key={message.id} className={`dm-bubble ${message.sender_id === me ? "is-mine" : "is-theirs"}`}>
                <p>{message.body}</p>
                <div className="dm-bubble-meta">
                  <small>{timeLabel(message.created_at, locale)}</small>
                  {message.sender_id === me ? null : (
                    <>
                      <button type="button" className="dm-mini" onClick={() => void hide(message.id)}>{t("social.dmHide")}</button>
                      <button type="button" className="dm-mini" onClick={() => setReportFor(message.id)}>{t("social.dmReport")}</button>
                    </>
                  )}
                </div>
              </div>
            ))}
            <div ref={endRef} />
          </div>

          {reportFor ? (
            <form className="dm-report" onSubmit={(event) => { event.preventDefault(); void report(); }}>
              <label className="field">
                <span>{t("social.reportReason")}</span>
                <select value={reason} onChange={(event) => setReason(event.target.value as (typeof REASONS)[number])}>
                  {REASONS.map((value) => (
                    <option key={value} value={value}>{t(`social.reason_${value}` as MessageKey)}</option>
                  ))}
                </select>
              </label>
              <label className="field">
                <span>{t("social.reportDetails")}</span>
                <textarea value={details} required maxLength={2000} rows={2} onChange={(event) => setDetails(event.target.value)} />
              </label>
              <div className="social-sheet-actions">
                <button type="button" className="secondary-button" onClick={() => setReportFor(null)}>{t("common.cancel")}</button>
                <button type="submit" className="primary-button" disabled={busy}>{t("social.reportSend")}</button>
              </div>
            </form>
          ) : null}

          <form className="dm-composer" onSubmit={(event) => { event.preventDefault(); void send(); }}>
            <textarea
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              maxLength={2000}
              rows={2}
              placeholder={t("social.dmPlaceholder")}
              aria-label={t("social.dmPlaceholder")}
            />
            <button type="submit" className="primary-button" disabled={busy || !draft.trim()}>{t("social.dmSend")}</button>
          </form>
        </div>
      ) : null}
    </section>
  );
}

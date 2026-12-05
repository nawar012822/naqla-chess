import { useI18n } from "../i18n/index.tsx";
import { Link } from "../lib/router.tsx";
import { PageHeading } from "../components/PageHeading.tsx";
import { ReportForm } from "../components/ReportForm.tsx";
import { LEGAL_UPDATED, legalDocs, licenseEntries } from "../content/legal.ts";
import { formatDate } from "../i18n/translate.ts";

type LegalKind = "privacy" | "terms" | "licenses";


export function LegalPage({ kind }: { kind: LegalKind }) {
  const { t, locale } = useI18n();
  const title = kind === "privacy" ? t("legal.privacy") : kind === "terms" ? t("legal.terms") : t("legal.licenses");
  const docs = legalDocs[locale];

  return (
    <section className="content-page legal-page">
      <PageHeading eyebrow={t("brand.name")} title={title} intro={t("legal.contact")} />
      {kind !== "licenses" && (
        <>
          <p className="legal-updated">{t("legal.updated")}: {formatDate(locale, new Date(LEGAL_UPDATED))}</p>
          <div className="legal-body">
            {docs[kind].map((section) => (
              <section key={section.heading}>
                <h2>{section.heading}</h2>
                {section.paragraphs.map((paragraph) => <p key={paragraph}>{paragraph}</p>)}
              </section>
            ))}
          </div>
        </>
      )}
      {kind === "privacy" && (
        <section className="report-block">
          <h2>{t("report.title")}</h2>
          <p>{t("report.intro")}</p>
          <ReportForm />
        </section>
      )}
      {kind === "licenses" && (
        <div className="legal-body">
          <p>{t("legal.licensesIntro")}</p>
          <ul className="license-list">
            {licenseEntries.map((entry) => (
              <li key={entry.name}>
                <strong>{entry.name}</strong>
                <span className="license-tag">{entry.license}</span>
                {entry.licenseCopy
                  ? <a href="/engine/COPYING.txt" target="_blank" rel="noreferrer">{t("legal.licenses")}</a>
                  : <a href={entry.url} target="_blank" rel="noreferrer">LICENSE</a>}
              </li>
            ))}
          </ul>
        </div>
      )}
      <nav className="legal-links">
        <Link to="/privacy">{t("legal.privacy")}</Link>
        <Link to="/terms">{t("legal.terms")}</Link>
        <Link to="/licenses">{t("legal.licenses")}</Link>
      </nav>
    </section>
  );
}

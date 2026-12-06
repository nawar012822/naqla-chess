import { useI18n } from "../i18n/index.tsx";
import { Link } from "../lib/router.tsx";
import { PageHeading } from "../components/PageHeading.tsx";
import { ABOUT_CONTACT, ABOUT_OPERATOR } from "../content/about.ts";
import "./about.css";

/**
 * Who we are: a short, plain page. It names who runs the project, what the site is, the one
 * thing it is not (affiliated with FIDE or a national federation), the limits it will not paper
 * over, and the single route for reaching it. Nothing here is filled in to look complete: a fact
 * the project does not have is left out, not invented.
 */
export function AboutPage() {
  const { t } = useI18n();
  const contact = ABOUT_CONTACT;

  return (
    <section className="content-page about-page">
      <PageHeading eyebrow={t("brand.name")} title={t("about.heading")} intro={t("about.intro")} />

      <div className="about-body">
        <section>
          <h2>{t("about.whoTitle")}</h2>
          <p>
            {ABOUT_OPERATOR.kind === "person"
              ? t("about.operatorPerson", { name: ABOUT_OPERATOR.name })
              : t("about.operatorIndependent")}
          </p>
        </section>

        <section>
          <h2>{t("about.whatTitle")}</h2>
          <p>{t("about.whatBody")}</p>
          <p>{t("about.whatEngine")}</p>
        </section>

        <section className="about-note">
          <h2>{t("about.independenceTitle")}</h2>
          <p>{t("about.independenceBody")}</p>
        </section>

        <section>
          <h2>{t("about.limitsTitle")}</h2>
          <ul className="about-limits">
            <li>{t("about.limitNoNumbers")}</li>
            <li>{t("about.limitNoHumanCoach")}</li>
          </ul>
        </section>

        <section>
          <h2>{t("about.contactTitle")}</h2>
          <div className="about-contact">
            {contact.kind === "email" ? (
              <p>
                {t("about.contactEmail", { address: contact.address })}{" "}
                <a href={`mailto:${contact.address}`} dir="ltr">{contact.address}</a>
              </p>
            ) : (
              <p>{t("about.contactNone")}</p>
            )}
            <p><Link to="/privacy">{t("about.contactReportLink")}</Link></p>
          </div>
        </section>
      </div>

      <nav className="about-links" aria-label={t("nav.main")}>
        <Link to="/privacy">{t("legal.privacy")}</Link>
        <Link to="/terms">{t("legal.terms")}</Link>
        <Link to="/licenses">{t("about.licensesLink")}</Link>
      </nav>
    </section>
  );
}

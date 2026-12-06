import Link from "next/link";
import { ComponentStudy } from "@/components/experience/ComponentStudy";
import { CategoryCards } from "@/components/experience/CategoryCards";
import { CaptureLinks } from "@/components/experience/CaptureLinks";
import { Icon } from "@/components/experience/Icon";
import { Catalogue } from "@/components/Catalogue";

export default function Home() {
  const live = process.env.NEXT_PUBLIC_PILOT_ONLY !== "1";
  return (
    <main id="main">
      <section className="hero discovery-hero">
        <div className="content hero-layout">
          <div className="hero-copy">
            <p className="kicker">
              <span className="signal" /> Heavy commercial vehicle parts
            </p>
            <h1>
              Find the Right Part.
              <br />
              <em>Connect with the Right Supplier.</em>
            </h1>
            <p className="intro">
              Search by part number, scan a label or browse the catalogue to
              find suppliers for Indian trucks and trailers.
            </p>
            {live && (
              <form className="home-part-search" action="/discover/">
                <label htmlFor="home-part-query">
                  Search published spare parts
                </label>
                <div className="dashboard-search-row">
                  <input
                    id="home-part-query"
                    type="search"
                    name="q"
                    maxLength={160}
                    placeholder="Part number or name"
                  />
                  <button className="button primary">
                    <Icon name="search" size={17} />
                    Find parts
                  </button>
                </div>
              </form>
            )}
            {live && <CaptureLinks />}
            <div className="actions hero-secondary">
              {live ? (
                <Link className="text-link" href="/suppliers/">
                  Browse verified suppliers →
                </Link>
              ) : (
                <Link className="button secondary" href="/pilot/demo/">
                  Request a Business Demo
                </Link>
              )}
            </div>
          </div>
          <ComponentStudy />
        </div>
      </section>
      <div className="industry">
        <div className="content industry-inner">
          <span>Industry focus</span>
          <strong>Heavy trucks</strong>
          <strong>Trailers</strong>
          <strong>Tippers</strong>
          <strong>Industrial components</strong>
        </div>
      </div>
      {live && <CategoryCards />}
      <div className="content sample-entry">
        <a className="text-link" href="#search">
          Explore sample parts
        </a>
        {live && (
          <Link className="text-link" href="/discover/">
            Open published catalogue
          </Link>
        )}
      </div>
      {live && (
        <section
          className="content epc3-guide"
          aria-labelledby="discovery-guide"
        >
          <p className="kicker">Explore the catalogue</p>
          <h2 id="discovery-guide">Find parts, assemblies and suppliers</h2>
          <div className="epc3-tools">
            <Link href="/discover/">Browse by manufacturer or category</Link>
            <Link href="/discover/">
              Find related 2D assemblies from a part
            </Link>
            <Link href="/suppliers/">Explore verified suppliers</Link>
            <Link href="/login/customer/">My purchasing workspace</Link>
          </div>
          <p>
            Assembly diagrams appear on eligible part pages when released for
            customer access.
          </p>
        </section>
      )}
      <Catalogue />
      <section id="workflow" className="workflow">
        <div className="content">
          <p className="kicker">How the pilot works</p>
          <h2>From a marking to a quotation</h2>
          <div className="steps">
            {[
              [
                "Discover a part",
                live
                  ? "Search a marking or confirm the text from a photo to find published candidates."
                  : "Try the sample catalogue in English, Bengali or Hindi.",
              ],
              [
                "Review the evidence",
                live
                  ? "Open the part page to check reviewed specifications, images and vehicle fitment when available."
                  : "See which markings and measurements to collect.",
              ],
              [
                "Compare supplier terms",
                live
                  ? "Check verified listings and request regional quotations through your workshop or fleet account."
                  : "Prepare a supplier enquiry for the pilot.",
              ],
            ].map(([title, body], i) => (
              <article key={title}>
                <span className="step-num">0{i + 1}</span>
                <h3>{title}</h3>
                <p>{body}</p>
              </article>
            ))}
          </div>
        </div>
      </section>
      <section className="content pilot-section">
        <p className="kicker">Pilot enquiries</p>
        <h2>Bring your business into the pilot</h2>
        <div className="programs">
          <article>
            <h3>Workshops &amp; fleets</h3>
            <p>
              Bring a hard-to-identify part or a repeat purchasing requirement
              to a business demo.
            </p>
            <Link href="/pilot/demo/">Request a Business Demo →</Link>
          </article>
          <article>
            <h3>Suppliers &amp; manufacturers</h3>
            <p>
              Propose an authorized catalogue for digitisation or register
              interest in responding to workshop RFQs.
            </p>
            <Link href="/pilot/supplier/">Join as a Supplier →</Link>
          </article>
        </div>
        <p className="templates">
          Catalogue collection templates{" "}
          <a href="/templates/catalogue.csv" download>
            CSV
          </a>{" "}
          <a href="/templates/catalogue.xlsx" download>
            Excel
          </a>
        </p>
        {live && (
          <nav className="management-nav" aria-label="Business portals">
            <Link href="/login/customer/">Customer sign-in</Link>
            <Link href="/login/supplier/">Supplier sign-in</Link>
            <Link href="/login/admin/">Super Admin sign-in</Link>
          </nav>
        )}
        <p className="tagline">
          Every Part. Every Machine. One Intelligence Network.
        </p>
      </section>
    </main>
  );
}

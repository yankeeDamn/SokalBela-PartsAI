import Link from "next/link";
import Image from "next/image";
import { Catalogue } from "@/components/Catalogue";

export default function Home() {
  const live = process.env.NEXT_PUBLIC_PILOT_ONLY !== "1";
  return (
    <main id="main" className="phase-m-home">
      <section className="hero">
        <div className="content hero-layout">
          <div className="hero-copy">
            <p className="kicker">
              <span className="signal" /> Heavy commercial vehicle parts
            </p>
            <h1>
              Find the Right Part.
              <br />
              <em>
                Connect with the
                <br className="wide-break" /> Right Supplier.
              </em>
            </h1>
            <p className="intro">
              Search Indian truck and trailer parts by number, or scan a label
              to find verified suppliers.
            </p>
            {live && (
              <form className="home-part-search" action="/discover/">
                <label htmlFor="home-part-query">
                  Search published spare parts
                </label>
                <div className="dashboard-search-row">
                  <input
                    id="home-part-query"
                    name="q"
                    maxLength={160}
                    placeholder="Part number, name or brand"
                  />
                  <button className="button primary">Find parts</button>
                </div>
              </form>
            )}
            <div className="actions home-discovery-actions">
              {live && (
                <Link
                  className="button secondary"
                  href="/discover/?camera=1#camera"
                >
                  Identify with a photo
                </Link>
              )}
              {live ? (
                <>
                  <Link
                    className="button secondary"
                    href="/discover/?camera=1#capture-barcode"
                  >
                    Read barcode
                  </Link>
                  <Link className="text-link" href="/suppliers/">
                    Browse verified suppliers →
                  </Link>
                </>
              ) : (
                <Link className="button secondary" href="/pilot/demo/">
                  Request a Business Demo
                </Link>
              )}
            </div>
            {live && (
              <p className="home-search-note">
                Photo and barcode search read markings. Confirm the extracted
                text and check the catalogue evidence before ordering.
              </p>
            )}
          </div>
          <figure className="plate home-component-study">
            <div className="plate-caption">
              <span>Component study</span>
              <span>Wheel end</span>
            </div>
            <Image
              src="/media/bearing.webp"
              alt="Original illustration of a tapered roller bearing showing the rollers and inner race"
              width={870}
              height={720}
              priority
              unoptimized
            />
            <figcaption>
              <span>Tapered roller bearing</span>
              <small>Illustrative model</small>
            </figcaption>
          </figure>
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
      {live && (
        <section
          className="content home-discovery pilot-section"
          aria-label="Live catalogue"
        >
          <p className="kicker">Published catalogue</p>
          <h2>Explore real parts and assemblies</h2>
          <p>
            Search published records, inspect related interactive 2D diagrams
            and check supplier-reported availability.
          </p>
          <div
            className="home-discovery-grid"
            style={{
              display: "grid",
              gridTemplateColumns:
                "repeat(auto-fit, minmax(min(100%, 220px), 1fr))",
              gap: 12,
              marginBlock: 20,
            }}
          >
            <article className="workspace-panel" style={{ margin: 0 }}>
              <p className="kicker">01 / DISCOVER</p>
              <h3>Open published catalogue</h3>
              <p>Search part numbers, names and manufacturers.</p>
              <Link
                className="button secondary"
                href="/discover/"
                style={{ marginTop: 12, minHeight: 44 }}
              >
                Open published catalogue
              </Link>
            </article>
            <article className="workspace-panel" style={{ margin: 0 }}>
              <p className="kicker">02 / IDENTIFY</p>
              <h3>Scan a marking</h3>
              <p>Use a photo, OCR or barcode to find candidates.</p>
              <Link
                className="button secondary"
                href="/discover/?camera=1#camera"
                style={{ marginTop: 12, minHeight: 44 }}
              >
                Scan a marking
              </Link>
            </article>
            <article className="workspace-panel" style={{ margin: 0 }}>
              <p className="kicker">03 / SOURCE</p>
              <h3>Explore suppliers</h3>
              <p>Check verified businesses and reported availability.</p>
              <Link
                className="button secondary"
                href="/suppliers/"
                style={{ marginTop: 12, minHeight: 44 }}
              >
                Explore suppliers
              </Link>
            </article>
          </div>
        </section>
      )}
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
      <div className="content sample-entry">
        <a className="text-link" href="#search">
          Explore sample parts
        </a>
        {live && (
          <span className="muted">Optional demonstration — not live stock</span>
        )}
      </div>
      <Catalogue />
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

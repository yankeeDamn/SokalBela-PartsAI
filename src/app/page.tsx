import Link from "next/link";
import Image from "next/image";
import { Catalogue } from "@/components/Catalogue";

export default function Home() {
  return (
    <main id="main">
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
              SokalBela Parts AI brings verified automotive data, intelligent
              parts discovery and smart procurement into one connected platform.
            </p>
            {process.env.NEXT_PUBLIC_PILOT_ONLY !== "1" && (
              <form className="home-part-search" action="/discover/">
                <label htmlFor="home-part-query">
                  Search verified spare parts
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
                <Link href="/suppliers/">Browse verified suppliers →</Link>
              </form>
            )}
            <div className="actions">
              <a className="button primary" href="#search">
                Search Spare Parts <span aria-hidden="true">→</span>
              </a>
              <Link className="button secondary" href="/pilot/demo/">
                Request a Business Demo
              </Link>
            </div>
          </div>
          <figure className="plate">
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
      <Catalogue />
      <section id="workflow" className="workflow">
        <div className="content">
          <p className="kicker">How the pilot works</p>
          <h2>From a marking to a quotation</h2>
          <div className="steps">
            {[
              [
                "Discover a part",
                "Try the sample catalogue in English, Bengali or Hindi. Original references stay visible, including leading zeros.",
              ],
              [
                "Review the evidence",
                "The planned workshop workflow checks identity, measurements and vehicle fitment separately before sourcing.",
              ],
              [
                "Compare supplier terms",
                "The planned RFQ workflow compares price, delivery and warranty. Buyers order and pay the supplier directly.",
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
        <p className="future">
          Future enterprise APIs will support scoped access to published
          catalogue data.
        </p>
        <p className="tagline">
          Every Part. Every Machine. One Intelligence Network.
        </p>
      </section>
    </main>
  );
}

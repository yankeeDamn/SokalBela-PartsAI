const industries = [
  "Indian heavy commercial vehicles",
  "Trailers and tippers",
  "Axles, hubs and bearings",
  "Brake and air systems",
  "Suspension components",
  "Hydraulics and fifth wheels",
];

const features = [
  [
    "Intelligent search",
    "Part number, name, vehicle and multilingual (English, Hindi, Bengali) search.",
  ],
  [
    "Verified data",
    "Identity, specifications and fitment are verified separately. Unverified data is never shown as verified.",
  ],
  [
    "Catalogue digitisation",
    "Import Excel and CSV catalogues with row-level validation and duplicate detection.",
  ],
  [
    "Quotation management",
    "Request quotes from eligible suppliers and compare total cost, delivery and warranty.",
  ],
];

const steps = [
  "Search or scan a part marking",
  "Review verified details",
  "Request quotations",
  "Compare and order direct from the supplier",
];

export default function Home() {
  return (
    <>
      <header className="flex items-center justify-between px-6 py-4 border-b border-muted/30">
        <span className="font-bold text-lg">SokalBela Parts AI</span>
        <nav aria-label="Primary" className="flex gap-4 text-sm">
          <a href="#search">Search</a>
          <a href="#features">Features</a>
          <a href="#how">How it works</a>
          <a href="#contact">Contact</a>
        </nav>
      </header>
      <main>
        <section className="px-6 py-20 max-w-5xl mx-auto">
          <p className="text-accent text-sm font-semibold">
            Every Part. Every Machine. One Intelligence Network.
          </p>
          <h1 className="mt-3 text-4xl md:text-5xl font-bold">
            Find the Right Part. Connect with the Right Supplier.
          </h1>
          <p className="mt-4 text-lg text-muted max-w-2xl">
            SokalBela Parts AI brings verified automotive data, intelligent
            parts discovery and smart procurement into one connected platform.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <a
              href="#search"
              className="rounded-md bg-accent px-5 py-3 font-semibold text-[#081525]"
            >
              Search Spare Parts
            </a>
            <a
              href="#contact"
              className="rounded-md border border-accent px-5 py-3 font-semibold"
            >
              Join as a Supplier
            </a>
            <a
              href="#contact"
              className="rounded-md border border-accent px-5 py-3 font-semibold"
            >
              Request a Business Demo
            </a>
          </div>
        </section>

        <section id="search" className="px-6 py-12 max-w-5xl mx-auto">
          <h2 className="text-2xl font-bold">Intelligent spare parts search</h2>
          <form role="search" className="mt-4 flex gap-2">
            <label htmlFor="q" className="sr-only">
              Part number, name or vehicle
            </label>
            <input
              id="q"
              name="q"
              placeholder="Part number, name or vehicle"
              className="flex-1 rounded-md border border-muted/50 bg-surface px-4 py-3"
            />
            <button
              type="submit"
              disabled
              aria-disabled="true"
              className="rounded-md bg-accent2 px-5 py-3 font-semibold text-white"
            >
              Search
            </button>
          </form>
          <p className="mt-2 text-sm text-muted">
            Search is not yet connected. No catalogue data is shown; any future
            sample data will be labelled as demonstration data.
          </p>
        </section>

        <section className="px-6 py-12 max-w-5xl mx-auto">
          <h2 className="text-2xl font-bold">Supported industries</h2>
          <ul className="mt-4 grid gap-3 sm:grid-cols-2 md:grid-cols-3">
            {industries.map((i) => (
              <li key={i} className="rounded-md bg-surface p-4">
                {i}
              </li>
            ))}
          </ul>
          <p className="mt-3 text-sm text-muted">
            Target catalogue coverage only; no manufacturer partnership or
            authorization is implied.
          </p>
        </section>

        <section id="features" className="px-6 py-12 max-w-5xl mx-auto">
          <h2 className="text-2xl font-bold">Product features</h2>
          <div className="mt-4 grid gap-4 md:grid-cols-2">
            {features.map(([t, d]) => (
              <article key={t} className="rounded-md bg-surface p-5">
                <h3 className="font-semibold">{t}</h3>
                <p className="mt-1 text-muted">{d}</p>
              </article>
            ))}
          </div>
        </section>

        <section id="how" className="px-6 py-12 max-w-5xl mx-auto">
          <h2 className="text-2xl font-bold">How the platform works</h2>
          <ol className="mt-4 list-decimal pl-6 space-y-1">
            {steps.map((s) => (
              <li key={s}>{s}</li>
            ))}
          </ol>
        </section>

        <section className="px-6 py-12 max-w-5xl mx-auto grid gap-4 md:grid-cols-2">
          <div className="rounded-md bg-surface p-5">
            <h2 className="text-xl font-bold">For workshops</h2>
            <p className="mt-1 text-muted">
              Identify parts faster and compare supplier quotations on a
              mobile-first interface.
            </p>
          </div>
          <div className="rounded-md bg-surface p-5">
            <h2 className="text-xl font-bold">For suppliers</h2>
            <p className="mt-1 text-muted">
              Receive relevant RFQs and manage listings, stock and prices
              separately from the global catalogue.
            </p>
          </div>
        </section>

        <section id="contact" className="px-6 py-12 max-w-5xl mx-auto">
          <h2 className="text-2xl font-bold">
            Business registration and pilot enquiry
          </h2>
          <p className="mt-2 text-muted">
            Enquiry form and contact details will be added once confirmed by the
            owner.
          </p>
        </section>
      </main>
      <footer className="px-6 py-6 text-sm text-muted border-t border-muted/30">
        © SokalBela Parts AI · Privacy Policy and Terms (to be published)
      </footer>
    </>
  );
}

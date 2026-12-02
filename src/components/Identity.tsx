import Link from "next/link";

export function Brand() {
  return (
    <Link href="/" aria-label="SokalBela Parts AI home" className="brand">
      <span className="mark" aria-hidden="true">
        S
      </span>
      <span>
        SokalBela <b>Parts AI</b>
      </span>
    </Link>
  );
}
export function Header() {
  return (
    <header className="masthead">
      <div className="nav-wrap">
        <Brand />
        <nav aria-label="Main navigation">
          <Link href="/#search">Catalogue</Link>
          <Link href="/#workflow">How it works</Link>
          {process.env.NEXT_PUBLIC_PILOT_ONLY !== "1" && (
            <>
              <Link href="/discover/">Published parts</Link>
              <Link href="/workspace/">Workspace</Link>
            </>
          )}
        </nav>
        <Link className="supplier-link" href="/pilot/supplier/">
          Join as a Supplier <span aria-hidden="true">↗</span>
        </Link>
      </div>
    </header>
  );
}
export function Footer() {
  return (
    <footer>
      <div className="content foot">
        <Brand />
        <nav aria-label="Footer">
          <Link href="/pilot/demo/">Contact</Link>
          <Link href="/privacy/">Privacy</Link>
          <Link href="/terms/">Terms</Link>
        </nav>
      </div>
    </footer>
  );
}

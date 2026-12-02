export const metadata = { title: "Pilot privacy notice" };
export default function Privacy() {
  return (
    <main id="main" className="content document">
      <p className="kicker">Public pilot</p>
      <h1>Privacy notice</h1>
      <p>
        The sample catalogue and enquiry brief run on your device. When you
        register for a workspace, the server stores account details,
        organization membership, session records and the business records you
        submit. Workspace authentication uses a session cookie.
      </p>
      <h2>Sharing a brief</h2>
      <p>
        A downloaded file stays on your device. If you open an email draft, your
        email provider handles the draft and any message you choose to send.
        Include only business contact details you are authorized to share.
      </p>
      <h2>Site requests</h2>
      <p>
        Your browser requests pages and assets from the host. The hosting
        operator may receive connection information in its access logs. The
        application has no analytics or advertising scripts.
      </p>
    </main>
  );
}

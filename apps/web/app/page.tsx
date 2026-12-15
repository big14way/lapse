/** Placeholder until the interface is built: the API under /api is what works today. */
export default function Home() {
  return (
    <main style={{ fontFamily: "system-ui", maxWidth: 640, margin: "80px auto", padding: "0 24px" }}>
      <h1>Lapse</h1>
      <p>
        See every app that can still spend your Stellar tokens, and switch them off with one signature.
      </p>
      <p>
        The interface is being built. The reader already answers at{" "}
        <code>/api/allowances?address=G…&amp;network=mainnet</code>.
      </p>
    </main>
  );
}

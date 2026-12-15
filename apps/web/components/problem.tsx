import { CENSUS, n } from "@/lib/census";
import { Photo } from "./photo";
import { Eyebrow, Reveal } from "./ui";

function Card({
  slot,
  alt,
  label,
  title,
  body,
  children,
}: {
  slot: string;
  alt: string;
  label: string;
  title: string;
  body: string;
  children: React.ReactNode;
}) {
  return (
    <Reveal className="rounded-[28px] bg-white p-2.5">
      <div className="relative flex h-[400px] items-center justify-center overflow-hidden rounded-[20px] bg-ink p-7">
        <Photo slot={slot} alt={alt} grayscale />
        <div
          aria-hidden
          className="absolute inset-0"
          style={{ background: "linear-gradient(rgba(14,15,26,0.25) 0%, rgba(14,15,26,0.7) 100%)" }}
        />
        <div className="relative w-full max-w-[380px]">{children}</div>
      </div>
      <div className="flex flex-col gap-2.5 px-[22px] pb-[22px] pt-6">
        <p className="t-eyebrow !normal-case !tracking-normal">{label}</p>
        <h3 className="t-h3">{title}</h3>
        <p className="t-body">{body}</p>
      </div>
    </Reveal>
  );
}

const floating = "card-shadow flex items-center gap-2.5 rounded-[14px] bg-white px-3.5 py-3";

export function Problem() {
  const c = CENSUS;
  return (
    <section className="bg-canvas px-6 py-28">
      <div className="mx-auto flex max-w-[1200px] flex-col gap-12 lg:flex-row lg:gap-20">
        <div className="flex flex-col gap-5 self-start lg:sticky lg:top-[140px] lg:w-[500px]">
          <Eyebrow>002 — The problem</Eyebrow>
          <h2 className="t-title">
            {n(c.approvals)} approvals in a week. {n(c.revocations)} closed one.
          </h2>
          <p className="t-lead">
            Apps ask for an allowance so they can move your tokens later. Almost nobody goes back to
            take it away, because nothing shows that it is still there.
          </p>
          <p className="t-mono text-violet">
            Counted on Mainnet, ledgers {n(c.fromLedger)} to {n(c.toLedger)}.
          </p>
        </div>

        <div className="flex flex-1 flex-col gap-6">
          <Card
            slot="problem-granted"
            alt="A control desk with switches and small screens"
            label="01 — GRANTED"
            title="An app asks once and keeps the permission"
            body="A swap, a vault or a checkout asks you to approve an amount and an expiry. You stop using the app. The approval keeps running until its last ledger."
          >
            <div className="flex flex-col items-center gap-2">
              <span className="rounded-full bg-ink px-3.5 py-2 font-mono text-[12px] font-medium text-white">
                + {n(c.openAllowances - c.topSpenders.reduce((sum, s) => sum + s.allowances, 0))} more open
                right now
              </span>
              {c.topSpenders.map((spender, i) => (
                <div
                  key={spender.id}
                  className={floating}
                  style={{ width: `${100 - i * 8}%`, opacity: 1 - i * 0.07 }}
                >
                  <span
                    className="size-2 shrink-0 rounded-full"
                    style={{ background: spender.upgradeable ? "var(--red)" : "var(--amber)" }}
                  />
                  <span className="flex-1 truncate text-[14px] font-medium leading-[1.2]">
                    {n(spender.allowances)} open to {spender.short}
                  </span>
                  <span className="font-mono text-[11px] font-medium text-muted">
                    {spender.upgradeable ? "CAN CHANGE" : "FIXED"}
                  </span>
                </div>
              ))}
            </div>
          </Card>

          <Card
            slot="problem-unseen"
            alt="An aisle between tall racks in a server hall"
            label="02 — UNSEEN"
            title="The entry is not in your account"
            body="An allowance lives in a temporary ledger entry inside the token contract, keyed by you and the spender. To see it, you have to know which spender to ask about."
          >
            <div className="flex flex-col items-center">
              {["your account", "approve()", "spender contract", "transfer_from()"].map((step, i, all) => (
                <div key={step} className="flex flex-col items-center">
                  <span
                    className={`rounded-full px-4 py-2 font-mono text-[12px] font-medium ${
                      i === all.length - 1 ? "bg-lime text-ink" : "bg-white text-ink"
                    }`}
                  >
                    {step}
                  </span>
                  {i < all.length - 1 ? <span className="h-4 w-px bg-white/50" /> : null}
                </div>
              ))}
              <p className="mt-4 font-mono text-[12px] text-white/60">
                1 approval · no further signature · up to 180 days
              </p>
            </div>
          </Card>

          <Card
            slot="problem-closed"
            alt="A hand writing on a tablet in low light"
            label="03 — CLOSED"
            title="One signature sets them to zero"
            body="Lapse reads the candidates from the ledger, lists what is open and builds one call that closes everything you tick. It closes all of them or none."
          >
            <div className="card-shadow flex flex-col gap-3 rounded-2xl bg-white p-4">
              <div className="flex items-center gap-2">
                <span className="flex-1 text-[14px] font-medium leading-[1.2]">
                  revoke · 6 allowances
                </span>
                <span className="pill bg-[#e6f6ee] text-good">Success</span>
              </div>
              <span className="pill w-fit bg-lime text-[12px] text-ink">6 of 6 closed in one transaction</span>
              <p className="font-mono text-[12px] text-muted">Testnet · e0ff4958…b592 · 1 signature</p>
            </div>
          </Card>
        </div>
      </div>
    </section>
  );
}

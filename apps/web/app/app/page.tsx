import type { Metadata } from "next";
import { Suspense } from "react";
import { Console } from "@/components/app/console";

export const metadata: Metadata = {
  title: "Check an address · Lapse",
  description: "Paste a Stellar address to see every open token allowance, and close the ones you choose.",
};

// Rendered per request, so the address and network in the link are in the
// first HTML and the page is usable before its script has loaded.
export const dynamic = "force-dynamic";

export default function AppPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-canvas" />}>
      <Console />
    </Suspense>
  );
}

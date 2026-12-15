import { Bento } from "@/components/bento";
import { FinalCta, Footer } from "@/components/closing";
import { Facts } from "@/components/facts";
import { Faq } from "@/components/faq";
import { Hero } from "@/components/hero";
import { Manifesto } from "@/components/manifesto";
import { Nav } from "@/components/nav";
import { Notes } from "@/components/notes";
import { Problem } from "@/components/problem";
import { Proof } from "@/components/proof";
import { Steps } from "@/components/steps";
import { TokenStrip } from "@/components/strip";

/** The landing page: the reference's sections, in its order, with Lapse's content. */
export default function Home() {
  return (
    <>
      <Nav />
      <main>
        <Hero />
        <TokenStrip />
        <Manifesto />
        <Problem />
        <Facts />
        <Steps />
        <Bento />
        <Proof />
        <Notes />
        <Faq />
        <FinalCta />
      </main>
      <Footer />
    </>
  );
}

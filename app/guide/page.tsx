import type { Metadata } from "next";
import GuideView from "@/components/GuideView";

export const metadata: Metadata = {
  title: "Mwongozo wa Sema — Picture guide",
  description: "Simple steps with pictures and a listen button, from Sema AI.",
  robots: { index: false },
};

export default function GuidePage() {
  return <GuideView />;
}

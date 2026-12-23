import type { Metadata } from "next";
import { JoinScreen } from "@/components/roll/join-screen";

export const metadata: Metadata = {
  title: "Join a roll",
  description: "Someone shared a roll with you on Pitik.",
  // The code in the address is the invitation. It has no business in an index.
  robots: { index: false },
};

export default async function Page({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  return <JoinScreen code={code.toUpperCase()} />;
}

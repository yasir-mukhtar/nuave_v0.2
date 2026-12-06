import type { Metadata } from "next";
import ReviewCardView from "./ReviewCardView";

/** Spec 032 R-09: the founder's review card for one test order. Nothing
 * about the order is shown until the test code is checked by the server;
 * search engines are told to stay away. */
export const metadata: Metadata = {
  title: "Tinjau pesanan uji | Nuave",
  robots: { index: false, follow: false },
};

export default async function ReviewPage({
  params,
}: {
  params: Promise<{ nomor: string }>;
}) {
  const { nomor } = await params;
  return <ReviewCardView orderNumber={nomor} />;
}

import type { Metadata } from "next";
import ClinicLanding from "@/components/landing/ClinicLanding";

export const metadata: Metadata = {
  title: "Nuave · Cek klinik Anda di ChatGPT dan Google AI Overview",
  description:
    "Cari tahu apakah ChatGPT dan Google AI Overview menyebut klinik Anda, dan apa yang perlu dibenahi.",
};

export default function Home() {
  return <ClinicLanding />;
}

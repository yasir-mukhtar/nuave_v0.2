import type { Metadata } from "next";
import type { ReactNode } from "react";
import Link from "next/link";
import LandingNav from "@/components/LandingNav";
import Footer from "@/components/Footer";
import { SUPPORT_EMAIL, SUPPORT_REPLY } from "@/lib/legal";
import { AUDIT_SOURCES_TEXT, DELIVERY_PROMISE } from "@/lib/orders/promise";

export const metadata: Metadata = {
  title: "Pertanyaan yang Sering Diajukan | Nuave",
  description:
    "Jawaban singkat untuk pemilik klinik tentang cara muncul di ChatGPT dan Google AI Overview, apa yang diperiksa, harga, waktu laporan, dan pengembalian dana.",
};

function FaqSection({
  question,
  children,
}: {
  question: string;
  children: ReactNode;
}) {
  return (
    <section className="mb-10">
      <h2 className="type-heading-sm m-0 mb-3 text-[#111827]">{question}</h2>
      {children}
    </section>
  );
}

export default function FaqPage() {
  return (
    <div className="min-h-screen bg-white">
      <LandingNav />
      <main className="type-copy mx-auto max-w-[760px] px-8 pt-[150px] pb-[120px] text-[#374151] [&_a]:text-[var(--lp-purple)] [&_a]:underline [&_a]:underline-offset-[3px] [&_li]:mb-2 [&_p]:mb-4 [&_ul]:mb-4 [&_ul]:list-disc [&_ul]:pl-5">
        <h1 className="type-heading-xl m-0 mb-2 text-[#111827]">
          Yang sering ditanyakan
        </h1>

        <FaqSection question="Bagaimana caranya agar klinik saya muncul di jawaban AI?">
          <p>
            Tidak ada yang bisa menjaminnya karena ChatGPT dan Google memilih
            sendiri sumber jawabannya. Namun, peluangnya bisa diperbesar dengan
            beberapa langkah berikut:
          </p>
          <ul>
            <li>
              menjelaskan setiap layanan di website dalam bentuk teks, lengkap
              dengan harga, dokter, dan jadwalnya
            </li>
            <li>
              melengkapi profil Google Maps klinik dan membalas ulasan pasien
            </li>
            <li>mengajak pasien sungguhan memberi ulasan yang jujur</li>
            <li>
              memastikan nama, alamat, dan jam praktik sama di semua tempat,
              termasuk di direktori kesehatan yang dikutip AI
            </li>
          </ul>
          <p>
            Nuave memeriksa jawaban ChatGPT dan Google AI Overview untuk klinik
            Anda, lalu memberi saran tindakan yang paling relevan. Setiap saran
            disertai alasannya dan diurutkan dari yang paling penting. Dengan
            begitu, Anda tahu mana yang perlu dikerjakan lebih dulu untuk
            memperbesar peluang klinik Anda disebut AI.
          </p>
        </FaqSection>

        <FaqSection question="Apa bedanya dengan SEO?">
          <p>
            Tujuannya mirip, yaitu agar klinik Anda mudah ditemukan, tetapi
            tempatnya berbeda. SEO mengurus posisi website di hasil pencarian
            Google. Nuave melihat apakah {AUDIT_SOURCES_TEXT} menyebut klinik
            Anda, dan dari sumber mana jawabannya diambil. Keduanya tidak saling
            menggantikan.
          </p>
        </FaqSection>

        <FaqSection question="Bisakah saya bertanya sendiri saja ke ChatGPT?">
          <p>
            Bisa, dan itu awal yang baik. Bedanya, Anda hanya melihat satu
            jawaban dari akun Anda sendiri. Nuave menyusun sepuluh pertanyaan
            dari data pencarian Google, lalu mengajukannya ke{" "}
            {AUDIT_SOURCES_TEXT}. Pertanyaan tentang memilih klinik menyebut
            kota Anda. Semua jawaban dicatat bersama sumbernya dan klinik lain
            yang disebut, lalu disusun menjadi saran perbaikan.
          </p>
        </FaqSection>

        <FaqSection question="AI apa saja yang diperiksa?">
          <p>
            {AUDIT_SOURCES_TEXT}, dengan sepuluh pertanyaan yang sama persis.
            Google sering tidak menampilkan AI Overview untuk pencarian lokal.
            Laporan mencatat seberapa sering AI Overview tidak muncul, dan itu
            dihitung sebagai temuan, bukan pemeriksaan yang gagal.
          </p>
        </FaqSection>

        <FaqSection question="Dari mana Nuave mendapat pertanyaannya?">
          <p>
            Dari data pencarian Google untuk jenis klinik dan kota Anda. Setiap
            pertanyaan diberi label asalnya. Jika datanya tidak cukup,
            pertanyaan disusun dari profil klinik Anda dan diberi label Disusun
            dari profil bisnis.
          </p>
          <p>
            Sebelum audit dimulai, Anda bisa membaca dan mengubah kesepuluh
            pertanyaan itu. Setelah Anda setuju, pertanyaannya dikunci.
          </p>
        </FaqSection>

        <FaqSection question="Apa saja yang saya dapat?">
          <ul>
            <li>
              seberapa sering klinik Anda disebut ChatGPT dan Google AI Overview
            </li>
            <li>jawaban kedua AI untuk setiap pertanyaan</li>
            <li>klinik lain yang disebut dan sumber yang dikutip AI</li>
            <li>saran perbaikan yang bisa Anda kerjakan</li>
            <li>laporan di web, dengan tombol Download PDF</li>
          </ul>
        </FaqSection>

        <FaqSection question="Bagian mana yang gratis?">
          <p>
            Yang gratis hanya langkah pertama. Nuave mencari klinik Anda, lalu
            Anda memastikan bahwa yang ditemukan memang klinik Anda. Di langkah
            ini belum ada hasil AI.
          </p>
          <p>
            Audit lengkapnya Rp249.000, sekali bayar. Tidak ada langganan dan
            tidak ada biaya tambahan saat checkout. Pembayaran bisa lewat QRIS,
            transfer bank, GoPay, atau DANA.
          </p>
        </FaqSection>

        <FaqSection question="Berapa lama sampai laporannya jadi?">
          <p>{DELIVERY_PROMISE}</p>
          <p>
            Audit dimulai saat Anda menyetujui sepuluh pertanyaan, dan setelah
            itu Anda boleh menutup halaman. Link laporan dikirim ke email
            pesanan dan berlaku 12 bulan.
          </p>
          <p>
            Langkah gratisnya, yaitu mencari klinik Anda, biasanya selesai dalam
            beberapa detik. Setelah membayar, lanjutkan di browser yang sama.
            Jika pertanyaan belum Anda setujui dalam 7 hari, pesanan berakhir
            dan uang Anda kembali penuh.
          </p>
        </FaqSection>

        <FaqSection question="Jawaban AI bisa berubah-ubah. Apa laporannya tetap berguna?">
          <p>
            Tetap berguna, asal dibaca sebagai potret pada satu waktu. Jawaban
            AI memang bisa berbeda menurut waktu, akun, dan lokasi. Karena itu,
            laporan mencatat jawaban, lengkap dengan tanggal dan sumbernya.
            Untuk melihat perubahannya, kami sarankan cek ulang sebagai pesanan
            baru setelah 6 sampai 8 minggu.
          </p>
          <p>
            Laporan juga bukan peringkat atau jaminan. Nuave tidak menjamin
            klinik Anda akan disebut, atau pasien dan penjualan akan naik.
          </p>
        </FaqSection>

        <FaqSection question="Klinik saya punya beberapa cabang. Bagaimana auditnya?">
          <p>
            Satu audit untuk satu kota. Anda bisa memilih kota utama klinik,
            kota salah satu cabang, atau seluruh Indonesia. Pilihan itu Anda
            tentukan setelah membayar. Untuk kota lain, pesan audit terpisah.
          </p>
        </FaqSection>

        <FaqSection question="Bagaimana dengan aturan iklan kesehatan?">
          <p>
            Laporan Nuave dibuat untuk keperluan internal klinik, bukan untuk
            iklan. Sarannya biasanya menyangkut informasi dasar, seperti jadwal,
            layanan, dan lokasi. Jika ingin memakainya untuk promosi, pastikan
            dulu isinya sesuai dengan aturan iklan kesehatan yang berlaku.
          </p>
        </FaqSection>

        <FaqSection question="Data apa saja yang perlu saya isi?">
          <p>
            Cukup website atau Instagram klinik, data klinik yang sudah publik,
            dan email untuk menerima laporan. Jangan mengisi data pasien, rekam
            medis, atau kata sandi. Baca{" "}
            <Link href="/privacy">Kebijakan privasi dan data</Link>.
          </p>
        </FaqSection>

        <FaqSection question="Kalau ada masalah, bagaimana?">
          <p>
            Pemeriksaan yang gagal ditandai Tidak dapat diuji, dengan tautan
            Minta bantuan. Itu bukan berarti hasilnya buruk. Tim kami akan
            membantu memeriksa ulang. Jika tetap tidak bisa, Anda mendapat
            pengembalian dana sebagian sebesar Rp12.450 untuk setiap pemeriksaan
            yang gagal. Jika audit tidak bisa selesai, atau laporan belum siap
            24 jam setelah audit dimulai, uang Anda kembali penuh.
          </p>
          <p>
            Salah ketik email saat memesan? Kirim bukti pembayaran atau nomor
            transaksi Midtrans ke{" "}
            <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>, dan kami
            akan membantu.
          </p>
          <p>
            Untuk hal lain, balas email laporan Anda atau tulis ke{" "}
            <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>. Kami
            membalas dalam {SUPPORT_REPLY}. Rinciannya ada di{" "}
            <Link href="/terms">Syarat dan ketentuan</Link>.
          </p>
        </FaqSection>
      </main>
      <Footer />
    </div>
  );
}

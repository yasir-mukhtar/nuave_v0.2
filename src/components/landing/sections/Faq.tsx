"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { SUPPORT_EMAIL, SUPPORT_REPLY } from "@/lib/legal";
import { AUDIT_SOURCES_TEXT, DELIVERY_PROMISE } from "@/lib/orders/promise";
import { cn } from "@/lib/utils";
import shell from "../landing.module.css";
import styles from "./Faq.module.css";

/**
 * The approved answers of `docs/content/website/FAQ.md`, in its order,
 * without the two questions only `/faq` asks ("Apa saja yang saya dapat?",
 * "Data apa saja yang perlu saya isi?"). Shared facts come from the same
 * constants `/faq` uses, so the two pages cannot drift apart.
 */
export const LANDING_FAQ: { question: string; answer: ReactNode }[] = [
  {
    question: "Bagaimana caranya agar klinik saya muncul di jawaban AI?",
    answer: (
      <>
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
      </>
    ),
  },
  {
    question: "Apa bedanya dengan SEO?",
    answer: (
      <p>
        Tujuannya mirip, yaitu agar klinik Anda mudah ditemukan, tetapi
        tempatnya berbeda. SEO mengurus posisi website di hasil pencarian
        Google. Nuave melihat apakah {AUDIT_SOURCES_TEXT} menyebut klinik Anda,
        dan dari sumber mana jawabannya diambil. Keduanya tidak saling
        menggantikan.
      </p>
    ),
  },
  {
    question: "Bisakah saya bertanya sendiri saja ke ChatGPT?",
    answer: (
      <p>
        Bisa, dan itu awal yang baik. Bedanya, Anda hanya melihat satu jawaban
        dari akun Anda sendiri. Nuave menyusun sepuluh pertanyaan dari data
        pencarian Google, lalu mengajukannya ke {AUDIT_SOURCES_TEXT}. Pertanyaan
        tentang memilih klinik menyebut kota Anda. Semua jawaban dicatat bersama
        sumbernya dan klinik lain yang disebut, lalu disusun menjadi saran
        perbaikan.
      </p>
    ),
  },
  {
    question: "AI apa saja yang diperiksa?",
    answer: (
      <p>
        {AUDIT_SOURCES_TEXT}, dengan sepuluh pertanyaan yang sama persis. Google
        sering tidak menampilkan AI Overview untuk pencarian lokal. Laporan
        mencatat seberapa sering AI Overview tidak muncul, dan itu dihitung
        sebagai temuan, bukan pemeriksaan yang gagal.
      </p>
    ),
  },
  {
    question: "Dari mana Nuave mendapat pertanyaannya?",
    answer: (
      <>
        <p>
          Dari data pencarian Google untuk jenis klinik dan kota Anda. Setiap
          pertanyaan diberi label asalnya. Jika datanya tidak cukup, pertanyaan
          disusun dari profil klinik Anda dan diberi label Disusun dari profil
          bisnis.
        </p>
        <p>
          Sebelum audit dimulai, Anda bisa membaca dan mengubah kesepuluh
          pertanyaan itu. Setelah Anda setuju, pertanyaannya dikunci.
        </p>
      </>
    ),
  },
  {
    question: "Bagian mana yang gratis?",
    answer: (
      <>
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
      </>
    ),
  },
  {
    question: "Berapa lama sampai laporannya jadi?",
    answer: (
      <>
        <p>{DELIVERY_PROMISE}</p>
        <p>
          Audit dimulai saat Anda menyetujui sepuluh pertanyaan, dan setelah itu
          Anda boleh menutup halaman. Link laporan dikirim ke email pesanan dan
          berlaku 12 bulan.
        </p>
        <p>
          Langkah gratisnya, yaitu mencari klinik Anda, biasanya selesai dalam
          beberapa detik. Setelah membayar, lanjutkan di browser yang sama. Jika
          pertanyaan belum Anda setujui dalam 7 hari, pesanan berakhir dan uang
          Anda kembali penuh.
        </p>
      </>
    ),
  },
  {
    question: "Jawaban AI bisa berubah-ubah. Apa laporannya tetap berguna?",
    answer: (
      <>
        <p>
          Tetap berguna, asal dibaca sebagai potret pada satu waktu. Jawaban AI
          memang bisa berbeda menurut waktu, akun, dan lokasi. Karena itu,
          laporan mencatat jawaban, lengkap dengan tanggal dan sumbernya. Untuk
          melihat perubahannya, kami sarankan cek ulang sebagai pesanan baru
          setelah 6 sampai 8 minggu.
        </p>
        <p>
          Laporan juga bukan peringkat atau jaminan. Nuave tidak menjamin klinik
          Anda akan disebut, atau pasien dan penjualan akan naik.
        </p>
      </>
    ),
  },
  {
    question: "Klinik saya punya beberapa cabang. Bagaimana auditnya?",
    answer: (
      <p>
        Satu audit untuk satu kota. Anda bisa memilih kota utama klinik, kota
        salah satu cabang, atau seluruh Indonesia. Pilihan itu Anda tentukan
        setelah membayar. Untuk kota lain, pesan audit terpisah.
      </p>
    ),
  },
  {
    question: "Bagaimana dengan aturan iklan kesehatan?",
    answer: (
      <p>
        Laporan Nuave dibuat untuk keperluan internal klinik, bukan untuk iklan.
        Sarannya biasanya menyangkut informasi dasar, seperti jadwal, layanan,
        dan lokasi. Jika ingin memakainya untuk promosi, pastikan dulu isinya
        sesuai dengan aturan iklan kesehatan yang berlaku.
      </p>
    ),
  },
  {
    question: "Kalau ada masalah, bagaimana?",
    answer: (
      <>
        <p>
          Pemeriksaan yang gagal ditandai Tidak dapat diuji, dengan tautan Minta
          bantuan. Itu bukan berarti hasilnya buruk. Tim kami akan membantu
          memeriksa ulang. Jika tetap tidak bisa, Anda mendapat pengembalian
          dana sebagian sebesar Rp12.450 untuk setiap pemeriksaan yang gagal.
          Jika audit tidak bisa selesai, atau laporan belum siap 24 jam setelah
          audit dimulai, uang Anda kembali penuh.
        </p>
        <p>
          Salah ketik email saat memesan? Kirim bukti pembayaran atau nomor
          transaksi Midtrans ke{" "}
          <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>, dan kami akan
          membantu.
        </p>
        <p>
          Untuk hal lain, balas email laporan Anda atau tulis ke{" "}
          <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>. Kami membalas
          dalam {SUPPORT_REPLY}. Rinciannya ada di{" "}
          <Link href="/terms">Syarat dan ketentuan</Link>.
        </p>
      </>
    ),
  },
];

function PlusMinus() {
  return (
    <span className={styles.mark} aria-hidden="true">
      <span className={styles.barH} />
      <span className={styles.barV} />
    </span>
  );
}

/** S8: the approved FAQ. The first answer is open; one at a time; every
 * answer is in the page (found by the browser's find even while closed). */
export function Faq() {
  return (
    <section id="faq" className={shell.section} aria-labelledby="s8-title">
      <div className={shell.container}>
        <header className={shell.head}>
          <h2 id="s8-title" className={cn("type-heading-xl", shell.h2)}>
            Yang sering ditanyakan
          </h2>
        </header>
        {/* Without JavaScript every answer shows (Spec 020, failure and
            recovery). Tailwind's base layer hides [hidden] with !important,
            and a layered !important beats an unlayered one, so this rule
            joins that layer and wins on specificity. */}
        <noscript>
          <style>{`@layer base { [data-landing-faq] [hidden] { display: block !important; } }`}</style>
        </noscript>
        <Accordion
          className={styles.list}
          defaultValue={["q1"]}
          hiddenUntilFound
          data-landing-faq
        >
          {LANDING_FAQ.map(({ question, answer }, index) => (
            <AccordionItem
              key={question}
              value={`q${index + 1}`}
              className={styles.item}
            >
              <AccordionTrigger
                className={styles.trigger}
                indicator={<PlusMinus />}
              >
                {question}
              </AccordionTrigger>
              <AccordionContent className={styles.answer}>
                {answer}
              </AccordionContent>
            </AccordionItem>
          ))}
        </Accordion>
      </div>
    </section>
  );
}

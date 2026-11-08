import { IconCheck } from "@tabler/icons-react";
import { HeroDemo } from "./HeroDemo";
import { HERO_INPUT_ID, HERO_SECTION_ID } from "./landing-scroll";
import { ResumeBanner } from "./ResumeBanner";
import { SourceForm } from "./SourceForm";
import styles from "./Hero.module.css";

const TICKS = [
  "10 pertanyaan dari topik yang paling banyak dicari di Google",
  "ChatGPT dan Google AI Overview",
  "Laporan siap dalam 30 menit",
];

/** S1: the promise, the website form and the AI-answer picture. */
export function Hero() {
  return (
    <section
      id={HERO_SECTION_ID}
      className={styles.hero}
      aria-labelledby="hero-title"
      data-hero
    >
      <span className={styles.wash} aria-hidden="true" />
      <div className={styles.inner}>
        <div className={styles.copy}>
          <ResumeBanner className={styles.resume} />
          <h1 id="hero-title" className={`type-display ${styles.title}`}>
            <span>Pasien sekarang</span> <span>tanya AI dulu</span>{" "}
            <span>sebelum pilih klinik</span>
          </h1>
          <p className={styles.lede}>
            Cari tahu apakah ChatGPT dan Google&nbsp;AI&nbsp;Overview menyebut
            klinik Anda, dan apa yang perlu dibenahi.
          </p>
          <SourceForm inputId={HERO_INPUT_ID} className={styles.form} />
          <p className={styles.micro}>
            Nuave mencari klinik Anda dulu, <b>gratis</b>.<br />
            Hasil AI ada di audit Rp249.000.
          </p>
          <ul className={styles.ticks}>
            {TICKS.map((tick) => (
              <li key={tick}>
                <span className={styles.tick} aria-hidden="true">
                  <IconCheck size={12} stroke={2.5} />
                </span>
                {tick}
              </li>
            ))}
          </ul>
        </div>
        <HeroDemo className={styles.demo} />
      </div>
      <span className={styles.fade} aria-hidden="true" />
    </section>
  );
}

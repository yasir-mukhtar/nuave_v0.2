import {
  IconArrowUp,
  IconEdit,
  IconPlus,
  IconSearch,
} from "@tabler/icons-react";
import { cn } from "@/lib/utils";
import shell from "../landing.module.css";
import styles from "./AnswerCompare.module.css";

const QUERY = "rekomendasi klinik kecantikan bekas jerawat jakarta selatan";

function Clinics({ items }: { items: [string, string][] }) {
  return (
    <ul className={styles.list}>
      {items.map(([name, why]) => (
        <li key={name} className={styles.item}>
          <span className={styles.bullet} aria-hidden="true">
            •
          </span>
          <span>
            <b>{name}:</b> {why}
          </span>
        </li>
      ))}
    </ul>
  );
}

/** ChatGPT's mark (OpenAI's blossom), where ChatGPT shows it at the top left. */
function ChatGptMark({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      xmlns="http://www.w3.org/2000/svg"
      fill="currentColor"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M22.2819 9.8211a5.9847 5.9847 0 0 0-.5157-4.9108 6.0462 6.0462 0 0 0-6.5098-2.9A6.0651 6.0651 0 0 0 4.9807 4.1818a5.9847 5.9847 0 0 0-3.9977 2.9 6.0462 6.0462 0 0 0 .7427 7.0966 5.98 5.98 0 0 0 .511 4.9107 6.051 6.051 0 0 0 6.5146 2.9001A5.9847 5.9847 0 0 0 13.2599 24a6.0557 6.0557 0 0 0 5.7718-4.2058 5.9894 5.9894 0 0 0 3.9977-2.9001 6.0557 6.0557 0 0 0-.7475-7.0729zm-9.022 12.6081a4.4755 4.4755 0 0 1-2.8764-1.0408l.1419-.0804 4.7783-2.7582a.7948.7948 0 0 0 .3927-.6813v-6.7369l2.02 1.1686a.071.071 0 0 1 .038.052v5.5826a4.504 4.504 0 0 1-4.4945 4.4944zm-9.6607-4.1254a4.4708 4.4708 0 0 1-.5346-3.0137l.142.0852 4.783 2.7582a.7712.7712 0 0 0 .7806 0l5.8428-3.3685v2.3324a.0804.0804 0 0 1-.0332.0615L9.74 19.9502a4.4992 4.4992 0 0 1-6.1408-1.6464zM2.3408 7.8956a4.485 4.485 0 0 1 2.3655-1.9728V11.6a.7664.7664 0 0 0 .3879.6765l5.8144 3.3543-2.0201 1.1685a.0757.0757 0 0 1-.071 0l-4.8303-2.7865A4.504 4.504 0 0 1 2.3408 7.872zm16.5963 3.8558L13.1038 8.364 15.1192 7.2a.0757.0757 0 0 1 .071 0l4.8303 2.7913a4.4944 4.4944 0 0 1-.6765 8.1042v-5.6772a.79.79 0 0 0-.407-.667zm2.0107-3.0231l-.142-.0852-4.7735-2.7818a.7759.7759 0 0 0-.7854 0L9.409 9.2297V6.8974a.0662.0662 0 0 1 .0284-.0615l4.8303-2.7866a4.4992 4.4992 0 0 1 6.6802 4.66zM8.3065 12.863l-2.02-1.1638a.0804.0804 0 0 1-.038-.0567V6.0742a4.4992 4.4992 0 0 1 7.3757-3.4537l-.142.0805L8.704 5.459a.7948.7948 0 0 0-.3927.6813zm1.0976-2.3654l2.602-1.4998 2.6069 1.4998v2.9994l-2.5974 1.4997-2.6067-1.4997Z" />
    </svg>
  );
}

/** Google's own wordmark (2015 logo), drawn as in Google Search. */
function GoogleWordmark({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 272 92"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      focusable="false"
    >
      <path
        fill="#EA4335"
        d="M115.75 47.18c0 12.77-9.99 22.18-22.25 22.18s-22.25-9.41-22.25-22.18C71.25 34.32 81.24 25 93.5 25s22.25 9.32 22.25 22.18zm-9.74 0c0-7.98-5.79-13.44-12.51-13.44S80.99 39.2 80.99 47.18c0 7.9 5.79 13.44 12.51 13.44s12.51-5.55 12.51-13.44z"
      />
      <path
        fill="#FBBC05"
        d="M163.75 47.18c0 12.77-9.99 22.18-22.25 22.18s-22.25-9.41-22.25-22.18c0-12.85 9.99-22.18 22.25-22.18s22.25 9.32 22.25 22.18zm-9.74 0c0-7.98-5.79-13.44-12.51-13.44s-12.51 5.46-12.51 13.44c0 7.9 5.79 13.44 12.51 13.44s12.51-5.55 12.51-13.44z"
      />
      <path
        fill="#4285F4"
        d="M209.75 26.34v39.82c0 16.38-9.66 23.07-21.08 23.07-10.75 0-17.22-7.19-19.66-13.07l8.48-3.53c1.51 3.61 5.21 7.87 11.17 7.87 7.31 0 11.84-4.51 11.84-13v-3.19h-.34c-2.18 2.69-6.38 5.04-11.68 5.04-11.09 0-21.25-9.66-21.25-22.09 0-12.52 10.16-22.26 21.25-22.26 5.29 0 9.49 2.35 11.68 4.96h.34v-3.61h9.25zm-8.56 20.92c0-7.81-5.21-13.52-11.84-13.52-6.72 0-12.35 5.71-12.35 13.52 0 7.73 5.63 13.36 12.35 13.36 6.63 0 11.84-5.63 11.84-13.36z"
      />
      <path fill="#34A853" d="M225 3v65h-9.5V3h9.5z" />
      <path
        fill="#EA4335"
        d="M262.02 54.48l7.56 5.04c-2.44 3.61-8.32 9.83-18.48 9.83-12.6 0-22.01-9.74-22.01-22.18 0-13.19 9.49-22.18 20.92-22.18 11.51 0 17.14 9.16 18.98 14.11l1.01 2.52-29.65 12.28c2.27 4.45 5.8 6.72 10.75 6.72 4.96 0 8.4-2.44 10.92-6.14zm-23.27-7.98l19.82-8.23c-1.09-2.77-4.37-4.7-8.23-4.7-4.95 0-11.84 4.37-11.59 12.93z"
      />
      <path
        fill="#4285F4"
        d="M35.29 41.41V32H67c.31 1.64.47 3.58.47 5.68 0 7.06-1.93 15.79-8.15 22.01-6.05 6.3-13.78 9.66-24.02 9.66C16.32 69.35.36 53.89.36 34.91.36 15.93 16.32.47 35.3.47c10.5 0 17.98 4.12 23.6 9.49l-6.64 6.64c-4.03-3.78-9.49-6.72-16.97-6.72-13.86 0-24.7 11.17-24.7 25.03 0 13.86 10.84 25.03 24.7 25.03 8.99 0 14.11-3.61 17.39-6.89 2.66-2.66 4.41-6.46 5.1-11.65l-22.49.01z"
      />
    </svg>
  );
}

function Slot() {
  return (
    <p className={styles.slot}>
      <span className={styles.slotLabel}>Klinik Anda?</span>
    </p>
  );
}

/** S3: an AI answer names only a few clinics. Two example answers, as a
 * patient would see them in ChatGPT and in Google's AI Overview. */
export function AnswerCompare() {
  return (
    <section
      className={cn(shell.section, shell.band)}
      aria-labelledby="s3-title"
    >
      <div className={shell.container}>
        <header className={shell.head}>
          <h2 id="s3-title" className={cn("type-heading-xl", shell.h2)}>
            <span>Di jawaban AI,</span>{" "}
            <span>tidak ada halaman&nbsp;kedua</span>
          </h2>
          <p className={shell.line}>
            ChatGPT dan Google AI Overview biasanya hanya menyebut beberapa
            klinik.{" "}
            <strong className={styles.question}>
              Apakah klinik Anda salah satunya?
            </strong>
          </p>
        </header>

        <div className={styles.pair}>
          <figure className={styles.surface}>
            <figcaption className={styles.label}>ChatGPT</figcaption>
            <div className={styles.card}>
              <div className={styles.topBar} aria-hidden="true">
                <ChatGptMark className={styles.chatgptMark} />
                <IconEdit size={20} stroke={1.75} />
              </div>
              <div className={styles.conversation}>
                <p className={styles.bubble}>{QUERY}</p>
                <span className={styles.avatar} aria-hidden="true">
                  ✦
                </span>
                <p className={styles.lead}>
                  Beberapa klinik kecantikan di Jakarta Selatan
                  <br className={styles.wideBreak} /> yang bisa dipertimbangkan:
                </p>
              </div>
              <Clinics
                items={[
                  ["Klinik A", "laser bekas jerawat oleh dokter"],
                  ["Klinik B", "buka Sabtu sampai sore"],
                  ["Klinik C", "ada dokter spesialis kulit"],
                ]}
              />
              <Slot />
              <div className={styles.composer} aria-hidden="true">
                <IconPlus size={20} stroke={1.75} />
                <span className={styles.placeholder}>Tanyakan apa saja</span>
                <span className={styles.send}>
                  <IconArrowUp size={18} stroke={2} />
                </span>
              </div>
            </div>
          </figure>

          <figure className={styles.surface}>
            <figcaption className={styles.label}>Google AI Overview</figcaption>
            <div className={styles.card}>
              <p className={styles.wordmark} aria-hidden="true">
                <GoogleWordmark className={styles.wordmarkLogo} />
              </p>
              <p className={styles.search}>
                <span className={styles.query}>{QUERY}</span>
                <IconSearch
                  className={styles.searchIcon}
                  size={18}
                  stroke={1.75}
                  aria-hidden="true"
                />
              </p>
              <p className={styles.tabs} aria-hidden="true">
                <span className={styles.tabOn}>Semua</span>
                <span>Maps</span>
                <span>Gambar</span>
                <span>Berita</span>
              </p>
              <div className={styles.overview}>
                <div className={styles.overviewHead}>
                  <p className={styles.overviewTitle}>
                    <span aria-hidden="true">✦</span>
                    AI Overview
                  </p>
                  <p className={styles.chips}>
                    <span className={styles.chip}>klinik-a.contoh</span>
                    <span className={styles.chip}>direktori.contoh</span>
                  </p>
                </div>
                <p className={cn(styles.lead, styles.overviewLead)}>
                  Ada beberapa klinik kecantikan di Jakarta Selatan
                  <br className={styles.wideBreak} /> untuk bekas jerawat:
                </p>
                <Clinics
                  items={[
                    ["Klinik A", "paket laser bisa dicicil"],
                    ["Klinik D", "ada konsultasi dokter"],
                    ["Klinik E", "dekat stasiun, parkir luas"],
                  ]}
                />
                <Slot />
              </div>
              <div className={styles.results} aria-hidden="true">
                {[
                  ["klinik-a.contoh", "70%"],
                  ["direktori.contoh", "58%"],
                ].map(([domain, width]) => (
                  <div key={domain} className={styles.result}>
                    <p className={styles.resultSource}>
                      <span className={styles.favicon} />
                      {domain}
                    </p>
                    <span className={styles.bar} style={{ width }} />
                  </div>
                ))}
              </div>
            </div>
          </figure>
        </div>

        <p className={cn(shell.caption, styles.caption)}>
          Nama klinik hanya ilustrasi.{" "}
          <span className={styles.captionBreak}>
            Google tidak selalu menampilkan AI Overview.
          </span>
        </p>
      </div>
    </section>
  );
}

# Location test: does Google pick a random city?

Started 2026-11-08. The question: when an audit uses "Seluruh Indonesia",
Google is asked from the whole country (code 2360) with no city. Does
Google's AI Overview then answer for a random city? And does asking from
Jakarta (code 1007716), or writing "online" into the question, help?

Each business gets six questions. Each question is asked three times: twice
from "Indonesia" (to see if the city jumps between runs) and once from
Jakarta. The script is `run.mjs`; the questions are in `masryef.json` and
`sozo.json`.

## 1. Masryef (online consultant), 2026-11-08

Masryef is a Shariah advisory firm in Kuala Lumpur that serves clients
remotely. 18 checks, about USD 0.07. Some checks failed the first time
because of an error on Google's side; those were asked again and all came
back.

The run used the first version of the script. Its result file stayed in the
session that ran it and is not in the repository; the findings below are
from that session's report.

- **No random city.** Asked from "Indonesia", the AI Overview talked about
  Indonesia in general. City names showed up only as plain facts about a
  business ("a consultant based in Bandung", "a big law firm in Jakarta"),
  never as the place the answer was about.
- **"Online" wording made no difference.** The plain questions already
  named almost no city, so there was nothing to fix.
- **Jakarta and "Indonesia" gave similar answers.** The two "Indonesia" runs
  also differed slightly from each other, which is normal for AI answers.
- **Masryef never appeared in an AI Overview** and was never a source. It
  showed once as an ordinary link at position 8. The AI Overviews named
  competitors instead (Amanah Advisors, Usmani & Co, RMCI, Lariba
  Consulting, KarimSyah, AHP).
- **Script fix:** the first version counted "negara" and "sumber" as cities
  (there are towns named Negara and Sumber). The script now skips place
  names that are also everyday words.

What it suggests: for a business people do not look for "nearby", the
whole-country setting already works.

## 2. Sozo Skin Clinic (clinic with branches), 2026-11-08

Sozo is a skin clinic chain with branches in several cities, a business
people look for "nearby". 18 checks, USD 0.052, none failed. Results:
`results-sozo.json`.

| Question | Indonesia (1) | Indonesia (2) | Jakarta |
| --- | --- | --- | --- |
| klinik kecantikan terdekat | listings only | listings only | listings only |
| klinik kecantikan untuk menghilangkan flek hitam | AI Overview | AI Overview | listings only |
| klinik laser wajah terbaik | listings only | listings only | listings only |
| rekomendasi klinik kulit untuk bekas jerawat | AI Overview, Sozo named | AI Overview, Sozo named | AI Overview, Sozo named |
| dokter kulit yang bagus | AI Overview | listings only | listings only |
| klinik kecantikan yang cabangnya banyak di Indonesia | AI Overview | AI Overview | listings only |

"Listings only" means Google showed its map list of businesses but no AI
Overview.

- **From "Indonesia", Google mixes cities instead of picking one.** The
  AI Overviews listed clinics from Jakarta, Surabaya, Malang, Tangerang and
  elsewhere, each with its own city. For "dokter kulit yang bagus" it said
  the answer "bergantung pada lokasi Anda" and listed doctors city by city.
- **The map listings from "Indonesia" are a scattered set no real person
  would see.** For "klinik kecantikan terdekat" they were clinics in
  Balikpapan, Surabaya and an unnamed place; for "klinik laser wajah
  terbaik", Bali and Surabaya. Both "Indonesia" runs gave the same set, so
  it is not random from run to run, just arbitrary.
- **From Jakarta, everything is about Jakarta.** The listings were Jakarta
  clinics (Menteng, Tebet, Grand Indonesia), and the one AI Overview spoke
  of "Jakarta dan sekitarnya", naming Sozo's Bendungan Hilir branch.
- **AI Overviews showed far more often from "Indonesia" (7 of 12) than from
  Jakarta (1 of 6).** From a city, Google mostly answered with its map list
  instead. One business, so treat this as a hint, not a rule.
- **Sozo was named in the AI Overview for the acne-scar question in all
  three runs**, and was in the Jakarta map list for that question.

## What the two tests suggest

- A business people look for "nearby" (clinic) needs a city: from
  "Indonesia", Google gives a mix of cities that matches no real searcher.
- A business people do not look for "nearby" (online consultant) works with
  "Seluruh Indonesia": Google answers for the country, and "online" wording
  is not needed.
- Choosing a city changes more than the place: it may also change whether
  an AI Overview appears at all.

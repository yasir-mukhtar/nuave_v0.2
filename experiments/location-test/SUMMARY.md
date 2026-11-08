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

## 2. Sozo Skin Clinic (clinic with branches), pending

The same test on a business people do look for "nearby", to see whether the
random-city problem shows up there instead. Results will be added here.

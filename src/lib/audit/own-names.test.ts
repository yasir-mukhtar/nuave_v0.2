import { describe, expect, it } from "vitest";
import { looksGeneric, readsLikeSearch } from "./business-name";
import {
  DIRECT_TEN_CONTEXT_VERSION,
  type DirectTenAuditContext,
} from "./direct-ten-context-v2";
import {
  SHARED_HOSTS,
  answerNames,
  businessNames,
  listingSide,
  nameSide,
  onOwnerSite,
} from "./own-names";

// Spec 026 Part B (G-01, B-01, B-02). Every name and site here is a
// synthetic fixture built from the spec's own examples.

function namesContext(
  name: string,
  aliases: string[],
  source: string,
): DirectTenAuditContext {
  return {
    version: DIRECT_TEN_CONTEXT_VERSION,
    identity: { name, source, sourceOrigin: "owner", aliases, origin: "owner" },
    focus: { value: { kind: "brand" }, origin: "nuave" },
    category: { value: "Klinik gigi", origin: "website" },
    offerings: { value: ["Perawatan gigi"], origin: "website" },
    serviceChannels: { value: ["on_premise"], origin: "website" },
    market: { value: { reach: "seluruh", areas: [] }, origin: "owner" },
    comparators: { value: { mode: "unknown" }, origin: "nuave" },
  };
}

const PHRASE = "Klinik Dokter Gigi Terdekat";
const MHDC = businessNames(
  namesContext(PHRASE, ["MHDC Clinic", "MHDC Group"], "https://mhdc.co.id/"),
);
const DENTES = "Klinik Gigi Dentes Depok | Klinik Dokter Gigi Terdekat Depok";

describe("G-01 and B-02: one test, one function, two lists", () => {
  it("the confirmed names stay whole; the matching names leave out only the search-phrase names", () => {
    expect(MHDC).toEqual({
      confirmed: [PHRASE, "MHDC Clinic", "MHDC Group"],
      matching: ["MHDC Clinic", "MHDC Group"],
      source: "https://mhdc.co.id/",
    });
    expect(readsLikeSearch(PHRASE)).toBe(true);
    expect(readsLikeSearch("Klinik Gigi Murah Bekasi")).toBe(true);
  });

  it("AC-B4: names made only of descriptive words are not search-phrase names, so they keep matching", () => {
    for (const name of [
      "Bandung Skin Centre",
      "Jakarta Aesthetic Clinic",
      "Rumah Vaksinasi",
    ]) {
      // The name picker still finds them generic (its behavior is unchanged).
      expect(looksGeneric(name)).toBe(true);
      expect(readsLikeSearch(name)).toBe(false);
    }
    expect(
      businessNames(
        namesContext("Bandung Skin Centre", [], "https://bsc.example/"),
      ).matching,
    ).toEqual(["Bandung Skin Centre"]);
  });

  it("drops blank names, as the order's list always did", () => {
    expect(
      businessNames(namesContext("Klinik Seruni", ["  "], "https://a.example/"))
        .confirmed,
    ).toEqual(["Klinik Seruni"]);
  });
});

describe("the owner's site (B-01)", () => {
  it("is the source's site: www. counts, a subdomain or a lookalike does not", () => {
    const source = "https://mhdc.co.id/";
    expect(onOwnerSite(source, "https://www.mhdc.co.id/cabang/depok")).toBe(
      true,
    );
    expect(onOwnerSite(source, "http://mhdc.co.id")).toBe(true);
    expect(onOwnerSite(source, "https://depok.mhdc.co.id/")).toBe(false);
    expect(onOwnerSite(source, "https://mhdc.co.id.example.com/")).toBe(false);
    expect(onOwnerSite(source, "https://mhdc-co.id/")).toBe(false);
    expect(onOwnerSite(source, "https://klinikgigidentes.com/")).toBe(false);
    expect(onOwnerSite(source, null)).toBe(false);
    expect(onOwnerSite("", "https://mhdc.co.id/")).toBe(false);
  });

  it("AC-B2a: an Instagram source is only its own profile", () => {
    const source = "https://www.instagram.com/klinikseruni/";
    expect(onOwnerSite(source, "https://instagram.com/klinikseruni")).toBe(
      true,
    );
    expect(
      onOwnerSite(source, "https://www.instagram.com/KlinikSeruni/?hl=id"),
    ).toBe(true);
    expect(onOwnerSite(source, "https://www.instagram.com/klinikmelati/")).toBe(
      false,
    );
    expect(onOwnerSite(source, "https://www.instagram.com/p/C0ab12/")).toBe(
      false,
    );
    const names = businessNames(namesContext("Klinik Seruni", [], source));
    expect(
      listingSide(
        {
          name: "Klinik Melati",
          website: "https://instagram.com/klinikmelati",
        },
        names,
      ),
    ).toBe("other");
    expect(
      listingSide(
        {
          name: "Seruni Kemang",
          website: "https://instagram.com/klinikseruni",
        },
        names,
      ),
    ).toBe("own");
  });

  it("AC-B2a: a facebook.com source is only its exact address; so for every shared host", () => {
    const source = "https://www.facebook.com/klinikseruni";
    expect(onOwnerSite(source, "https://facebook.com/klinikseruni/")).toBe(
      true,
    );
    expect(onOwnerSite(source, "https://www.facebook.com/klinikmelati")).toBe(
      false,
    );
    expect(onOwnerSite(source, "https://m.facebook.com/klinikseruni")).toBe(
      false,
    );
    const names = businessNames(namesContext("Klinik Seruni", [], source));
    expect(
      listingSide(
        { name: "Klinik Melati", website: "https://facebook.com/klinikmelati" },
        names,
      ),
    ).toBe("other");
    expect(
      listingSide(
        { name: "Seruni Kemang", website: "https://facebook.com/klinikseruni" },
        names,
      ),
    ).toBe("own");
    expect(SHARED_HOSTS).toEqual([
      "instagram.com",
      "facebook.com",
      "linktr.ee",
      "tiktok.com",
      "youtube.com",
      "x.com",
      "sites.google.com",
      "lynk.id",
      "s.id",
      "halodoc.com",
    ]);
    for (const host of SHARED_HOSTS.slice(2)) {
      expect(
        onOwnerSite(`https://${host}/klinikseruni`, `https://${host}/lain`),
      ).toBe(false);
      expect(
        onOwnerSite(
          `https://${host}/klinikseruni`,
          `https://www.${host}/klinikseruni/`,
        ),
      ).toBe(true);
    }
    // An ordinary site is the whole site, not one address.
    expect(
      onOwnerSite(
        "https://klinikseruni.example/",
        "https://klinikseruni.example/a",
      ),
    ).toBe(true);
  });

  it("a shared-host address keeps its query: another profile.php id is not the owner's", () => {
    const source = "https://www.facebook.com/profile.php?id=100012345";
    expect(
      onOwnerSite(source, "https://facebook.com/profile.php?id=100012345"),
    ).toBe(true);
    expect(
      onOwnerSite(source, "https://facebook.com/profile.php?id=100099999"),
    ).toBe(false);
  });

  it("the hosts added on 2026-11-08: a Google Sites, lynk.id, s.id or Halodoc source is only its exact address", () => {
    const cases = [
      [
        "https://sites.google.com/view/klinikseruni",
        "https://sites.google.com/view/klinikmelati",
      ],
      ["https://lynk.id/klinikseruni", "https://lynk.id/klinikmelati"],
      ["https://s.id/klinikseruni", "https://s.id/klinikmelati"],
      [
        "https://www.halodoc.com/rumah-sakit/klinik-seruni",
        "https://www.halodoc.com/rumah-sakit/klinik-melati",
      ],
    ] as const;
    for (const [source, other] of cases) {
      expect(onOwnerSite(source, source)).toBe(true);
      expect(onOwnerSite(source, other)).toBe(false);
      // Another business on the same host stays another business.
      const names = businessNames(namesContext("Klinik Seruni", [], source));
      expect(
        listingSide({ name: "Klinik Melati", website: other }, names),
      ).toBe("other");
    }
  });
});

describe("whose a listing is (B-01 rules 1 to 4)", () => {
  it("AC-B1: the Dentes title is another business; the phrase's own title is the owner's only on its site", () => {
    expect(
      listingSide(
        { name: DENTES, website: "https://klinikgigidentes.com/" },
        MHDC,
      ),
    ).toBe("other");
    expect(
      listingSide({ name: PHRASE, website: "https://mhdc.co.id/" }, MHDC),
    ).toBe("own");
    expect(
      listingSide(
        { name: PHRASE, website: "https://klinikgigidentes.com/" },
        MHDC,
      ),
    ).toBe("none");
    expect(listingSide({ name: PHRASE, website: null }, MHDC)).toBe("none");
    // Rule 3 compares letters and digits only, in any case.
    expect(listingSide({ name: "klinik dokter-gigi TERDEKAT!" }, MHDC)).toBe(
      "none",
    );
  });

  it("AC-B2b: a branch on the owner's site is the owner's; a brand entity titled with the phrase alone is no one's", () => {
    expect(
      listingSide(
        { name: `${PHRASE} Depok`, website: "https://mhdc.co.id/" },
        MHDC,
      ),
    ).toBe("own");
    // Rule 1 holds whatever the title.
    expect(
      listingSide(
        { name: "Medikids Wakaf Depok", website: "https://mhdc.co.id/x" },
        MHDC,
      ),
    ).toBe("own");
    expect(nameSide(PHRASE, [], MHDC)).toBe("none");
    // A name listed beside a listing of the same title on the owner's site.
    expect(
      nameSide(
        `${PHRASE} Depok`,
        [{ name: `${PHRASE} Depok`, website: "https://www.mhdc.co.id/" }],
        MHDC,
      ),
    ).toBe("own");
    // Without a listing on the owner's site, the phrase inside a longer
    // title decides nothing: it is another business.
    expect(nameSide(`${PHRASE} Depok`, [], MHDC)).toBe("other");
  });

  it("AC-B2: N-21 is unchanged for matching names: Sozo Skin Clinic - Malang is the owner's branch", () => {
    const sozo = businessNames(
      namesContext(
        "Sozo Clinic",
        ["Sozo Skin Clinic", "SOZO"],
        "https://sozoskinclinic.example/",
      ),
    );
    expect(sozo.matching).toEqual(["Sozo Clinic", "Sozo Skin Clinic", "SOZO"]);
    expect(listingSide({ name: "Sozo Skin Clinic - Malang" }, sozo)).toBe(
      "own",
    );
    expect(
      listingSide(
        {
          name: "Sozo Skin Clinic - Malang",
          website: "https://other-clinic.example/",
        },
        sozo,
      ),
    ).toBe("own");
    expect(listingSide({ name: "Natasha Skin Clinic" }, sozo)).toBe("other");
  });

  it("a title equal to a matching name is the owner's in any script", () => {
    const names = businessNames(
      namesContext("スマイル歯科", [], "https://smile.example/"),
    );
    expect(listingSide({ name: "スマイル歯科" }, names)).toBe("own");
    expect(listingSide({ name: "別の歯科" }, names)).toBe("other");
  });
});

describe("cards that name the business (B-01)", () => {
  const card = (name: string, website: string | null) => ({
    name,
    website,
    card: true,
  });
  it("AC-B1: a card titled with the phrase names the business only on the owner's site", () => {
    expect(answerNames([card(PHRASE, "https://mhdc.co.id/")], MHDC)).toEqual([
      "MHDC Clinic",
      "MHDC Group",
      PHRASE,
    ]);
    expect(
      answerNames([card(PHRASE, "https://klinikgigidentes.com/")], MHDC),
    ).toEqual(MHDC.matching);
    expect(answerNames([card(PHRASE, null)], MHDC)).toEqual(MHDC.matching);
    // Google's listings are not cards.
    expect(
      answerNames(
        [{ name: PHRASE, website: "https://mhdc.co.id/", card: false }],
        MHDC,
      ),
    ).toEqual(MHDC.matching);
  });

  it("AC-B2b: a branch card on the owner's site does not name the business", () => {
    expect(
      answerNames([card(`${PHRASE} Depok`, "https://mhdc.co.id/")], MHDC),
    ).toEqual(MHDC.matching);
  });
});

/**
 * Spec 029 R-02: the areas a clinic can choose, each with its Google
 * location code (DataForSEO, checked 2026-11-28). The code is used for
 * Google results and for search volume. ChatGPT is asked from Indonesia.
 */
export type ClinicArea = {
  /** Stable key, saved with the order. */
  key: string;
  /** As shown to the clinic and written in questions. */
  name: string;
  googleLocationCode: number;
};

export const CLINIC_AREAS: readonly ClinicArea[] = [
  { key: "jakarta-pusat", name: "Jakarta Pusat", googleLocationCode: 9072594 },
  {
    key: "jakarta-selatan",
    name: "Jakarta Selatan",
    googleLocationCode: 9072592,
  },
  { key: "jakarta-barat", name: "Jakarta Barat", googleLocationCode: 9072596 },
  { key: "jakarta-timur", name: "Jakarta Timur", googleLocationCode: 9072593 },
  { key: "jakarta-utara", name: "Jakarta Utara", googleLocationCode: 9072595 },
  { key: "bogor", name: "Bogor", googleLocationCode: 1007702 },
  { key: "depok", name: "Depok", googleLocationCode: 1007706 },
  { key: "tangerang", name: "Tangerang", googleLocationCode: 1007710 },
  {
    key: "tangerang-selatan",
    name: "Tangerang Selatan",
    googleLocationCode: 9056654,
  },
  { key: "bekasi", name: "Bekasi", googleLocationCode: 1007701 },
];

export function clinicArea(key: unknown): ClinicArea | null {
  return CLINIC_AREAS.find((a) => a.key === key) ?? null;
}

/**
 * Spec 031 region guard: the districts (kecamatan) and well-known places of
 * each area. A site whose branch pages name none of these, nor the area
 * itself, has no branch in the area. Generous on purpose: a word too many
 * lets an order through; a word too few holds a right one.
 */
export const AREA_PLACES: Readonly<Record<string, readonly string[]>> = {
  "jakarta-pusat": [
    "gambir",
    "sawah besar",
    "kemayoran",
    "senen",
    "cempaka putih",
    "menteng",
    "tanah abang",
    "johar baru",
  ],
  "jakarta-selatan": [
    "kebayoran",
    "pesanggrahan",
    "cilandak",
    "pasar minggu",
    "jagakarsa",
    "mampang",
    "pancoran",
    "tebet",
    "setiabudi",
    "kemang",
    "fatmawati",
    "lebak bulus",
    "senopati",
    "kuningan",
  ],
  "jakarta-barat": [
    "cengkareng",
    "grogol",
    "taman sari",
    "tambora",
    "kebon jeruk",
    "kalideres",
    "palmerah",
    "kembangan",
    "puri indah",
    "tanjung duren",
    "green lake",
  ],
  "jakarta-timur": [
    "matraman",
    "pulo gadung",
    "pulogadung",
    "jatinegara",
    "kramat jati",
    "pasar rebo",
    "cakung",
    "duren sawit",
    "makasar",
    "ciracas",
    "cipayung",
    "rawamangun",
    "pondok bambu",
    "cibubur",
  ],
  "jakarta-utara": [
    "penjaringan",
    "pademangan",
    "tanjung priok",
    "koja",
    "kelapa gading",
    "cilincing",
    "pluit",
    "sunter",
    "pantai indah kapuk",
  ],
  bogor: [
    "bogor",
    "tanah sareal",
    "cibinong",
    "sentul",
    "cileungsi",
    "gunung putri",
    "citeureup",
    "bojonggede",
    "dramaga",
  ],
  depok: [
    "beji",
    "bojongsari",
    "cilodong",
    "cimanggis",
    "cinere",
    "cipayung",
    "limo",
    "pancoran mas",
    "sawangan",
    "sukmajaya",
    "tapos",
    "margonda",
    "pekapuran",
  ],
  tangerang: [
    "batuceper",
    "benda",
    "cibodas",
    "ciledug",
    "cipondoh",
    "jatiuwung",
    "karang tengah",
    "karawaci",
    "larangan",
    "neglasari",
    "periuk",
    "pinang",
    "cikupa",
    "curug",
    "kelapa dua",
    "gading serpong",
    "pasar kemis",
    "balaraja",
    "citra raya",
  ],
  "tangerang-selatan": [
    "ciputat",
    "pamulang",
    "pondok aren",
    "serpong",
    "setu",
    "bsd",
    "bintaro",
    "alam sutera",
  ],
  bekasi: [
    "bantargebang",
    "bekasi",
    "jatiasih",
    "jatisampurna",
    "medan satria",
    "mustika jaya",
    "pondok gede",
    "pondok melati",
    "rawalumbu",
    "summarecon bekasi",
    "harapan indah",
    "cikarang",
    "tambun",
    "galaxy",
  ],
};

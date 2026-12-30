export const blank = (n) => ({
  name: n || "",
  systemSize: "",
  estimatedKwh: "",
  batteryCapacity: "",
  loanRate: "",
  totalPrice: "",
  panelBrand: "",
  inverterBrand: "",
  orientation: "",
  tilt: "",
  warrantyYears: "",
  financingType: "",
  productionGuarantee: "",
  incentivesIncluded: [],
});

const PANEL_BRANDS = [
  "SunPower", "Maxeon", "REC", "Q CELLS", "Canadian Solar", "Trina",
  "JinkoSolar", "Silfab", "Tesla", "Aptos", "LG", "Panasonic", "Mission Solar",
];

const INVERTER_BRANDS = ["Enphase", "SolarEdge", "SMA", "Tesla", "Fronius", "Generac"];

// Comma-grouped (12,000) or plain (12000) numbers, with optional decimals.
const NUM = String.raw`(\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d+(?:\.\d+)?)`;

const stripCommas = (value) => String(value).replace(/,/g, "");

const escapeRegExp = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

function firstMatch(text, regex) {
  const m = text.match(regex);
  return m ? stripCommas(m[1]) : null;
}

function extractAnnualKwh(text) {
  const labeled =
    firstMatch(text, new RegExp(`${NUM}\\s*kwh\\s*(?:\\/|per)?\\s*(?:year|yr)\\b`, "i")) ||
    firstMatch(text, new RegExp(`annual\\s*(?:production|output|energy|kwh)?[:\\s]*${NUM}`, "i")) ||
    firstMatch(text, new RegExp(`(?:estimated|est\\.?)\\s*(?:annual\\s*)?(?:production|output)?[:\\s]*${NUM}\\s*kwh`, "i"));
  if (labeled) return labeled;

  const re = new RegExp(`${NUM}\\s*kwh`, "ig");
  let m;
  while ((m = re.exec(text))) {
    const start = Math.max(0, m.index - 28);
    const window = text.slice(start, m.index + m[0].length + 20).toLowerCase();
    if (window.includes("battery") || window.includes("storage")) continue;
    return stripCommas(m[1]);
  }
  return null;
}

function extractPrice(text) {
  const matches = text.match(/\$\s*(\d{1,3}(?:,\d{3})+(?:\.\d{1,2})?|\d+(?:\.\d{1,2})?)/g);
  if (!matches) return null;
  const prices = matches
    .map((m) => parseFloat(m.replace(/[$,\s]/g, "")))
    .filter((v) => Number.isFinite(v) && v > 5000);
  if (!prices.length) return null;
  return String(Math.max(...prices));
}

function findBrand(text, brands) {
  for (const brand of brands) {
    const re = new RegExp(`\\b${escapeRegExp(brand)}\\b`, "i");
    if (re.test(text)) return brand;
  }
  return "";
}

async function loadPdfJs() {
  if (typeof window === "undefined") {
    return import("pdfjs-dist/legacy/build/pdf.mjs");
  }
  const pdfjs = await import("pdfjs-dist");
  const worker = await import("pdfjs-dist/build/pdf.worker.min.mjs?url");
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
  return pdfjs;
}

export const readPdf = async (file) => {
  const pdfjs = await loadPdfJs();
  const data = new Uint8Array(await file.arrayBuffer());
  const doc = await pdfjs.getDocument({ data, verbosity: 0 }).promise;
  const pages = [];
  for (let i = 1; i <= doc.numPages; i++) {
    const page = await doc.getPage(i);
    const content = await page.getTextContent();
    pages.push(content.items.map((item) => item.str).join(" "));
  }
  return pages.join("\n").replace(/\s+/g, " ").trim();
};

export const extractFromText = (text, i) => {
  const p = blank(`Uploaded Proposal ${i + 1}`);
  const src = String(text || "");

  const size = firstMatch(src, new RegExp(`${NUM}\\s*(?:kw|kilowatts?)\\b(?!h)`, "i")) ||
    firstMatch(src, new RegExp(`system\\s*size[:\\s]*${NUM}`, "i"));
  if (size) p.systemSize = size;

  const kwh = extractAnnualKwh(src);
  if (kwh) p.estimatedKwh = kwh;

  const battery =
    firstMatch(src, new RegExp(`battery[:\\s]*${NUM}\\s*kwh`, "i")) ||
    firstMatch(src, new RegExp(`${NUM}\\s*kwh\\s*battery`, "i"));
  if (battery) p.batteryCapacity = battery;

  const price = extractPrice(src);
  if (price) p.totalPrice = price;

  const rate =
    firstMatch(src, new RegExp(`${NUM}\\s*%\\s*(?:apr|interest|rate)`, "i")) ||
    firstMatch(src, new RegExp(`(?:apr|interest|rate)[:\\s]*${NUM}\\s*%`, "i"));
  if (rate) p.loanRate = rate;

  const tilt = src.match(/tilt[:\s]*(\d+)\s*[°\s]/i) || src.match(/(\d+)\s*°\s*tilt/i);
  if (tilt) p.tilt = tilt[1];

  const azimuth = src.match(/azimuth[:\s]*(\d+)\s*[°\s]/i) ||
    src.match(/orientation[:\s]*(\d+)\s*°/i);
  if (azimuth) p.orientation = azimuth[1];

  const warranty = src.match(/(\d{2})[-\s]*year\s*(?:product|warranty)/i) ||
    src.match(/warranty[:\s]*(\d{2})\s*year/i);
  if (warranty) p.warrantyYears = warranty[1];

  const guarantee = src.match(/production\s*guarantee[:\s]*(\d{2,3})\s*%/i);
  if (guarantee) p.productionGuarantee = guarantee[1];

  if (/\blease\b/i.test(src)) p.financingType = "lease";
  else if (/\bppa\b/i.test(src) || /power\s*purchase/i.test(src)) p.financingType = "ppa";
  else if (p.loanRate) p.financingType = "loan";
  else if (/cash\s*(purchase|payment)/i.test(src)) p.financingType = "cash";

  p.panelBrand = findBrand(src, PANEL_BRANDS);
  p.inverterBrand = findBrand(src, INVERTER_BRANDS);

  if (/federal\s*(itc|tax\s*credit)/i.test(src) || /30\s*%\s*(federal|tax)/i.test(src)) {
    p.incentivesIncluded.push("federal_itc");
  }

  return p;
};

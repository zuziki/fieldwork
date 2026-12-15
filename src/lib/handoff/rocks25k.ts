import type { ChartRecord, NodeMode, ZodiacMode } from "@/types/fieldwork";

const ROCKS_25K_BASE_URL = "https://25k-rocks.vercel.app/";

function toBase64Url(json: string): string {
  const bytes = new TextEncoder().encode(json);
  let bin = "";
  for (let i = 0; i < bytes.length; i++) {
    bin += String.fromCharCode(bytes[i]);
  }
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/**
 * Build a privacy-safe deep-link URL to 25k Rocks using its #chart=<base64url>
 * hash fragment protocol (zero birth data sent to servers or HTTP logs).
 */
export function build25kRocksUrl(
  chart: ChartRecord,
  zodiacMode: ZodiacMode = "tropical",
  nodeMode: NodeMode = "true"
): string {
  const hasCoords =
    chart.lat !== null &&
    chart.lon !== null &&
    Number.isFinite(chart.lat) &&
    Number.isFinite(chart.lon);

  const payload = {
    v: 1,
    input: {
      label: chart.name,
      mode: "full-birth",
      birthDate: chart.birthDate,
      birthTime: chart.untimed || !chart.birthTime ? "12:00" : chart.birthTime,
      unknownTime: chart.untimed,
      city: hasCoords
        ? {
            city: chart.city || "Custom Coordinates",
            province: "",
            country: chart.country || "",
            iso2: "",
            lat: chart.lat,
            lng: chart.lon,
            timezone: chart.timezone || "UTC",
            pop: 0,
          }
        : null,
      manualUtcOffsetMinutes: chart.utcOffsetMinutes,
      houseSystem: "placidus",
      zodiacMode: zodiacMode === "sidereal" ? "sidereal-lahiri" : "tropical",
      trueNode: nodeMode === "true",
      singlePointLabel: "Sensitive Degree",
      singlePointSign: 0,
      singlePointDeg: 0,
      singlePointMin: 0,
      customPoints: [],
    },
    config: {},
  };

  const encoded = toBase64Url(JSON.stringify(payload));
  return `${ROCKS_25K_BASE_URL}#chart=${encoded}`;
}

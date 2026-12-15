/** The three synthetic demo letters. Loaded without any API call: this is the jury's default path. */
import type { ExtractedOffer } from "@/lib/contracts";
import whitmore from "@/fixtures/offers/whitmore.json";
import lakeview from "@/fixtures/offers/lakeview.json";
import lakeside from "@/fixtures/offers/lakeside.json";
import { entryFromSample } from "./entries";
import type { Letter } from "./types";

/** Order of the demo video: the cheapest-looking letter first. */
const SAMPLES: { id: string; fileName: string; offer: ExtractedOffer }[] = [
  { id: "whitmore", fileName: "whitmore.txt (sample)", offer: whitmore as ExtractedOffer },
  { id: "lakeview", fileName: "lakeview.txt (sample)", offer: lakeview as ExtractedOffer },
  { id: "lakeside", fileName: "lakeside.txt (sample)", offer: lakeside as ExtractedOffer },
];

export function sampleLetters(): Letter[] {
  return SAMPLES.map(({ id, fileName, offer }) => ({
    id,
    fileName,
    fileSize: null,
    status: "done" as const,
    entry: entryFromSample(id, fileName, offer),
  }));
}

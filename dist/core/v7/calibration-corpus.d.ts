export declare const V7_CALIBRATION_ARCHETYPES: readonly ["swiss-modernist", "brutalist-maximalist", "art-deco-luxe"];
export type V7CalibrationArchetypeId = typeof V7_CALIBRATION_ARCHETYPES[number];
export type V7CalibrationStress = "asset-led" | "conversion" | "data-led" | "editorial" | "long-copy" | "luxury" | "technical";
export interface V7CalibrationCase {
    id: string;
    category: string;
    prompt: string;
    stressors: readonly V7CalibrationStress[];
}
export interface V7CalibrationCorpus {
    schemaVersion: 1;
    id: string;
    pageKind: "marketing";
    minimumRepeats: number;
    cases: readonly V7CalibrationCase[];
}
/** Fixed, source-controlled corpus. Prompts are synthetic and contain no customer data. */
export declare const V7_MARKETING_CALIBRATION_CORPUS: Readonly<V7CalibrationCorpus>;
export declare function v7PromptDigest(prompt: string): string;
export declare function v7CalibrationCorpusDigest(corpus: V7CalibrationCorpus): string;
export declare function validateV7CalibrationCorpus(corpus: V7CalibrationCorpus): string[];
//# sourceMappingURL=calibration-corpus.d.ts.map
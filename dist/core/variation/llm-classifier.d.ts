/**
 * LLM Classifier — uses the configured archetype-select model to understand the
 * user prompt and generate domain-specific search queries for each CSV in the
 * inspiration engine.
 *
 * Uses pi-ai's tool-call surface so the provider returns a schema-validated
 * argument object instead of free-form text we'd have to JSON.parse. Falls back
 * to the keyword classifier if the call fails or no tool call is emitted.
 */
import { type Static } from "@sinclair/typebox";
declare const classificationSchema: import("@sinclair/typebox").TObject<{
    productType: import("@sinclair/typebox").TUnion<[import("@sinclair/typebox").TLiteral<"SaaS Web App">, import("@sinclair/typebox").TLiteral<"Mobile App (Travel)">, import("@sinclair/typebox").TLiteral<"Mobile App (E-commerce)">, import("@sinclair/typebox").TLiteral<"Mobile App (Health/Fitness)">, import("@sinclair/typebox").TLiteral<"Mobile App (Finance)">, import("@sinclair/typebox").TLiteral<"Mobile App (Social)">, import("@sinclair/typebox").TLiteral<"Dashboard/Analytics">, import("@sinclair/typebox").TLiteral<"Landing Page">, import("@sinclair/typebox").TLiteral<"Portfolio">, import("@sinclair/typebox").TLiteral<"Blog/Content">, import("@sinclair/typebox").TLiteral<"E-commerce Store">, import("@sinclair/typebox").TLiteral<"Developer Tool">, import("@sinclair/typebox").TLiteral<"AI Tool Interface">, import("@sinclair/typebox").TLiteral<"Gaming">, import("@sinclair/typebox").TLiteral<"Other">]>;
    platform: import("@sinclair/typebox").TUnion<[import("@sinclair/typebox").TLiteral<"mobile">, import("@sinclair/typebox").TLiteral<"web">, import("@sinclair/typebox").TLiteral<"desktop">, import("@sinclair/typebox").TLiteral<"cross-platform">]>;
    styleConstraints: import("@sinclair/typebox").TArray<import("@sinclair/typebox").TString>;
    searchQueries: import("@sinclair/typebox").TObject<{
        style: import("@sinclair/typebox").TString;
        color: import("@sinclair/typebox").TString;
        typography: import("@sinclair/typebox").TString;
        landing: import("@sinclair/typebox").TString;
        ux: import("@sinclair/typebox").TString;
        icons: import("@sinclair/typebox").TString;
        googleFonts: import("@sinclair/typebox").TString;
    }>;
}>;
export type LLMClassification = Static<typeof classificationSchema>;
export declare function classifyWithLLM(prompt: string): Promise<LLMClassification | null>;
export {};
//# sourceMappingURL=llm-classifier.d.ts.map
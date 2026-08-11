import { type Static } from "@sinclair/typebox";
export declare const PageIdentityRefSchema: import("@sinclair/typebox").TObject<{
    archetypeId: import("@sinclair/typebox").TString;
    designSystemId: import("@sinclair/typebox").TString;
    version: import("@sinclair/typebox").TLiteral<1>;
}>;
export declare const AssetBindingSchema: import("@sinclair/typebox").TObject<{
    assetId: import("@sinclair/typebox").TString;
    revision: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TInteger>;
    alt: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TString>;
    presentation: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TObject<{
        fit: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TUnion<[import("@sinclair/typebox").TLiteral<"cover">, import("@sinclair/typebox").TLiteral<"contain">]>>;
        focalPoint: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TObject<{
            x: import("@sinclair/typebox").TNumber;
            y: import("@sinclair/typebox").TNumber;
        }>>;
        loading: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TUnion<[import("@sinclair/typebox").TLiteral<"eager">, import("@sinclair/typebox").TLiteral<"lazy">]>>;
        scrim: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TUnion<[import("@sinclair/typebox").TLiteral<"none">, import("@sinclair/typebox").TLiteral<"light">, import("@sinclair/typebox").TLiteral<"medium">, import("@sinclair/typebox").TLiteral<"strong">]>>;
        blendMode: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TUnion<[import("@sinclair/typebox").TLiteral<"normal">, import("@sinclair/typebox").TLiteral<"multiply">, import("@sinclair/typebox").TLiteral<"screen">, import("@sinclair/typebox").TLiteral<"overlay">, import("@sinclair/typebox").TLiteral<"soft-light">]>>;
    }>>;
}>;
export declare const PageNodeBindingsSchema: import("@sinclair/typebox").TObject<{
    assets: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TRecord<import("@sinclair/typebox").TString, import("@sinclair/typebox").TObject<{
        assetId: import("@sinclair/typebox").TString;
        revision: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TInteger>;
        alt: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TString>;
        presentation: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TObject<{
            fit: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TUnion<[import("@sinclair/typebox").TLiteral<"cover">, import("@sinclair/typebox").TLiteral<"contain">]>>;
            focalPoint: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TObject<{
                x: import("@sinclair/typebox").TNumber;
                y: import("@sinclair/typebox").TNumber;
            }>>;
            loading: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TUnion<[import("@sinclair/typebox").TLiteral<"eager">, import("@sinclair/typebox").TLiteral<"lazy">]>>;
            scrim: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TUnion<[import("@sinclair/typebox").TLiteral<"none">, import("@sinclair/typebox").TLiteral<"light">, import("@sinclair/typebox").TLiteral<"medium">, import("@sinclair/typebox").TLiteral<"strong">]>>;
            blendMode: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TUnion<[import("@sinclair/typebox").TLiteral<"normal">, import("@sinclair/typebox").TLiteral<"multiply">, import("@sinclair/typebox").TLiteral<"screen">, import("@sinclair/typebox").TLiteral<"overlay">, import("@sinclair/typebox").TLiteral<"soft-light">]>>;
        }>>;
    }>>>;
}>;
export declare const V7NodeCompositionSchema: import("@sinclair/typebox").TObject<{
    responsive: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TObject<{
        narrow: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TObject<{
            mode: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TUnion<import("@sinclair/typebox").TSchema[]>>;
            tracks: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TArray<import("@sinclair/typebox").TInteger>>;
            gap: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TUnion<import("@sinclair/typebox").TSchema[]>>;
            overlap: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TObject<{
                z: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TInteger>;
                x: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TUnion<import("@sinclair/typebox").TSchema[]>>;
                y: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TUnion<import("@sinclair/typebox").TSchema[]>>;
            }>>;
            transform: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TObject<{
                rotate: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TNumber>;
                scale: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TNumber>;
            }>>;
            clip: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TUnion<import("@sinclair/typebox").TSchema[]>>;
            mask: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TUnion<import("@sinclair/typebox").TSchema[]>>;
        }>>;
        medium: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TObject<{
            mode: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TUnion<import("@sinclair/typebox").TSchema[]>>;
            tracks: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TArray<import("@sinclair/typebox").TInteger>>;
            gap: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TUnion<import("@sinclair/typebox").TSchema[]>>;
            overlap: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TObject<{
                z: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TInteger>;
                x: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TUnion<import("@sinclair/typebox").TSchema[]>>;
                y: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TUnion<import("@sinclair/typebox").TSchema[]>>;
            }>>;
            transform: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TObject<{
                rotate: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TNumber>;
                scale: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TNumber>;
            }>>;
            clip: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TUnion<import("@sinclair/typebox").TSchema[]>>;
            mask: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TUnion<import("@sinclair/typebox").TSchema[]>>;
        }>>;
        wide: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TObject<{
            mode: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TUnion<import("@sinclair/typebox").TSchema[]>>;
            tracks: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TArray<import("@sinclair/typebox").TInteger>>;
            gap: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TUnion<import("@sinclair/typebox").TSchema[]>>;
            overlap: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TObject<{
                z: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TInteger>;
                x: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TUnion<import("@sinclair/typebox").TSchema[]>>;
                y: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TUnion<import("@sinclair/typebox").TSchema[]>>;
            }>>;
            transform: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TObject<{
                rotate: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TNumber>;
                scale: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TNumber>;
            }>>;
            clip: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TUnion<import("@sinclair/typebox").TSchema[]>>;
            mask: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TUnion<import("@sinclair/typebox").TSchema[]>>;
        }>>;
    }>>;
    mode: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TUnion<import("@sinclair/typebox").TSchema[]>>;
    tracks: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TArray<import("@sinclair/typebox").TInteger>>;
    gap: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TUnion<import("@sinclair/typebox").TSchema[]>>;
    overlap: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TObject<{
        z: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TInteger>;
        x: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TUnion<import("@sinclair/typebox").TSchema[]>>;
        y: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TUnion<import("@sinclair/typebox").TSchema[]>>;
    }>>;
    transform: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TObject<{
        rotate: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TNumber>;
        scale: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TNumber>;
    }>>;
    clip: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TUnion<import("@sinclair/typebox").TSchema[]>>;
    mask: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TUnion<import("@sinclair/typebox").TSchema[]>>;
}>;
export declare const V7NodeMarksSchema: import("@sinclair/typebox").TObject<{
    edge: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TUnion<import("@sinclair/typebox").TSchema[]>>;
    surface: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TUnion<import("@sinclair/typebox").TSchema[]>>;
    seam: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TUnion<import("@sinclair/typebox").TSchema[]>>;
    emphasis: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TUnion<import("@sinclair/typebox").TSchema[]>>;
    scroll: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TUnion<import("@sinclair/typebox").TSchema[]>>;
}>;
export declare const V7StageGeometrySchema: import("@sinclair/typebox").TObject<{
    regions: import("@sinclair/typebox").TArray<import("@sinclair/typebox").TObject<{
        id: import("@sinclair/typebox").TString;
        nodes: import("@sinclair/typebox").TArray<import("@sinclair/typebox").TString>;
        depth: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TUnion<import("@sinclair/typebox").TSchema[]>>;
        hold: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TUnion<import("@sinclair/typebox").TSchema[]>>;
    }>>;
}>;
export declare const PageNodeSchema: import("@sinclair/typebox").TRecursive<import("@sinclair/typebox").TObject<{
    id: import("@sinclair/typebox").TString;
    component: import("@sinclair/typebox").TString;
    componentVersion: import("@sinclair/typebox").TInteger;
    variant: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TString>;
    props: import("@sinclair/typebox").TRecord<import("@sinclair/typebox").TString, import("@sinclair/typebox").TUnknown>;
    bindings: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TObject<{
        assets: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TRecord<import("@sinclair/typebox").TString, import("@sinclair/typebox").TObject<{
            assetId: import("@sinclair/typebox").TString;
            revision: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TInteger>;
            alt: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TString>;
            presentation: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TObject<{
                fit: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TUnion<[import("@sinclair/typebox").TLiteral<"cover">, import("@sinclair/typebox").TLiteral<"contain">]>>;
                focalPoint: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TObject<{
                    x: import("@sinclair/typebox").TNumber;
                    y: import("@sinclair/typebox").TNumber;
                }>>;
                loading: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TUnion<[import("@sinclair/typebox").TLiteral<"eager">, import("@sinclair/typebox").TLiteral<"lazy">]>>;
                scrim: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TUnion<[import("@sinclair/typebox").TLiteral<"none">, import("@sinclair/typebox").TLiteral<"light">, import("@sinclair/typebox").TLiteral<"medium">, import("@sinclair/typebox").TLiteral<"strong">]>>;
                blendMode: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TUnion<[import("@sinclair/typebox").TLiteral<"normal">, import("@sinclair/typebox").TLiteral<"multiply">, import("@sinclair/typebox").TLiteral<"screen">, import("@sinclair/typebox").TLiteral<"overlay">, import("@sinclair/typebox").TLiteral<"soft-light">]>>;
            }>>;
        }>>>;
    }>>;
    placement: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TUnion<import("@sinclair/typebox").TSchema[]>>;
    anchor: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TString>;
    marks: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TObject<{
        edge: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TUnion<import("@sinclair/typebox").TSchema[]>>;
        surface: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TUnion<import("@sinclair/typebox").TSchema[]>>;
        seam: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TUnion<import("@sinclair/typebox").TSchema[]>>;
        emphasis: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TUnion<import("@sinclair/typebox").TSchema[]>>;
        scroll: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TUnion<import("@sinclair/typebox").TSchema[]>>;
    }>>;
    composition: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TObject<{
        responsive: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TObject<{
            narrow: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TObject<{
                mode: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TUnion<import("@sinclair/typebox").TSchema[]>>;
                tracks: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TArray<import("@sinclair/typebox").TInteger>>;
                gap: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TUnion<import("@sinclair/typebox").TSchema[]>>;
                overlap: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TObject<{
                    z: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TInteger>;
                    x: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TUnion<import("@sinclair/typebox").TSchema[]>>;
                    y: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TUnion<import("@sinclair/typebox").TSchema[]>>;
                }>>;
                transform: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TObject<{
                    rotate: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TNumber>;
                    scale: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TNumber>;
                }>>;
                clip: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TUnion<import("@sinclair/typebox").TSchema[]>>;
                mask: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TUnion<import("@sinclair/typebox").TSchema[]>>;
            }>>;
            medium: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TObject<{
                mode: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TUnion<import("@sinclair/typebox").TSchema[]>>;
                tracks: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TArray<import("@sinclair/typebox").TInteger>>;
                gap: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TUnion<import("@sinclair/typebox").TSchema[]>>;
                overlap: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TObject<{
                    z: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TInteger>;
                    x: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TUnion<import("@sinclair/typebox").TSchema[]>>;
                    y: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TUnion<import("@sinclair/typebox").TSchema[]>>;
                }>>;
                transform: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TObject<{
                    rotate: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TNumber>;
                    scale: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TNumber>;
                }>>;
                clip: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TUnion<import("@sinclair/typebox").TSchema[]>>;
                mask: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TUnion<import("@sinclair/typebox").TSchema[]>>;
            }>>;
            wide: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TObject<{
                mode: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TUnion<import("@sinclair/typebox").TSchema[]>>;
                tracks: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TArray<import("@sinclair/typebox").TInteger>>;
                gap: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TUnion<import("@sinclair/typebox").TSchema[]>>;
                overlap: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TObject<{
                    z: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TInteger>;
                    x: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TUnion<import("@sinclair/typebox").TSchema[]>>;
                    y: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TUnion<import("@sinclair/typebox").TSchema[]>>;
                }>>;
                transform: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TObject<{
                    rotate: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TNumber>;
                    scale: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TNumber>;
                }>>;
                clip: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TUnion<import("@sinclair/typebox").TSchema[]>>;
                mask: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TUnion<import("@sinclair/typebox").TSchema[]>>;
            }>>;
        }>>;
        mode: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TUnion<import("@sinclair/typebox").TSchema[]>>;
        tracks: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TArray<import("@sinclair/typebox").TInteger>>;
        gap: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TUnion<import("@sinclair/typebox").TSchema[]>>;
        overlap: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TObject<{
            z: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TInteger>;
            x: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TUnion<import("@sinclair/typebox").TSchema[]>>;
            y: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TUnion<import("@sinclair/typebox").TSchema[]>>;
        }>>;
        transform: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TObject<{
            rotate: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TNumber>;
            scale: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TNumber>;
        }>>;
        clip: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TUnion<import("@sinclair/typebox").TSchema[]>>;
        mask: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TUnion<import("@sinclair/typebox").TSchema[]>>;
    }>>;
    slots: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TRecord<import("@sinclair/typebox").TString, import("@sinclair/typebox").TArray<import("@sinclair/typebox").TThis>>>;
}>>;
/**
 * Either rung of the escape hatch — cite a promoted capability, or author the fragment and own it
 * (docs/ASA_V8_LADDER.md, Rung 4). Both fields are optional HERE and made mutually exclusive by
 * `assessDistinctiveness`, which can say why in a sentence; a schema union would only be able to say
 * that the document did not match.
 *
 * The size ceilings are the point of holding this in the schema at all: an authored fragment is a
 * fragment, not a page. Anything larger is a signal the catalog is missing something structural, and
 * that belongs in a component rather than in an escape.
 */
export declare const ArtistryEscapeHatchRefSchema: import("@sinclair/typebox").TObject<{
    capabilityId: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TString>;
    capabilityVersion: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TInteger>;
    authored: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TObject<{
        html: import("@sinclair/typebox").TString;
        css: import("@sinclair/typebox").TString;
    }>>;
    targetNodeId: import("@sinclair/typebox").TString;
    fallbackNodeId: import("@sinclair/typebox").TString;
    justification: import("@sinclair/typebox").TString;
}>;
export declare const ArtistryIntentSchema: import("@sinclair/typebox").TObject<{
    thesis: import("@sinclair/typebox").TString;
    tensionPair: import("@sinclair/typebox").TTuple<[import("@sinclair/typebox").TString, import("@sinclair/typebox").TString]>;
    signatureMoveId: import("@sinclair/typebox").TString;
    evidenceNodeIds: import("@sinclair/typebox").TArray<import("@sinclair/typebox").TString>;
    escapeHatch: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TObject<{
        capabilityId: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TString>;
        capabilityVersion: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TInteger>;
        authored: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TObject<{
            html: import("@sinclair/typebox").TString;
            css: import("@sinclair/typebox").TString;
        }>>;
        targetNodeId: import("@sinclair/typebox").TString;
        fallbackNodeId: import("@sinclair/typebox").TString;
        justification: import("@sinclair/typebox").TString;
    }>>;
}>;
export declare const StyleAxesSchema: import("@sinclair/typebox").TObject<{
    density: import("@sinclair/typebox").TUnion<[import("@sinclair/typebox").TLiteral<"airy">, import("@sinclair/typebox").TLiteral<"balanced">, import("@sinclair/typebox").TLiteral<"dense">]>;
    ornament: import("@sinclair/typebox").TUnion<[import("@sinclair/typebox").TLiteral<"none">, import("@sinclair/typebox").TLiteral<"restrained">, import("@sinclair/typebox").TLiteral<"expressive">, import("@sinclair/typebox").TLiteral<"maximal">]>;
    motion: import("@sinclair/typebox").TUnion<[import("@sinclair/typebox").TLiteral<"still">, import("@sinclair/typebox").TLiteral<"subtle">, import("@sinclair/typebox").TLiteral<"expressive">]>;
    mediaMode: import("@sinclair/typebox").TUnion<[import("@sinclair/typebox").TLiteral<"typographic">, import("@sinclair/typebox").TLiteral<"geometric">, import("@sinclair/typebox").TLiteral<"photographic">, import("@sinclair/typebox").TLiteral<"illustrative">, import("@sinclair/typebox").TLiteral<"data">]>;
    typographyContrast: import("@sinclair/typebox").TUnion<[import("@sinclair/typebox").TLiteral<"restrained">, import("@sinclair/typebox").TLiteral<"contrasted">, import("@sinclair/typebox").TLiteral<"extreme">]>;
    asymmetry: import("@sinclair/typebox").TUnion<[import("@sinclair/typebox").TLiteral<"none">, import("@sinclair/typebox").TLiteral<"controlled">, import("@sinclair/typebox").TLiteral<"pronounced">]>;
}>;
export declare const PageStyleCommitmentSchema: import("@sinclair/typebox").TObject<{
    registerId: import("@sinclair/typebox").TString;
    registerVersion: import("@sinclair/typebox").TLiteral<1>;
    selectionSource: import("@sinclair/typebox").TUnion<[import("@sinclair/typebox").TLiteral<"auto">, import("@sinclair/typebox").TLiteral<"bias">, import("@sinclair/typebox").TLiteral<"refinement">, import("@sinclair/typebox").TLiteral<"migration">]>;
    axes: import("@sinclair/typebox").TObject<{
        density: import("@sinclair/typebox").TUnion<[import("@sinclair/typebox").TLiteral<"airy">, import("@sinclair/typebox").TLiteral<"balanced">, import("@sinclair/typebox").TLiteral<"dense">]>;
        ornament: import("@sinclair/typebox").TUnion<[import("@sinclair/typebox").TLiteral<"none">, import("@sinclair/typebox").TLiteral<"restrained">, import("@sinclair/typebox").TLiteral<"expressive">, import("@sinclair/typebox").TLiteral<"maximal">]>;
        motion: import("@sinclair/typebox").TUnion<[import("@sinclair/typebox").TLiteral<"still">, import("@sinclair/typebox").TLiteral<"subtle">, import("@sinclair/typebox").TLiteral<"expressive">]>;
        mediaMode: import("@sinclair/typebox").TUnion<[import("@sinclair/typebox").TLiteral<"typographic">, import("@sinclair/typebox").TLiteral<"geometric">, import("@sinclair/typebox").TLiteral<"photographic">, import("@sinclair/typebox").TLiteral<"illustrative">, import("@sinclair/typebox").TLiteral<"data">]>;
        typographyContrast: import("@sinclair/typebox").TUnion<[import("@sinclair/typebox").TLiteral<"restrained">, import("@sinclair/typebox").TLiteral<"contrasted">, import("@sinclair/typebox").TLiteral<"extreme">]>;
        asymmetry: import("@sinclair/typebox").TUnion<[import("@sinclair/typebox").TLiteral<"none">, import("@sinclair/typebox").TLiteral<"controlled">, import("@sinclair/typebox").TLiteral<"pronounced">]>;
    }>;
}>;
export declare const ContentObligationSchema: import("@sinclair/typebox").TObject<{
    id: import("@sinclair/typebox").TString;
    fact: import("@sinclair/typebox").TString;
    mustInclude: import("@sinclair/typebox").TArray<import("@sinclair/typebox").TString>;
    coverage: import("@sinclair/typebox").TUnion<[import("@sinclair/typebox").TObject<{
        nodeId: import("@sinclair/typebox").TString;
    }>, import("@sinclair/typebox").TObject<{
        declined: import("@sinclair/typebox").TString;
    }>]>;
    kind: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TUnion<[import("@sinclair/typebox").TLiteral<"statement">, import("@sinclair/typebox").TLiteral<"artifact">]>>;
    provenance: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TUnion<[import("@sinclair/typebox").TLiteral<"brief">, import("@sinclair/typebox").TLiteral<"illustrative">]>>;
}>;
export declare const PageContentSchema: import("@sinclair/typebox").TObject<{
    obligations: import("@sinclair/typebox").TArray<import("@sinclair/typebox").TObject<{
        id: import("@sinclair/typebox").TString;
        fact: import("@sinclair/typebox").TString;
        mustInclude: import("@sinclair/typebox").TArray<import("@sinclair/typebox").TString>;
        coverage: import("@sinclair/typebox").TUnion<[import("@sinclair/typebox").TObject<{
            nodeId: import("@sinclair/typebox").TString;
        }>, import("@sinclair/typebox").TObject<{
            declined: import("@sinclair/typebox").TString;
        }>]>;
        kind: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TUnion<[import("@sinclair/typebox").TLiteral<"statement">, import("@sinclair/typebox").TLiteral<"artifact">]>>;
        provenance: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TUnion<[import("@sinclair/typebox").TLiteral<"brief">, import("@sinclair/typebox").TLiteral<"illustrative">]>>;
    }>>;
}>;
export declare const PageDocumentSchema: import("@sinclair/typebox").TObject<{
    schemaVersion: import("@sinclair/typebox").TLiteral<3>;
    id: import("@sinclair/typebox").TString;
    kind: import("@sinclair/typebox").TUnion<[import("@sinclair/typebox").TLiteral<"marketing">, import("@sinclair/typebox").TLiteral<"editorial">, import("@sinclair/typebox").TLiteral<"product">, import("@sinclair/typebox").TLiteral<"dashboard">, import("@sinclair/typebox").TLiteral<"onboarding">, import("@sinclair/typebox").TLiteral<"auth">, import("@sinclair/typebox").TLiteral<"settings">]>;
    identity: import("@sinclair/typebox").TObject<{
        archetypeId: import("@sinclair/typebox").TString;
        designSystemId: import("@sinclair/typebox").TString;
        version: import("@sinclair/typebox").TLiteral<1>;
    }>;
    route: import("@sinclair/typebox").TString;
    title: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TString>;
    locale: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TString>;
    direction: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TUnion<[import("@sinclair/typebox").TLiteral<"ltr">, import("@sinclair/typebox").TLiteral<"rtl">]>>;
    style: import("@sinclair/typebox").TObject<{
        registerId: import("@sinclair/typebox").TString;
        registerVersion: import("@sinclair/typebox").TLiteral<1>;
        selectionSource: import("@sinclair/typebox").TUnion<[import("@sinclair/typebox").TLiteral<"auto">, import("@sinclair/typebox").TLiteral<"bias">, import("@sinclair/typebox").TLiteral<"refinement">, import("@sinclair/typebox").TLiteral<"migration">]>;
        axes: import("@sinclair/typebox").TObject<{
            density: import("@sinclair/typebox").TUnion<[import("@sinclair/typebox").TLiteral<"airy">, import("@sinclair/typebox").TLiteral<"balanced">, import("@sinclair/typebox").TLiteral<"dense">]>;
            ornament: import("@sinclair/typebox").TUnion<[import("@sinclair/typebox").TLiteral<"none">, import("@sinclair/typebox").TLiteral<"restrained">, import("@sinclair/typebox").TLiteral<"expressive">, import("@sinclair/typebox").TLiteral<"maximal">]>;
            motion: import("@sinclair/typebox").TUnion<[import("@sinclair/typebox").TLiteral<"still">, import("@sinclair/typebox").TLiteral<"subtle">, import("@sinclair/typebox").TLiteral<"expressive">]>;
            mediaMode: import("@sinclair/typebox").TUnion<[import("@sinclair/typebox").TLiteral<"typographic">, import("@sinclair/typebox").TLiteral<"geometric">, import("@sinclair/typebox").TLiteral<"photographic">, import("@sinclair/typebox").TLiteral<"illustrative">, import("@sinclair/typebox").TLiteral<"data">]>;
            typographyContrast: import("@sinclair/typebox").TUnion<[import("@sinclair/typebox").TLiteral<"restrained">, import("@sinclair/typebox").TLiteral<"contrasted">, import("@sinclair/typebox").TLiteral<"extreme">]>;
            asymmetry: import("@sinclair/typebox").TUnion<[import("@sinclair/typebox").TLiteral<"none">, import("@sinclair/typebox").TLiteral<"controlled">, import("@sinclair/typebox").TLiteral<"pronounced">]>;
        }>;
    }>;
    artistry: import("@sinclair/typebox").TObject<{
        thesis: import("@sinclair/typebox").TString;
        tensionPair: import("@sinclair/typebox").TTuple<[import("@sinclair/typebox").TString, import("@sinclair/typebox").TString]>;
        signatureMoveId: import("@sinclair/typebox").TString;
        evidenceNodeIds: import("@sinclair/typebox").TArray<import("@sinclair/typebox").TString>;
        escapeHatch: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TObject<{
            capabilityId: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TString>;
            capabilityVersion: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TInteger>;
            authored: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TObject<{
                html: import("@sinclair/typebox").TString;
                css: import("@sinclair/typebox").TString;
            }>>;
            targetNodeId: import("@sinclair/typebox").TString;
            fallbackNodeId: import("@sinclair/typebox").TString;
            justification: import("@sinclair/typebox").TString;
        }>>;
    }>;
    content: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TObject<{
        obligations: import("@sinclair/typebox").TArray<import("@sinclair/typebox").TObject<{
            id: import("@sinclair/typebox").TString;
            fact: import("@sinclair/typebox").TString;
            mustInclude: import("@sinclair/typebox").TArray<import("@sinclair/typebox").TString>;
            coverage: import("@sinclair/typebox").TUnion<[import("@sinclair/typebox").TObject<{
                nodeId: import("@sinclair/typebox").TString;
            }>, import("@sinclair/typebox").TObject<{
                declined: import("@sinclair/typebox").TString;
            }>]>;
            kind: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TUnion<[import("@sinclair/typebox").TLiteral<"statement">, import("@sinclair/typebox").TLiteral<"artifact">]>>;
            provenance: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TUnion<[import("@sinclair/typebox").TLiteral<"brief">, import("@sinclair/typebox").TLiteral<"illustrative">]>>;
        }>>;
    }>>;
    stage: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TObject<{
        regions: import("@sinclair/typebox").TArray<import("@sinclair/typebox").TObject<{
            id: import("@sinclair/typebox").TString;
            nodes: import("@sinclair/typebox").TArray<import("@sinclair/typebox").TString>;
            depth: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TUnion<import("@sinclair/typebox").TSchema[]>>;
            hold: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TUnion<import("@sinclair/typebox").TSchema[]>>;
        }>>;
    }>>;
    choreography: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TObject<{
        steps: import("@sinclair/typebox").TArray<import("@sinclair/typebox").TObject<{
            id: import("@sinclair/typebox").TString;
            target: import("@sinclair/typebox").TString;
            trigger: import("@sinclair/typebox").TUnion<[import("@sinclair/typebox").TObject<{
                region: import("@sinclair/typebox").TString;
            }>, import("@sinclair/typebox").TObject<{
                self: import("@sinclair/typebox").TLiteral<"enter">;
            }>]>;
            property: import("@sinclair/typebox").TUnion<import("@sinclair/typebox").TSchema[]>;
            from: import("@sinclair/typebox").TNumber;
            to: import("@sinclair/typebox").TNumber;
            ease: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TUnion<import("@sinclair/typebox").TSchema[]>>;
        }>>;
    }>>;
    nodes: import("@sinclair/typebox").TArray<import("@sinclair/typebox").TRecursive<import("@sinclair/typebox").TObject<{
        id: import("@sinclair/typebox").TString;
        component: import("@sinclair/typebox").TString;
        componentVersion: import("@sinclair/typebox").TInteger;
        variant: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TString>;
        props: import("@sinclair/typebox").TRecord<import("@sinclair/typebox").TString, import("@sinclair/typebox").TUnknown>;
        bindings: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TObject<{
            assets: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TRecord<import("@sinclair/typebox").TString, import("@sinclair/typebox").TObject<{
                assetId: import("@sinclair/typebox").TString;
                revision: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TInteger>;
                alt: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TString>;
                presentation: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TObject<{
                    fit: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TUnion<[import("@sinclair/typebox").TLiteral<"cover">, import("@sinclair/typebox").TLiteral<"contain">]>>;
                    focalPoint: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TObject<{
                        x: import("@sinclair/typebox").TNumber;
                        y: import("@sinclair/typebox").TNumber;
                    }>>;
                    loading: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TUnion<[import("@sinclair/typebox").TLiteral<"eager">, import("@sinclair/typebox").TLiteral<"lazy">]>>;
                    scrim: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TUnion<[import("@sinclair/typebox").TLiteral<"none">, import("@sinclair/typebox").TLiteral<"light">, import("@sinclair/typebox").TLiteral<"medium">, import("@sinclair/typebox").TLiteral<"strong">]>>;
                    blendMode: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TUnion<[import("@sinclair/typebox").TLiteral<"normal">, import("@sinclair/typebox").TLiteral<"multiply">, import("@sinclair/typebox").TLiteral<"screen">, import("@sinclair/typebox").TLiteral<"overlay">, import("@sinclair/typebox").TLiteral<"soft-light">]>>;
                }>>;
            }>>>;
        }>>;
        placement: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TUnion<import("@sinclair/typebox").TSchema[]>>;
        anchor: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TString>;
        marks: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TObject<{
            edge: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TUnion<import("@sinclair/typebox").TSchema[]>>;
            surface: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TUnion<import("@sinclair/typebox").TSchema[]>>;
            seam: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TUnion<import("@sinclair/typebox").TSchema[]>>;
            emphasis: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TUnion<import("@sinclair/typebox").TSchema[]>>;
            scroll: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TUnion<import("@sinclair/typebox").TSchema[]>>;
        }>>;
        composition: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TObject<{
            responsive: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TObject<{
                narrow: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TObject<{
                    mode: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TUnion<import("@sinclair/typebox").TSchema[]>>;
                    tracks: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TArray<import("@sinclair/typebox").TInteger>>;
                    gap: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TUnion<import("@sinclair/typebox").TSchema[]>>;
                    overlap: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TObject<{
                        z: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TInteger>;
                        x: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TUnion<import("@sinclair/typebox").TSchema[]>>;
                        y: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TUnion<import("@sinclair/typebox").TSchema[]>>;
                    }>>;
                    transform: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TObject<{
                        rotate: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TNumber>;
                        scale: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TNumber>;
                    }>>;
                    clip: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TUnion<import("@sinclair/typebox").TSchema[]>>;
                    mask: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TUnion<import("@sinclair/typebox").TSchema[]>>;
                }>>;
                medium: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TObject<{
                    mode: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TUnion<import("@sinclair/typebox").TSchema[]>>;
                    tracks: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TArray<import("@sinclair/typebox").TInteger>>;
                    gap: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TUnion<import("@sinclair/typebox").TSchema[]>>;
                    overlap: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TObject<{
                        z: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TInteger>;
                        x: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TUnion<import("@sinclair/typebox").TSchema[]>>;
                        y: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TUnion<import("@sinclair/typebox").TSchema[]>>;
                    }>>;
                    transform: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TObject<{
                        rotate: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TNumber>;
                        scale: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TNumber>;
                    }>>;
                    clip: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TUnion<import("@sinclair/typebox").TSchema[]>>;
                    mask: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TUnion<import("@sinclair/typebox").TSchema[]>>;
                }>>;
                wide: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TObject<{
                    mode: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TUnion<import("@sinclair/typebox").TSchema[]>>;
                    tracks: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TArray<import("@sinclair/typebox").TInteger>>;
                    gap: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TUnion<import("@sinclair/typebox").TSchema[]>>;
                    overlap: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TObject<{
                        z: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TInteger>;
                        x: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TUnion<import("@sinclair/typebox").TSchema[]>>;
                        y: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TUnion<import("@sinclair/typebox").TSchema[]>>;
                    }>>;
                    transform: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TObject<{
                        rotate: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TNumber>;
                        scale: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TNumber>;
                    }>>;
                    clip: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TUnion<import("@sinclair/typebox").TSchema[]>>;
                    mask: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TUnion<import("@sinclair/typebox").TSchema[]>>;
                }>>;
            }>>;
            mode: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TUnion<import("@sinclair/typebox").TSchema[]>>;
            tracks: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TArray<import("@sinclair/typebox").TInteger>>;
            gap: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TUnion<import("@sinclair/typebox").TSchema[]>>;
            overlap: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TObject<{
                z: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TInteger>;
                x: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TUnion<import("@sinclair/typebox").TSchema[]>>;
                y: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TUnion<import("@sinclair/typebox").TSchema[]>>;
            }>>;
            transform: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TObject<{
                rotate: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TNumber>;
                scale: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TNumber>;
            }>>;
            clip: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TUnion<import("@sinclair/typebox").TSchema[]>>;
            mask: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TUnion<import("@sinclair/typebox").TSchema[]>>;
        }>>;
        slots: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TRecord<import("@sinclair/typebox").TString, import("@sinclair/typebox").TArray<import("@sinclair/typebox").TThis>>>;
    }>>>;
}>;
export type PageDocumentValue = Static<typeof PageDocumentSchema>;
//# sourceMappingURL=schemas.d.ts.map
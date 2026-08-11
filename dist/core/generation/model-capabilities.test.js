import { test } from "node:test";
import assert from "node:assert/strict";
import { getModelCapabilities, supportsImageBlocks, forcedToolChoice } from "./model-config.js";
/** Run fn with a temporary env, restoring afterwards. */
function withEnv(patch, fn) {
    const saved = {};
    for (const [k, v] of Object.entries(patch)) {
        saved[k] = process.env[k];
        process.env[k] = v;
    }
    try {
        fn();
    }
    finally {
        for (const [k, v] of Object.entries(saved)) {
            if (v === undefined)
                delete process.env[k];
            else
                process.env[k] = v;
        }
    }
}
test("GLM/zai models report TEXT-ONLY (no image blocks) — the honest capability", () => {
    withEnv({
        ASA_PROVIDER: "zai", ASA_GENERATION_PROVIDER: "zai", ASA_GENERATION_MODEL: "glm-5.2",
        ZAI_API_KEY: "test-key",
    }, () => {
        const caps = getModelCapabilities("generation");
        assert.equal(caps.imageBlocks, false, "GLM via openai-completions rejects image blocks");
        assert.equal(caps.toolCall, true, "GLM can tool-call (reliability handled by call-site fallbacks)");
        assert.equal(supportsImageBlocks("generation"), false, "the vision gate is closed for GLM");
    });
});
test("a GLM 5.x model is flagged as a reasoner", () => {
    withEnv({
        ASA_PROVIDER: "zai", ASA_GENERATION_PROVIDER: "zai", ASA_GENERATION_MODEL: "glm-5.2",
        ZAI_API_KEY: "test-key",
    }, () => {
        assert.equal(getModelCapabilities("generation").reasoning, true, "glm-5.x → reasoning");
    });
});
test("GLM (openai-completions) supports FORCING a specific tool call — the OpenAI shape", () => {
    withEnv({ ASA_PROVIDER: "zai", ZAI_API_KEY: "test-key" }, () => {
        assert.equal(getModelCapabilities("critique").forceToolChoice, true, "GLM can be forced");
        assert.deepEqual(forcedToolChoice("critique", "submit_design_audit"), { type: "function", function: { name: "submit_design_audit" } }, "openai-completions tool_choice shape forces the named tool");
    });
});
test("the dedicated visual-judge role can use vision without changing a text-only generation stack", () => {
    withEnv({
        ASA_PROVIDER: "deepinfra",
        DEEPINFRA_API_KEY: "test-key",
        ASA_GENERATION_PROVIDER: "deepinfra",
        ASA_GENERATION_MODEL: "Qwen/Qwen3.5-122B-A10B",
        ASA_VISUAL_JUDGE_PROVIDER: "xai",
        ASA_VISUAL_JUDGE_MODEL: "grok-4.5",
    }, () => {
        assert.equal(getModelCapabilities("generation").imageBlocks, false);
        assert.equal(getModelCapabilities("visual-judge").imageBlocks, true);
        assert.equal(getModelCapabilities("visual-judge").forceToolChoice, true);
    });
});
test("DeepInfra Claude Sonnet 5 opens vision only for its exact allowlisted visual-judge route", () => {
    withEnv({
        ASA_PROVIDER: "deepinfra",
        DEEPINFRA_API_KEY: "test-key",
        ASA_GENERATION_PROVIDER: "deepinfra",
        ASA_GENERATION_MODEL: "Qwen/Qwen3.5-122B-A10B",
        ASA_VISUAL_JUDGE_PROVIDER: "deepinfra",
        ASA_VISUAL_JUDGE_MODEL: "anthropic/claude-sonnet-5",
    }, () => {
        assert.equal(getModelCapabilities("generation").imageBlocks, false, "default Qwen route stays closed");
        assert.equal(getModelCapabilities("visual-judge").imageBlocks, true);
        assert.equal(getModelCapabilities("visual-judge").forceToolChoice, true, "DeepInfra Anthropic transport supports named forcing");
    });
});
//# sourceMappingURL=model-capabilities.test.js.map
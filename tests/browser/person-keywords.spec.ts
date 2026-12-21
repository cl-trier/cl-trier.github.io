import { expect, test } from "@playwright/test";
import { withPersonKeywords } from "../../src/lib/person-keywords";
import { canonicalTopics } from "../../src/lib/search";

test("person keywords come from source even when cached data is missing or stale", () => {
    const source = `---
keywords:
  - interpretability
  - social-simulation
---
This biography mentions knowledge graphs and narrative analysis.
`;

    expect(withPersonKeywords({ data: {} }, source).data.keywords).toEqual([
        "interpretability",
        "social-simulation",
    ]);
    expect(withPersonKeywords({ data: { keywords: ["knowledge-graphs"] } }, source).data.keywords).toEqual([
        "interpretability",
        "social-simulation",
    ]);
});

test("missing and invalid keyword metadata are handled explicitly", () => {
    expect(withPersonKeywords({ data: { keywords: ["old"] } }, "---\nname: Example\n---\n").data.keywords).toEqual([]);
    expect(() => withPersonKeywords({ data: {} }, "---\nkeywords: invalid\n---\n")).toThrow();
});

test("topic canonicalization does not hide broad topics", () => {
    const topics = ["natural-language-understanding", "language-models", "model-evaluation", "social-media"];
    expect(canonicalTopics(topics)).toEqual(topics);
});

test("topic canonicalization unifies spaced and hyphenated names", () => {
    expect(canonicalTopics(["Social Simulation", "social-simulation", "explainable ai"])).toEqual([
        "social-simulation",
        "interpretability",
    ]);
});

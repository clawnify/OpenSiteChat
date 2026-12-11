import { describe, expect, it } from "vitest";
import { cleanPage, MAX_QUESTIONS, parseQuestions, pickQuestions, questionsFor } from "./questions.js";

describe("cleanPage", () => {
  it("keeps only the path, the way the widget compares it", () => {
    expect(cleanPage("/vacatures")).toBe("/vacatures");
    expect(cleanPage("vacatures/")).toBe("/vacatures");
    expect(cleanPage("https://www.Acme.nl/Vacatures/?ref=x#top")).toBe("/vacatures");
    expect(cleanPage("acme.nl/over-ons")).toBe("/over-ons");
    expect(cleanPage("https://acme.nl")).toBe("/");
    expect(cleanPage("/")).toBe("/");
    expect(cleanPage("  ")).toBe("");
  });
});

describe("parseQuestions", () => {
  it("reads the old shape, plain strings, as questions for every page", () => {
    expect(parseQuestions('["Wat kost het?","Hoe werkt het?"]')).toEqual([
      { text: "Wat kost het?", pages: [] },
      { text: "Hoe werkt het?", pages: [] },
    ]);
  });

  it("cleans pages, drops empty questions, and survives junk", () => {
    expect(parseQuestions([{ text: " Jobs? ", pages: ["/Jobs/", "/jobs", ""] }, { text: "  " }, 7, null])).toEqual([
      { text: "Jobs?", pages: ["/jobs"] },
    ]);
    expect(parseQuestions("not json")).toEqual([]);
    expect(parseQuestions({ text: "x" })).toEqual([]);
  });

  it("keeps no more than the owner may have", () => {
    expect(parseQuestions(Array.from({ length: 40 }, (_, i) => `Q${i}`))).toHaveLength(MAX_QUESTIONS);
  });
});

describe("questionsFor", () => {
  it("falls back so the widget is never blank", () => {
    expect(questionsFor("[]")).toHaveLength(3);
    expect(questionsFor(null)).toHaveLength(3);
    expect(questionsFor("not json")).toHaveLength(3);
  });

  it("uses what the owner wrote when there is any", () => {
    expect(questionsFor('["Do you ship to Belgium?"]')).toEqual([{ text: "Do you ship to Belgium?", pages: [] }]);
  });
});

describe("pickQuestions", () => {
  const list = [
    { text: "Stuck window?", pages: [] },
    { text: "Which jobs are open?", pages: ["/vacatures"] },
    { text: "Repair request?", pages: [] },
    { text: "For property managers?", pages: ["/beheerders", "/"] },
    { text: "Phone number?", pages: [] },
    { text: "Do I need to do anything?", pages: [] },
  ];

  it("shows three everywhere-questions, in the owner's order, on an ordinary page", () => {
    expect(pickQuestions(list, "/over-ons", 3)).toEqual(["Stuck window?", "Repair request?", "Phone number?"]);
  });

  it("puts the questions written for this page first", () => {
    expect(pickQuestions(list, "/vacatures", 3)).toEqual(["Which jobs are open?", "Stuck window?", "Repair request?"]);
  });

  it("matches pages under a listed page, and ignores case and a trailing slash", () => {
    expect(pickQuestions(list, "/Vacatures/monteur/", 3)[0]).toBe("Which jobs are open?");
    expect(pickQuestions(list, "/vacatures-oud", 3)).not.toContain("Which jobs are open?");
  });

  it("treats / as the home page alone, not every page", () => {
    expect(pickQuestions(list, "/", 3)[0]).toBe("For property managers?");
    expect(pickQuestions(list, "", 3)[0]).toBe("For property managers?");
    expect(pickQuestions(list, "/over-ons", 3)).not.toContain("For property managers?");
  });

  it("can show fewer than three when the owner wrote fewer", () => {
    expect(pickQuestions([{ text: "Only one", pages: [] }], "/", 3)).toEqual(["Only one"]);
    expect(pickQuestions([{ text: "Jobs only", pages: ["/vacatures"] }], "/", 3)).toEqual([]);
  });
});

// @vitest-environment node
import { MAX_MESSAGE, feedbackIssue } from "./feedback";
import { MatchError } from "./match";

describe("feedback issues", () => {
  it("titles the issue by kind and first line, and labels it", () => {
    const i = feedbackIssue({ kind: "bug", message: "The bridge cannot be crossed\nwhen my scouts stand on it." });
    expect(i.title).toBe("Bug: The bridge cannot be crossed");
    expect(i.labels).toEqual(["bug"]);
    expect(i.body).toContain("> The bridge cannot be crossed\n> when my scouts stand on it.");
    expect(feedbackIssue({ kind: "idea", message: "More maps" }).labels).toEqual(["enhancement"]);
    expect(feedbackIssue({ kind: "nonsense", message: "Hello there" }).title).toBe("Feedback: Hello there");
  });

  it("shortens long titles and messages", () => {
    const i = feedbackIssue({ message: "x".repeat(5000) });
    expect(i.title.length).toBeLessThanOrEqual("Feedback: ".length + 58);
    expect(i.body.split("\n")[0].length).toBe(2 + MAX_MESSAGE);
  });

  it("refuses empty messages and bots", () => {
    expect(() => feedbackIssue({ message: "  " })).toThrow(MatchError);
    expect(() => feedbackIssue({ message: 42 })).toThrow(MatchError);
    expect(() => feedbackIssue({ message: "Buy now", website: "spam.example" })).toThrow(MatchError);
  });

  it("pings nobody and keeps the details table intact", () => {
    const i = feedbackIssue({
      message: "Thanks @someone!",
      context: { screen: "game", mode: "online | async", round: 3, userAgent: "Agent\n<script>" },
    });
    expect(i.body).not.toMatch(/@someone/);
    expect(i.body).toContain("| Mode | online \\| async |");
    expect(i.body).toContain("| Round | 3 |");
    expect(i.body).toContain("| Browser | Agent <script> |");
    expect(feedbackIssue({ message: "No details" }).body).not.toContain("<details>");
  });
});

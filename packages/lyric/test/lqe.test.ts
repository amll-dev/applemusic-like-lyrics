import { describe, expect, it } from "vitest";
import { parseLqe, stringifyLqe } from "../src/formats/lqe";
import { createLine, createWord } from "../src/utils";

describe("lqe", () => {
	it("parses lyrics, translations and romanizations", () => {
		const lines = parseLqe(`[Lyricify Quick Export]
[version:1.0]

[lyrics: format@Lyricify Syllable]
[4]Hello (1000,500)there(1500,500)
[4]World(2000,500)

[translation: format@LRC]
[00:01.000]T1
[00:02.000]T2

[pronunciation: format@LRC, language@romaji]
[00:02.000]R2`);

		expect(lines.map((line) => line.translatedLyric)).toEqual(["T1", "T2"]);
		expect(lines.map((line) => line.romanLyric)).toEqual(["", "R2"]);
	});

	it("keeps the other translations when one has no matching line", () => {
		const lines = parseLqe(`[lyrics: format@Lyricify Syllable]
[4]Hello(1000,500)
[4]World(2000,500)

[translation: format@LRC]
[00:00.000]Translated by someone
[00:01.000]T1
[00:01.700]No such line
[00:02.000]T2`);

		expect(lines.map((line) => line.translatedLyric)).toEqual(["T1", "T2"]);
	});

	it("matches translations of lines that start at the same time in order", () => {
		const lines = parseLqe(`[lyrics: format@Lyricify Syllable]
[4]Main(1000,500)
[7]Background(1000,500)

[translation: format@LRC]
[00:01.000]T1
[00:01.000]T2`);

		expect(lines.map((line) => line.translatedLyric)).toEqual(["T1", "T2"]);
	});

	it("keeps the order when a line with the same time has no translation", () => {
		const lines = parseLqe(`[lyrics: format@Lyricify Syllable]
[4]First(1000,500)
[5]Second(900,500)
[4]Third(1000,500)

[translation: format@LRC]
[00:00.900]T2
[00:01.000]T3`);

		expect(lines.map((line) => line.translatedLyric)).toEqual(["", "T2", "T3"]);
	});

	it("round-trips translations when a line starts before its first word", () => {
		const lines = [1000, 3000, 5000].map((startTime, index) =>
			createLine({
				startTime,
				endTime: startTime + 1000,
				words: [
					createWord({
						word: "la",
						startTime: startTime + index * 100,
						endTime: startTime + 1000,
					}),
				],
				translatedLyric: `T${index + 1}`,
				romanLyric: `R${index + 1}`,
			}),
		);

		const parsed = parseLqe(stringifyLqe(lines));

		expect(parsed.map((line) => line.translatedLyric)).toEqual([
			"T1",
			"T2",
			"T3",
		]);
		expect(parsed.map((line) => line.romanLyric)).toEqual(["R1", "R2", "R3"]);
	});
});

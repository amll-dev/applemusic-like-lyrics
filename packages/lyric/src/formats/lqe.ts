/**
 * @fileoverview Lyricify Quick Export（LQE）格式解析与生成。
 * 该格式本质是组合格式：`lyrics` 部分使用 LYS；`translation`/`pronunciation` 部分使用 LRC。
 *
 * 格式示例：
 * [Lyricify Quick Export]
 * [version:1.0]
 *
 * [lyrics: format@Lyricify Syllable]
 * [4]A(365,350)ni(715,307)ro(1022,312)dham (1334,419)a(3203,337)nut(3540,350)pā(3890,306)dam(4196,382)
 *
 * [translation: format@LRC]
 * [00:00.365]不生亦不灭
 *
 * [pronunciation: format@LRC, language@romaji]
 * [00:00.365]阿难罗昙 阿耨钵昙
 */
import type { LyricLine } from "../types";
import { formatTime, normalizeTimestamp, parseTime } from "../utils";
import { parseLys, stringifyLys } from "./lys";

type AttrType = "translatedLyric" | "romanLyric";

interface HeaderMatch {
	index: number;
	type: "lyric" | "translation" | "romanization" | "unknown";
}

function parseAttr(
	attr: AttrType,
	headerMatches: HeaderMatch[],
	rawLines: string[],
	lines: LyricLine[],
): void {
	const headerIndex = headerMatches.findIndex((item) => {
		if (attr === "translatedLyric") return item.type === "translation";
		return item.type === "romanization";
	});
	if (headerIndex === -1) return;

	const timeRegex = /^\[((?:\d+:)*\d+(?:\.\d+)?)\](.*)$/;
	// 按时间匹配，而非按顺序逐行匹配，这样一行没有对应歌词时不会影响后面的行
	// 多行可能同时开始，因此优先匹配上一个匹配行之后的行，以保持原有顺序
	const matched = new Set<number>();
	let nextIndex = 0;
	for (const rawLine of rawLines.slice(
		headerMatches[headerIndex].index + 1,
		headerMatches[headerIndex + 1].index,
	)) {
		const match = rawLine.trim().match(timeRegex);
		if (!match) continue;
		const [, timeStr, text] = match;
		const time = parseTime(timeStr);
		const isCandidate = (line: LyricLine, index: number) =>
			line.startTime === time && !matched.has(index);
		let index = lines.findIndex(
			(line, i) => i >= nextIndex && isCandidate(line, i),
		);
		if (index === -1) index = lines.findIndex(isCandidate);
		if (index === -1) continue;
		lines[index][attr] = text;
		matched.add(index);
		nextIndex = index + 1;
	}
}

/**
 * 解析 LQE 格式的歌词字符串
 * @param lqe 歌词字符串
 * @returns 成功解析出来的歌词
 */
export function parseLqe(lqe: string): LyricLine[] {
	const lines = lqe
		.split(/\r?\n/)
		.map((line) => line.trim())
		.filter((line) => line.length > 0);

	const headerRegex = /^\[([a-zA-Z]+):.+\]$/;
	const headerMatches: HeaderMatch[] = [];
	lines.forEach((line, index) => {
		const match = line.match(headerRegex);
		if (!match) return;
		const [, type] = match;
		if (type === "lyrics") headerMatches.push({ index, type: "lyric" });
		else if (type === "translation")
			headerMatches.push({ index, type: "translation" });
		else if (type === "pronunciation")
			headerMatches.push({ index, type: "romanization" });
		else headerMatches.push({ index, type: "unknown" });
	});
	headerMatches.push({ index: lines.length, type: "unknown" });

	const lyricHeaderIndex = headerMatches.findIndex(
		(item) => item.type === "lyric",
	);
	if (lyricHeaderIndex === -1) return [];

	const lyricLines = lines.slice(
		headerMatches[lyricHeaderIndex].index + 1,
		headerMatches[lyricHeaderIndex + 1].index,
	);
	const parsedLines = parseLys(lyricLines.join("\n"));

	parseAttr("translatedLyric", headerMatches, lines, parsedLines);
	parseAttr("romanLyric", headerMatches, lines, parsedLines);

	return parsedLines;
}

function stringifyAttr(lines: LyricLine[], attr: AttrType): string | null {
	const header =
		attr === "translatedLyric"
			? "[translation: format@LRC]"
			: "[pronunciation: format@LRC, language@romaji]";
	const contentLines = lines
		.map((line) => {
			const value = line[attr];
			if (!value) return null;
			// LYS 不记录行的开始时间，解析时取第一个单词的开始时间，此处须与其一致
			const startTime = line.words[0]?.startTime ?? line.startTime;
			return `[${formatTime(normalizeTimestamp(startTime))}]${value}`;
		})
		.filter((line): line is string => line !== null);
	if (contentLines.length === 0) return null;
	return [header, ...contentLines].join("\n");
}

/**
 * 将歌词数组转换为 LQE 格式的字符串
 * @param lines 歌词数组
 * @returns LQE 格式的字符串
 */
export function stringifyLqe(lines: LyricLine[]): string {
	const header = "[Lyricify Quick Export]\n[version:1.0]";
	const lyricSection = `[lyrics: format@Lyricify Syllable]\n${stringifyLys(lines)}`;
	const translationSection = stringifyAttr(lines, "translatedLyric");
	const romanizationSection = stringifyAttr(lines, "romanLyric");
	const body = [lyricSection, translationSection, romanizationSection]
		.filter((section): section is string => section !== null)
		.join("\n\n\n");
	return [header, body].join("\n\n");
}

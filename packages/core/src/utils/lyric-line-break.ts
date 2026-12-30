import { isCJK } from "./is-cjk.ts";

export interface ChildNodeInfo {
	width: number;
	text: string;
	isSpace: boolean;
}

/**
 * 单个词超过容器宽度时的大惩罚倍数
 */
const OVERFLOW_PENALTY_MULTIPLIER = 1000;
/**
 * 截断 CJK 词组边界的惩罚比例
 *
 * 相对于容器宽度
 */
const CJK_BREAK_PENALTY_RATIO = 0.15;
/**
 * 相邻词组含单字 CJK 词时的惩罚比例
 */
const SINGLE_CHAR_CJK_BREAK_PENALTY_RATIO = 0.35;
/**
 * 截断普通文本（非空格、非 CJK 词界）的惩罚比例
 */
const NORMAL_BREAK_PENALTY_RATIO = 0.5;
/**
 * 在空格处断开的奖励比例
 */
const SPACE_BREAK_REWARD_RATIO = 0.4;
/**
 * 在标点符号处断开的奖励比例
 *
 * 比空格更高以便优先一点在标点处换行
 */
const PUNCTUATION_BREAK_REWARD_RATIO = 0.6;
/**
 * 在标点符号处断开时使用的字符集（拉丁与 CJK 通用）
 */
const PUNCTUATION_REGEX = /[,;:!?，。；：！？、）】》」』’”)[\]}>~…]$/;
/**
 * 在 RTL 行内额外把阿拉伯文标点与右引号计入断行奖励的字符集
 *
 * U+060C `،`（阿拉伯逗号）、U+061B `؛`（阿拉伯分号）、U+061F `؟`（阿拉伯问号）
 * 与 `»` 在拉丁文本里几乎不出现，但在阿拉伯字母体系的行内是最高频的断句位置。
 *
 * 该集合只在 {@link CalcBalancedBreaksOptions.rtl} 为真时启用，LTR 行继续沿用
 * {@link PUNCTUATION_REGEX}，以免改变既有拉丁/CJK 歌词的断行结果。
 */
const RTL_PUNCTUATION_REGEX =
	/[,;:!?،؛؟»，。；：！？、）】》」』’”)[\]}>~…]$/;

/**
 * 断行计算的额外选项
 */
export interface CalcBalancedBreaksOptions {
	/**
	 * 当前行是否为从右往左（RTL）排版
	 *
	 * 仅在为 `true` 时把阿拉伯文标点计入断行奖励；省略时等价于 LTR，
	 * 与未引入该选项前的行为完全一致
	 */
	rtl?: boolean;
}

/**
 * 计算平均行长度的断点位置
 * @param children 子节点信息
 * @param containerWidth 容器可用内容宽度
 * @param fullText 完整的行文本
 * @param segmenter 预创建的 Intl.Segmenter 分词器
 * @param options 断行选项（目前仅行方向）
 * @returns 需要在其前面插入 `<br>` 的子节点索引数组，升序
 */
export function calcBalancedBreaks(
	children: ChildNodeInfo[],
	containerWidth: number,
	fullText: string,
	segmenter: Intl.Segmenter,
	options: CalcBalancedBreaksOptions = {},
): number[] {
	const n = children.length;
	if (n === 0 || containerWidth <= 0) {
		return [];
	}

	const punctuationRegex = options.rtl
		? RTL_PUNCTUATION_REGEX
		: PUNCTUATION_REGEX;

	// 计算哪里是 CJK 词组的边界
	const cjkBoundaries = new Set<number>();
	const singleCharCjkBoundaries = new Set<number>();
	let offset = 0;
	let prevIsSingleCjkWord = false;
	for (const { segment, isWordLike } of segmenter.segment(fullText)) {
		const chars = [...segment];
		const isSingleCjkWord =
			!!isWordLike && chars.length === 1 && isCJK(chars[0]);
		if (offset > 0 && isWordLike) {
			if (chars.some((ch) => isCJK(ch))) {
				cjkBoundaries.add(offset);
				if (prevIsSingleCjkWord || isSingleCjkWord) {
					singleCharCjkBoundaries.add(offset);
				}
			}
		}
		offset += segment.length;
		prevIsSingleCjkWord = isSingleCjkWord;
	}

	// 计算前缀宽和字符偏移量用于快速查询
	const charOffsets = new Int32Array(n + 1);
	const prefixWidth = new Float64Array(n + 1);
	for (let i = 0; i < n; i++) {
		charOffsets[i + 1] = charOffsets[i] + children[i].text.length;
		prefixWidth[i + 1] = prefixWidth[i] + children[i].width;
	}

	if (prefixWidth[n] <= containerWidth) {
		return [];
	}

	/**
	 * dp[i] 表示将 index i 到 n-1 的节点进行排版的最小代价
	 */
	const dp = new Float64Array(n + 1).fill(Number.POSITIVE_INFINITY);
	const nextBreak = new Int32Array(n + 1).fill(-1);
	dp[n] = 0;

	const PENALTY_CJK = (containerWidth * CJK_BREAK_PENALTY_RATIO) ** 2;
	const PENALTY_SINGLE_CHAR_CJK =
		(containerWidth * SINGLE_CHAR_CJK_BREAK_PENALTY_RATIO) ** 2;
	const PENALTY_NORMAL = (containerWidth * NORMAL_BREAK_PENALTY_RATIO) ** 2;

	for (let i = n - 1; i >= 0; i--) {
		for (let j = i + 1; j <= n; j++) {
			const w = prefixWidth[j] - prefixWidth[i];

			let lineCost = 0;

			if (w > containerWidth) {
				if (j === i + 1) {
					// 单个无法分割的词自身就比容器宽，被迫独立成行，给大惩罚
					lineCost = (w - containerWidth) ** 2 * OVERFLOW_PENALTY_MULTIPLIER;
				} else {
					// 行内包含多个超过物理宽度的词就跳过
					continue;
				}
			} else {
				// 迫使所有行的长度方差最小化
				lineCost = (containerWidth - w) ** 2;
			}

			let breakPenalty = 0;
			if (j < n) {
				const prevChild = children[j - 1];

				// 优先级：标点 > 空格 > CJK 词界 > 单字相邻 CJK 词界 > 普通文本
				if (punctuationRegex.test(prevChild.text)) {
					breakPenalty = -(
						(containerWidth * PUNCTUATION_BREAK_REWARD_RATIO) **
						2
					);
				} else if (prevChild.isSpace) {
					breakPenalty = -((containerWidth * SPACE_BREAK_REWARD_RATIO) ** 2);
				} else if (cjkBoundaries.has(charOffsets[j])) {
					breakPenalty = singleCharCjkBoundaries.has(charOffsets[j])
						? PENALTY_SINGLE_CHAR_CJK
						: PENALTY_CJK;
				} else {
					breakPenalty = PENALTY_NORMAL;
				}
			}

			const totalCost = lineCost + breakPenalty + dp[j];

			if (totalCost < dp[i]) {
				dp[i] = totalCost;
				nextBreak[i] = j;
			}
		}
	}

	const breaks: number[] = [];
	let curr = 0;
	while (curr < n) {
		curr = nextBreak[curr];
		if (curr > 0 && curr < n) {
			breaks.push(curr);
		}
	}

	return breaks;
}

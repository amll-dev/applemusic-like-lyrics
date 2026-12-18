import type { LineMaskAnimator, MaskContext, MaskTargetWord } from "./types.ts";
import { generateFadeGradient } from "./utils.ts";

/**
 * 使用 CSS calc() 表达式为行内所有单词应用逐词点亮的遮罩样式
 *
 * 运行环境不支持 Web Animations 驱动 mask-position 时的回退方案，
 * 依赖播放器在每帧更新 `--amll-player-time` CSS 变量来驱动遮罩移动，
 * 因此无需外部调度任何动画
 */
export class CalcMaskAnimator implements LineMaskAnimator {
	constructor(
		private readonly words: ReadonlyArray<MaskTargetWord>,
		private readonly context: MaskContext,
	) {}

	public apply(): void {
		for (const word of this.words) {
			const {
				mainElement: wordEl,
				width: textWidth,
				padding: paddingLeft,
				height,
				startTime,
				endTime,
			} = word;

			const totalWordWidth = textWidth + paddingLeft * 2;
			const fadeWidth = height * this.context.wordFadeWidth;
			const [maskImage, totalAspect] = generateFadeGradient(
				fadeWidth / totalWordWidth,
			);
			const totalAspectStr = `${totalAspect * 100}% 100%`;

			// 行程必须覆盖整个渐变遮罩：从右侧完全在元素外（-totalWidth）移动到 0。
			// 少算 padding/fade 会让首字预先点亮、末字永远停在渐变尾部。
			const duration = Math.max(Math.abs(endTime - startTime), 1);
			const totalWidth = totalWordWidth + fadeWidth;
			const speed = totalWidth / duration;
			const minOffset = -totalWidth;
			const startPos = minOffset;

			const maskPos = `clamp(${minOffset}px, ${startPos}px + (var(--amll-player-time) - ${startTime}) * ${speed}px, 0px) 0px`;

			Object.assign(wordEl.style, {
				maskImage,
				webkitMaskImage: maskImage,
				maskRepeat: "no-repeat",
				webkitMaskRepeat: "no-repeat",
				maskSize: totalAspectStr,
				webkitMaskSize: totalAspectStr,
				maskPosition: maskPos,
				webkitMaskPosition: maskPos,
			});
		}
	}

	public setCurrentTime(_timeRelative: number, _isPlaying: boolean): void {}
	public pause(): void {}
	public resume(): void {}

	public dispose(): void {
		for (const word of this.words) {
			const wordEl = word.mainElement;
			if (wordEl) {
				["mask", "-webkit-mask"].forEach((prop) => {
					wordEl.style.removeProperty(prop);
				});
			}
		}
	}
}

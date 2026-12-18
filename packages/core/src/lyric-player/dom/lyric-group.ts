import { LyricLineGroupBase } from "#lyric/base/group.ts";
import styles from "#styles/lyric-player.module.css";
import { clamp01 } from "#utils/clamp.ts";
import type { DomLyricPlayer } from ".";
import type { LyricLineEl } from "./lyric-line.ts";

/** 每一行歌词组的上下留白总和，单位为主字号 em */
const GROUP_PADDING_EM = 0.4;
/** 主歌词与背景人声同时参与布局时的间距，单位为主字号 em */
const GROUP_GAP_EM = 0.3;
/** 背景人声静止时的相对不透明度 */
const BG_OPACITY = 0.4;

interface GroupMetrics {
	mainTop: number;
	bgTop: number;
	height: number;
	shouldBgFirst: boolean;
}

/**
 * 歌词组的 DOM 呈现层。
 *
 * 分组只属于 JS 的逻辑与几何模型；DOM 中不再存在逐组的 wrapper 元素。
 * 主歌词与背景人声是直接挂在播放器下的扁平 LyricLineEl 叶子，本类只把
 * 逻辑组的弹簧状态和组内相对位置写入各自叶子，不参与浏览器文档流排版。
 */
export class LyricLineGroup extends LyricLineGroupBase<LyricLineEl> {
	private mainSize: [number, number] = [0, 0];
	private bgSize: [number, number] = [0, 0];
	private metrics: GroupMetrics = {
		mainTop: 0,
		bgTop: 0,
		height: 0,
		shouldBgFirst: false,
	};
	private lastBgIsHidden?: boolean;
	private lastMainFilter = "";
	private lastBgFilter = "";

	constructor(
		public lyricPlayer: DomLyricPlayer,
		mainLine: LyricLineEl,
	) {
		super(mainLine);
		this.posY.setPosition(window.innerHeight * 2);
		lyricPlayer.resizeObserver.observe(mainLine.getElement());
	}

	/** 已测得主行尺寸时返回外层的显式布局高度；尚未测得时由 LayoutCalculator 使用估算值。 */
	public getLayoutHeight(): number | undefined {
		return this.mainSize[1] > 0 ? this.metrics.height : undefined;
	}

	/** 接收主行叶子的真实边框盒尺寸。 */
	public onMainSizeChange(size: [number, number]): void {
		this.mainSize = size;
		this.mainLine.onLineSizeChange(size);
		if (this.updateMetrics()) {
			this.isUiDirty = true;
		}
	}

	/** 接收背景行叶子的真实边框盒尺寸。 */
	public onBgSizeChange(size: [number, number]): void {
		if (!this.bgLine) return;
		this.bgSize = size;
		this.bgLine.onLineSizeChange(size);
		if (this.updateMetrics()) {
			this.isUiDirty = true;
		}
	}

	/** 根据测得的叶子尺寸与当前呈现状态重新计算组内几何。纯 JS 派生，无 DOM 读。 */
	private updateMetrics(): boolean {
		const mainHeight = this.mainSize[1];
		if (mainHeight <= 0) return false;

		const hasBg = Boolean(this.bgLine);
		const em = this.lyricPlayer.baseFontSize || 24;
		const padding = GROUP_PADDING_EM * em;
		const gap = GROUP_GAP_EM * em;
		const shouldBgFirst =
			hasBg &&
			!this.lyricPlayer.getAlwaysPostpositionBackground() &&
			this.isBgFirst;
		const bgHeight = hasBg ? this.bgSize[1] : 0;
		// 置顶背景始终参与纵向排布；后置背景仅在高亮时展开。暂停时所有背景人声
		// 都需要像原来的暂停布局那样占据空间，因此也参与。
		const bgInFlow =
			hasBg &&
			(shouldBgFirst || this.isActive || !this.lyricPlayer.getIsPlaying());
		const mainTop = padding / 2 + (shouldBgFirst ? bgHeight + gap : 0);
		const bgTop = shouldBgFirst ? padding / 2 : mainTop + mainHeight + gap;
		const height = padding + mainHeight + (bgInFlow ? bgHeight + gap : 0);

		const previous = this.metrics;
		if (
			previous.mainTop === mainTop &&
			previous.bgTop === bgTop &&
			previous.height === height &&
			previous.shouldBgFirst === shouldBgFirst
		) {
			return false;
		}

		this.metrics = { mainTop, bgTop, height, shouldBgFirst };
		this.lyricPlayer.onGroupLayoutHeightChanged(this, height);
		return true;
	}

	public override setTransform(
		top: number,
		immediate: boolean,
		delay: number,
		isActive: boolean,
		opacity: number,
		blur: number,
		inBrightnessWindow: boolean,
	): void {
		super.setTransform(
			top,
			immediate,
			delay,
			isActive,
			opacity,
			blur,
			inBrightnessWindow,
		);
		this.updateMetrics();
	}

	public show(): void {
		this.mountLeaf(this.mainLine);
		if (this.bgLine) this.mountLeaf(this.bgLine);
		this.mainLine.show();
		this.bgLine?.show();
	}

	private mountLeaf(line: LyricLineEl): void {
		const element = line.getElement();
		if (!element.parentElement) {
			const playerEl = this.lyricPlayer.getElement();
			const groups = this.lyricPlayer.currentLyricGroups;
			let referenceNode: HTMLElement | null = null;
			for (let i = this.orderIndex + 1; i < groups.length; i++) {
				const other = groups[i];
				const candidates = [
					other.mainLine.getElement(),
					other.bgLine?.getElement(),
				];
				const mounted = candidates.find(
					(candidate) => candidate?.parentElement === playerEl,
				);
				if (mounted) {
					referenceNode = mounted;
					break;
				}
			}
			playerEl.insertBefore(element, referenceNode);
		}
		this.lyricPlayer.resizeObserver.observe(element);
	}

	public hide(): void {
		for (const line of [this.mainLine, this.bgLine]) {
			if (!line) continue;
			const element = line.getElement();
			line.hide();
			this.lyricPlayer.resizeObserver.unobserve(element);
			element.remove();
		}
	}

	public override commitChanges(): void {
		if (this.isInRenderRange()) {
			this.show();
			super.commitChanges();
		} else {
			this.hide();
		}
	}

	private setFilter(element: HTMLElement, filter: string, isBg: boolean): void {
		const previous = isBg ? this.lastBgFilter : this.lastMainFilter;
		if (previous === filter) return;
		if (isBg) this.lastBgFilter = filter;
		else this.lastMainFilter = filter;
		element.style.filter = filter;
	}

	/** 将逻辑组的当前弹簧位置与呈现状态写到各叶子；不创建任何容器元素。 */
	protected override renderStyles(): void {
		const currentY = this.posY.getCurrentPosition();
		const mainEl = this.mainLine.getElement();
		const mainY = currentY + this.metrics.mainTop;
		mainEl.style.translate = `0px ${mainY.toFixed(2)}px`;
		mainEl.style.opacity = String(this.opacity);
		const blur = Math.min(5, this.blur);
		const filter = blur > 0.01 ? `blur(${blur.toFixed(2)}px)` : "none";
		this.setFilter(mainEl, filter, false);

		const bg = this.bgLine;
		if (!bg) return;
		const bgEl = bg.getElement();
		const slideY = this.bgSlideY.getCurrentPosition();
		const bgHeight = this.bgSize[1] || 0;
		const activeProgress = clamp01(1 - Math.abs(slideY) / 80);
		bg.setPresentationScale(0.8 + activeProgress * 0.2);
		const bgY = currentY + this.metrics.bgTop + (slideY / 100) * bgHeight;
		bgEl.style.translate = `0px ${bgY.toFixed(2)}px`;
		const bgVisible = !this.lyricPlayer.getIsPlaying() || this.isActive;
		bgEl.style.opacity = bgVisible ? String(this.opacity * BG_OPACITY) : "0";
		this.setFilter(bgEl, filter, true);

		const targetHiddenY = this.metrics.shouldBgFirst ? 80 : -80;
		const isHidden = Math.abs(slideY - targetHiddenY) < 0.1 && !this.isActive;
		if (this.lastBgIsHidden !== isHidden) {
			this.lastBgIsHidden = isHidden;
			bgEl.classList.toggle(styles.bgLineHidden, isHidden);
		}
	}

	public override isInRenderRange(includeOverscan = true): boolean {
		const top = this.posY.getCurrentPosition();
		const height = this.lyricPlayer.getLineHeight(this.orderIndex);
		const viewportHeight = this.lyricPlayer.size[1];
		if (viewportHeight <= 0 || height <= 0) return false;
		const overscan = includeOverscan ? this.lyricPlayer.getOverscanPx() : 0;
		return top < viewportHeight + overscan && top + height > -overscan;
	}

	public addBgLine(bgLine: LyricLineEl): void {
		if (this.bgLine) {
			this.lyricPlayer.resizeObserver.unobserve(this.bgLine.getElement());
			this.bgLine.dispose();
		}
		this.bgLine = bgLine;
		this.bgSize = [0, 0];
		this.lastBgIsHidden = undefined;
		this.lastBgFilter = "";

		// 需要对比第一个词的开始时间而不是行起始时间，因为行的起始时间已经被
		// `syncMainAndBackgroundLines` 同步过了
		const bgStartTime =
			bgLine.getLine().words[0]?.startTime ?? bgLine.getLine().startTime;
		const mainStartTime =
			this.mainLine.getLine().words[0]?.startTime ??
			this.mainLine.getLine().startTime;
		this.isBgFirst = bgStartTime < mainStartTime;

		if (this.mainLine.getLine().isDuet) {
			bgLine.getElement().classList.add(styles.lyricDuetLine);
		}
		this.lyricPlayer.lyricGroupElementMap.set(bgLine.getElement(), this);
		this.lyricPlayer.resizeObserver.observe(bgLine.getElement());
	}

	public override dispose(): void {
		super.dispose();
		this.lyricPlayer.resizeObserver.unobserve(this.mainLine.getElement());
		if (this.bgLine) {
			this.lyricPlayer.lyricGroupElementMap.delete(this.bgLine.getElement());
			this.lyricPlayer.resizeObserver.unobserve(this.bgLine.getElement());
		}
	}
}

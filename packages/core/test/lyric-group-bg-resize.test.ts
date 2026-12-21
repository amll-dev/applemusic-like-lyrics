// @vitest-environment happy-dom

import { describe, expect, it, vi } from "vitest";
import { LyricLineGroup } from "#lyric/dom/lyric-group.ts";

function createLeaf(isBG: boolean, text: string) {
	const element = document.createElement("div");
	const onLineSizeChange = vi.fn();
	const line = {
		startTime: isBG ? 100 : 1000,
		endTime: 2000,
		isBG,
		words: [{ word: text, startTime: isBG ? 100 : 1000, endTime: 2000 }],
	};
	return {
		element,
		getElement: () => element,
		onLineSizeChange,
		getLine: () => line,
		setTransform: vi.fn(),
		show: vi.fn(),
		hide: vi.fn(),
		update: vi.fn(),
		commitChanges: vi.fn(),
		dispose: vi.fn(() => element.remove()),
		get isBG() {
			return isBG;
		},
	};
}

function createHarness(options: { withBg?: boolean; bgFirst?: boolean } = {}) {
	let alwaysPostposition = false;
	let playing = true;
	let lineHeight = 0;
	const onGroupLayoutHeightChanged = vi.fn(
		(_group: unknown, height: number) => {
			lineHeight = height;
		},
	);
	const leafSpy = { observe: vi.fn(), unobserve: vi.fn() };
	const groupMap = new WeakMap<Element, unknown>();
	const player = {
		baseFontSize: 20,
		currentLyricGroups: [] as LyricLineGroup[],
		getElement: () => document.createElement("div"),
		resizeObserver: leafSpy,
		lyricGroupElementMap: groupMap,
		getEnableSpring: () => true,
		getEnableScale: () => true,
		getIsPlaying: () => playing,
		getAlwaysPostpositionBackground: () => alwaysPostposition,
		getLineHeight: () => lineHeight,
		getOverscanPx: () => 300,
		getElementSize: () => [600, 800],
		size: [600, 800] as [number, number],
		onGroupLayoutHeightChanged,
	};
	// The real DOM player exposes its size through this property.
	Object.defineProperty(player, "size", { value: [600, 800] });
	const main = createLeaf(false, "main");
	const group = new LyricLineGroup(player as never, main as never);
	player.currentLyricGroups.push(group);
	if (options.withBg) {
		const bg = createLeaf(true, "bg");
		if (options.bgFirst) {
			main.getLine().words[0].startTime = 2000;
			main.getLine().startTime = 2000;
			bg.getLine().words[0].startTime = 100;
		} else {
			bg.getLine().words[0].startTime = 1500;
		}
		group.addBgLine(bg as never);
	}
	return {
		group,
		player,
		main,
		onGroupLayoutHeightChanged,
		setAlwaysPostposition: (v: boolean) => {
			alwaysPostposition = v;
		},
		setPlaying: (v: boolean) => {
			playing = v;
			// In production pause()/resume() always trigger calcLayout -> setTransform.
			group.setTransform(lineHeight, false, 0, group.isActive, 1, 0, true);
		},
		setActive: (active: boolean) => {
			group.setTransform(lineHeight, false, 0, active, 1, 0, true);
		},
	};
}

describe("flat LyricLineGroup geometry", () => {
	it("measures main leaves directly and reports a padded group box", () => {
		const { group, main, onGroupLayoutHeightChanged } = createHarness();
		group.onMainSizeChange([320, 40]);
		expect(main.onLineSizeChange).toHaveBeenCalledWith([320, 40]);
		expect(group.getLayoutHeight()).toBe(48);
		expect(onGroupLayoutHeightChanged).toHaveBeenCalledWith(group, 48);
		expect(
			(group as unknown as { metrics: { mainTop: number } }).metrics.mainTop,
		).toBe(4);
	});

	it("reserves an above-main background before main and does not treat it as a size of main", () => {
		const { group, main } = createHarness({ withBg: true, bgFirst: true });
		group.onMainSizeChange([320, 40]);
		group.onBgSizeChange([320, 20]);
		const metrics = (
			group as unknown as {
				metrics: {
					mainTop: number;
					bgTop: number;
					height: number;
					shouldBgFirst: boolean;
				};
			}
		).metrics;
		expect(metrics.shouldBgFirst).toBe(true);
		expect(metrics.bgTop).toBe(4);
		expect(metrics.mainTop).toBe(30);
		expect(metrics.height).toBe(74);
		// Main receives only its own leaf box, never the wrapper/group total.
		expect(main.onLineSizeChange).toHaveBeenLastCalledWith([320, 40]);
	});

	it("adds below-main background to the JS layout only when active or paused", () => {
		const harness = createHarness({ withBg: true });
		const { group } = harness;
		group.onMainSizeChange([320, 40]);
		group.onBgSizeChange([300, 20]);
		const height = () => group.getLayoutHeight();
		expect(height()).toBe(48);
		expect(harness.onGroupLayoutHeightChanged).toHaveBeenLastCalledWith(
			group,
			48,
		);
		harness.setActive(true);
		expect(height()).toBe(74);
		harness.setActive(false);
		expect(height()).toBe(48);
		harness.setPlaying(false);
		expect(height()).toBe(74);
	});

	it("switching always-postposition only updates the JS geometry and needs no DOM move", () => {
		const harness = createHarness({ withBg: true, bgFirst: true });
		harness.group.onMainSizeChange([320, 40]);
		harness.group.onBgSizeChange([300, 20]);
		harness.setAlwaysPostposition(true);
		harness.setActive(true);
		const metrics = (
			harness.group as unknown as {
				metrics: { mainTop: number; height: number; shouldBgFirst: boolean };
			}
		).metrics;
		expect(metrics.shouldBgFirst).toBe(false);
		expect(metrics.mainTop).toBe(4);
		expect(metrics.height).toBe(74);
	});
});

// @vitest-environment happy-dom

import { describe, expect, it } from "vitest";
import {
	InterludeDotsBase,
	type InterludeDotsSnapshot,
} from "#lyric/base/interlude-dots.ts";
import { CalcMaskAnimator } from "#lyric/dom/animation/mask/animator-calc.ts";

class TestInterludeDots extends InterludeDotsBase {
	public readonly rendered: Array<Readonly<InterludeDotsSnapshot>> = [];
	protected override render(snapshot: Readonly<InterludeDotsSnapshot>): void {
		this.rendered.push({
			isActive: snapshot.isActive,
			dotOpacities: [...snapshot.dotOpacities] as [number, number, number],
			scale: snapshot.scale,
			opacity: snapshot.opacity,
		});
	}
}

describe("interlude immediate cancellation", () => {
	it("emits a hidden frame when cancelling a running fade instead of leaving frozen dots", () => {
		const dots = new TestInterludeDots();
		dots.setInterlude([0, 20000], 0, false, -1);
		dots.update(1000);
		dots.dismiss(false);
		dots.update(50);
		expect(dots.rendered.at(-1)?.isActive).toBe(true);
		const renders = dots.rendered.length;
		dots.clearInterlude(true);
		expect(dots.rendered.length).toBe(renders + 1);
		expect(dots.rendered.at(-1)).toMatchObject({ isActive: false, opacity: 0 });
		dots.update(100);
		expect(dots.rendered.length).toBe(renders + 1);
	});
});

describe("CalcMaskAnimator travel", () => {
	it("moves the whole faded mask from fully hidden to fully revealed", () => {
		const el = document.createElement("span");
		const animator = new CalcMaskAnimator(
			[
				{
					word: "A",
					startTime: 1000,
					endTime: 2000,
					mainElement: el,
					width: 100,
					height: 20,
					padding: 10,
				},
			],
			{
				lineStartTime: 1000,
				lineEndTime: 2000,
				wordFadeWidth: 0.5,
				supportMaskImage: false,
			},
		);
		animator.apply();
		// totalWidth = text 100 + padding 20 + fade 10 = 130px; duration = 1000ms.
		expect(el.style.maskPosition).toBe(
			"clamp(-130px, -130px + (var(--amll-player-time) - 1000) * 0.13px, 0px) 0px",
		);
	});
});

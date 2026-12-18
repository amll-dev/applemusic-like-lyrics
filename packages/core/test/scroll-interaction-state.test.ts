// @vitest-environment happy-dom

import { describe, expect, it, vi } from "vitest";
import { ScrollInteractionEngine } from "#lyric/base/scroll.ts";

function createEngine() {
	const container = document.createElement("div");
	const hooks = { onScrollUpdate: vi.fn(), onInteractionStart: vi.fn() };
	const engine = new ScrollInteractionEngine(container, hooks) as unknown as {
		activeInputType: "touch" | "wheel" | null;
		canResumeAutoAlign: boolean;
		isTouchInteractionActive: boolean;
		onTouchStart(evt: unknown): void;
		onTouchMove(evt: unknown): void;
		onTouchEnd(evt: unknown): void;
		onWheel(evt: unknown): void;
		resetScroll(offset?: number): void;
		dispose(): void;
	};
	return { engine, hooks };
}

function touch(y: number) {
	return { screenX: 0, screenY: y };
}

describe("ScrollInteractionEngine gesture vs suspension", () => {
	it("clears active touch state when the finger and inertia end, without waiting for a focus change", () => {
		const { engine, hooks } = createEngine();
		(engine as unknown as { onTouchStart(evt: unknown): void }).onTouchStart({
			touches: [touch(100)],
		});
		(engine as unknown as { onTouchMove(evt: unknown): void }).onTouchMove({
			touches: [touch(70)],
			cancelable: true,
			preventDefault: vi.fn(),
		});
		expect(engine.isTouchInteractionActive).toBe(true);
		expect(hooks.onInteractionStart).toHaveBeenCalledWith("touch");
		// Stop before inertia scheduling: this case verifies the finger-up boundary itself.
		(engine as unknown as { touchState: { speed: number } }).touchState.speed =
			0;
		(engine as unknown as { onTouchEnd(evt: unknown): void }).onTouchEnd({
			touches: [],
			cancelable: true,
			preventDefault: vi.fn(),
		});
		expect(engine.isTouchInteractionActive).toBe(false);
		expect(
			(engine as unknown as { activeInputType: unknown }).activeInputType,
		).toBeNull();
		engine.dispose();
	});

	it("switches to touch when a wheel interaction is interrupted by a touch drag", () => {
		const { engine, hooks } = createEngine();
		(engine as unknown as { onWheel(evt: unknown): void }).onWheel({
			deltaY: 20,
			deltaMode: 0,
			cancelable: true,
			preventDefault: vi.fn(),
		});
		expect(hooks.onInteractionStart).toHaveBeenLastCalledWith("wheel");
		expect(engine.isTouchInteractionActive).toBe(false);
		(engine as unknown as { onTouchStart(evt: unknown): void }).onTouchStart({
			touches: [touch(100)],
		});
		(engine as unknown as { onTouchMove(evt: unknown): void }).onTouchMove({
			touches: [touch(70)],
			cancelable: true,
			preventDefault: vi.fn(),
		});
		expect(engine.isTouchInteractionActive).toBe(true);
		expect(hooks.onInteractionStart).toHaveBeenLastCalledWith("touch");
		engine.resetScroll(0);
		expect(engine.isTouchInteractionActive).toBe(false);
		engine.dispose();
	});
});

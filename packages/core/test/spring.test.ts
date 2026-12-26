import { describe, expect, it } from "vitest";
import { Spring } from "#utils/spring.ts";

const advance = (spring: Spring, frames: number) => {
	for (let i = 0; i < frames; i++) {
		spring.update(20);
	}
};

describe("Spring position queue", () => {
	it("discards a delayed target when the position is set immediately", () => {
		const spring = new Spring();
		spring.setTargetPosition(120, 100);
		spring.setPosition(40);
		expect(spring.arrived()).toBe(true);
		advance(spring, 500);
		expect(spring.getCurrentPosition()).toBe(40);
	});
});

describe("Spring parameter queue", () => {
	it("settles once a delayed parameter update is applied", () => {
		const spring = new Spring();
		spring.updateParams({ stiffness: 50 }, 100);
		expect(spring.arrived()).toBe(false);
		advance(spring, 5);
		expect(spring.arrived()).toBe(true);
	});

	it("preserves a queued target when delayed parameters are applied", () => {
		const spring = new Spring();
		spring.setTargetPosition(10, 200);
		spring.updateParams({ stiffness: 50 }, 100);
		advance(spring, 500);
		expect(spring.getCurrentPosition()).toBeCloseTo(10);
		expect(spring.arrived()).toBe(true);
	});

	it("preserves a queued target when parameters are updated immediately", () => {
		const spring = new Spring();
		spring.setTargetPosition(10, 200);
		spring.updateParams({ stiffness: 50 });
		advance(spring, 500);
		expect(spring.getCurrentPosition()).toBeCloseTo(10);
		expect(spring.arrived()).toBe(true);
	});

	it("combines successive delayed partial parameter updates", () => {
		const spring = new Spring();
		const reference = new Spring();
		const delay = 100;
		spring.updateParams({ mass: 2 }, delay);
		spring.updateParams({ stiffness: 80 }, delay);
		reference.updateParams({ mass: 2, stiffness: 80 }, delay);
		advance(spring, 5);
		advance(reference, 5);
		spring.setTargetPosition(10);
		reference.setTargetPosition(10);
		advance(spring, 5);
		advance(reference, 5);
		expect(spring.getCurrentPosition()).toBeCloseTo(
			reference.getCurrentPosition(),
			8,
		);
	});

	it("still settles for an ordinary immediate target", () => {
		const spring = new Spring();
		spring.setTargetPosition(10);
		advance(spring, 500);
		expect(spring.getCurrentPosition()).toBeCloseTo(10);
		expect(spring.arrived()).toBe(true);
	});
});

---
title: Seeking and Progress Alignment
---

The player distinguishes two kinds of updates passed to `setCurrentTime(time, isSeek)`: **continuous playback advances** and **seeks**.

> The host decides when a seek happens. The player does not infer a seek from time moving backwards, frame-to-frame deltas, or a wall clock.

## Two kinds of updates

| Situation | Call |
| --- | --- |
| Regular frame-by-frame playback progress | `player.setCurrentTime(time)` (second argument defaults to `false`) |
| Dragging the timeline, clicking a lyric line, changing tracks, or an audio clock catching up after a stall | `player.setCurrentTime(time, true)` |

Continuous updates apply incremental changes and preserve the current highlight and scroll state. A seek rebuilds the playing and highlighted lines for the target time, resets scrolling, and uses more stable animation parameters. Seeking into a gap also backfills the lines that should still be highlighted.

`isSeek: true` describes **that update only**. Keep passing `false` for subsequent regular updates; there is no separate call to end a seek state.

## Direct usage

```ts
// Regular playback update
player.setCurrentTime(currentTime);

// User dragged the timeline or clicked a line
player.setCurrentTime(targetTime, true);
```

If playback resumes after buffering or a stall and the media position jumps forward to the accumulated clock time, that is also a discontinuous update and the host should pass `true`. The player no longer guesses whether such a catch-up is normal playback.

## React and Vue bindings

Both bindings expose `isSeeking`. Pass it in the same render or reactive update as the new `currentTime`:

```tsx
<LyricPlayer currentTime={currentTime} isSeeking={isSeeking} />
<PrebuiltLyricPlayer isSeeking={isSeeking} />
```

```vue
<LyricPlayer :current-time="currentTime" :is-seeking="isSeeking" />
```

`isSeeking` only annotates the `currentTime` supplied with that update; changing it alone does not push a position. If the host cannot associate such a flag with a jump, it can call the underlying `lyricPlayer.setCurrentTime(time, true)` directly through the component ref.

---
title: 跳转与进度对齐
---

组件把通过 `setCurrentTime(time, isSeek)` 推送的进度分成两种：**连续播放推进** 与 **跳转**。

> 何时发生跳转由宿主决定。组件不会根据时间倒退、两帧的时间差或物理时钟推断跳转。

## 两种推送

| 场景 | 调用 |
| --- | --- |
| 普通逐帧播放进度 | `player.setCurrentTime(time)`，第二个参数默认 `false` |
| 拖动进度条、点击歌词、切歌、恢复播放后时钟不连续追赶 | `player.setCurrentTime(time, true)` |

普通的连续推进只同步增量变化，并保持现有的高亮与滚动状态。跳转会按新的目标时间重建播放/高亮状态，重置滚动位置并采用更稳定的动画参数；跳转到的句间空隙也会正确回填此前仍应高亮的歌词。

`isSeek: true` 只描述**本次推送**。后续普通进度继续传 `false` 即可，不需要任何“结束跳转”的调用。

## 原生用法

```ts
// 普通播放更新
player.setCurrentTime(currentTime);

// 用户拖动进度条 / 点击某一行跳转
player.setCurrentTime(targetTime, true);
```

如果播放器在缓冲或阻塞后恢复时，媒体时间会从旧值一次跳到已累计的真实时间，这也是一次不连续变化，宿主应传 `true`。组件不再猜测这种追赶与正常播放的区别。

## React 与 Vue 绑定

两个绑定都提供 `isSeeking` 属性，把它与新的 `currentTime` 在同一次渲染/响应式更新中传入：

```tsx
<LyricPlayer currentTime={currentTime} isSeeking={isSeeking} />
<PrebuiltLyricPlayer isSeeking={isSeeking} />
```

```vue
<LyricPlayer :current-time="currentTime" :is-seeking="isSeeking" />
```

`isSeeking` 只标注同一次更新中的 `currentTime`；单独修改它不会触发进度推送。若宿主不能为一次跳变提供该标记，可以考虑直接通过组件 ref 调用底层 `lyricPlayer.setCurrentTime(time, true)`。

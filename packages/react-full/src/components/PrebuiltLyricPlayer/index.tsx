/**
 * @fileoverview
 * 已经部署好所有组件的歌词播放器组件，在正确设置所有的 Jotai 状态后可以开箱即用
 */

import {
	type BaseRenderer,
	IsolationRenderer,
	type OptimizeLyricOptions,
	TitaniumRenderer,
} from "@applemusic-like-lyrics/core";
import {
	BackgroundRender,
	LyricPlayer,
	type LyricPlayerRef,
} from "@applemusic-like-lyrics/react";
import structuredClone from "@ungap/structured-clone";
import classNames from "classnames";
import { AnimatePresence, LayoutGroup } from "framer-motion";
import { atom, useAtom, useAtomValue, useSetAtom } from "jotai";
import {
	type ComponentPropsWithRef,
	type FC,
	type HTMLProps,
	useCallback,
	useEffect,
	useLayoutEffect,
	useMemo,
	useRef,
	useState,
} from "react";
import { AutoLyricLayout } from "../../layout/auto";
import { toDuration } from "../../utils";
import { useComposedRefs } from "../../utils/useComposedRefs";
import { AudioFFTVisualizer } from "../AudioFFTVisualizer";
import { AudioQualityTag } from "../AudioQualityTag";
import { BouncingSlider } from "../BouncingSlider";
import { ControlThumb } from "../ControlThumb";
import { Cover } from "../Cover";
import { MediaButton } from "../MediaButton";
import { MusicInfo } from "../MusicInfo";
import { PrebuiltToggleIconButton } from "../ToggleIconButton";
import { PrebuiltToggleIconButtonType } from "../ToggleIconButton/prebuilt-enum";

import { VolumeControl } from "../VolumeControlSlider";

import IconForward from "./icon_forward.svg?react";
import IconPause from "./icon_pause.svg?react";
import IconPlay from "./icon_play.svg?react";
import IconRewind from "./icon_rewind.svg?react";
import RepeatIcon from "./repeat.svg?react";
import RepeatActiveIcon from "./repeat-active.svg?react";
import RepeatOneActiveIcon from "./repeat-one-active.svg?react";
import ShuffleIcon from "./shuffle.svg?react";
import ShuffleActiveIcon from "./shuffle-active.svg?react";

import "./icon-animations.css";
import React from "react";
import {
	onChangeVolumeAtom,
	onClickAudioQualityTagAtom,
	onClickControlThumbAtom,
	onLyricLineClickAtom,
	onLyricLineContextMenuAtom,
	onPlayOrResumeAtom,
	onRequestNextSongAtom,
	onRequestOpenMenuAtom,
	onRequestPrevSongAtom,
	onSeekPositionAtom,
} from "../../states/callbacks";
import {
	CSS_BACKGROUND_RENDERER_ID,
	cssBackgroundPropertyAtom,
	DEFAULT_BACKGROUND_RENDERER_ID,
	enableLyricLineBlurEffectAtom,
	enableLyricLineScaleEffectAtom,
	enableLyricLineSpringAnimationAtom,
	enableLyricRomanLineAtom,
	enableLyricSwapTransRomanLineAtom,
	enableLyricTranslationLineAtom,
	hideLyricViewAtom,
	isLyricPageOpenedAtom,
	isolationRendererOptionsAtom,
	LyricSizePreset,
	lyricBackgroundFPSAtom,
	lyricBackgroundRendererAtom,
	lyricBackgroundRenderScaleAtom,
	lyricBackgroundStaticModeAtom,
	lyricBackgroundStaticModeOverrideAtom,
	lyricFontFamilyAtom,
	lyricFontWeightAtom,
	lyricLetterSpacingAtom,
	lyricPlayerImplementationAtom,
	lyricSizePresetAtom,
	lyricWordFadeWidthAtom,
	PlayerControlsType,
	playerControlsTypeAtom,
	resolveBackgroundRenderer,
	showBottomControlAtom,
	showMusicAlbumAtom,
	showMusicArtistsAtom,
	showMusicNameAtom,
	showRemainingTimeAtom,
	showVolumeControlAtom,
	titaniumRendererOptionsAtom,
	VerticalCoverLayout,
	verticalCoverLayoutAtom,
} from "../../states/configAtoms";
import {
	cycleRepeatModeActionAtom,
	isShuffleActiveAtom,
	RepeatMode,
	repeatModeAtom,
	toggleShuffleActionAtom,
} from "../../states/controlsAtoms";
import {
	musicAlbumNameAtom,
	musicArtistsAtom,
	musicBufferingAtom,
	musicCoverAtom,
	musicCoverIsVideoAtom,
	musicDurationAtom,
	musicIdAtom,
	musicLyricLinesAtom,
	musicNameAtom,
	musicPlayingAtom,
	musicQualityTagAtom,
	musicVolumeAtom,
	visibleLowFreqVolumeAtom,
	visibleMusicPlayingPositionAtom,
} from "../../states/dataAtoms";
import styles from "./index.module.css";

const PrebuiltMusicInfo: FC<{
	className?: string;
	style?: React.CSSProperties;
	infoProps?: ComponentPropsWithRef<typeof MusicInfo>["infoProps"];
}> = ({ className, style, infoProps }) => {
	const musicName = useAtomValue(musicNameAtom);
	const musicArtists = useAtomValue(musicArtistsAtom);
	const musicAlbum = useAtomValue(musicAlbumNameAtom);
	const onMenuClicked = useAtomValue(onRequestOpenMenuAtom).onEmit;
	const showMusicName = useAtomValue(showMusicNameAtom);
	const showMusicArtists = useAtomValue(showMusicArtistsAtom);
	const showMusicAlbum = useAtomValue(showMusicAlbumAtom);
	const fontFamily = useAtomValue(lyricFontFamilyAtom);
	const fontWeight = useAtomValue(lyricFontWeightAtom);
	const letterSpacing = useAtomValue(lyricLetterSpacingAtom);
	const combinedStyle = useMemo(
		() => ({
			...style,
			fontFamily: fontFamily || undefined,
			fontWeight: fontWeight || undefined,
			letterSpacing: letterSpacing || undefined,
		}),
		[style, fontFamily, fontWeight, letterSpacing],
	);

	return (
		<MusicInfo
			className={className}
			style={combinedStyle}
			infoProps={infoProps}
			name={showMusicName ? musicName : undefined}
			artists={showMusicArtists ? musicArtists.map((v) => v.name) : undefined}
			album={showMusicAlbum ? musicAlbum : undefined}
			onMenuButtonClicked={onMenuClicked}
		/>
	);
};

const PrebuiltMediaButtons: FC<{
	showOtherButtons?: boolean;
}> = ({ showOtherButtons }) => {
	const musicIsPlaying = useAtomValue(musicPlayingAtom);
	const onRequestPrevSong = useAtomValue(onRequestPrevSongAtom).onEmit;
	const onRequestNextSong = useAtomValue(onRequestNextSongAtom).onEmit;
	const onPlayOrResume = useAtomValue(onPlayOrResumeAtom).onEmit;

	const isShuffleOn = useAtomValue(isShuffleActiveAtom);
	const currentRepeatMode = useAtomValue(repeatModeAtom);

	const toggleShuffle = useSetAtom(toggleShuffleActionAtom);
	const cycleRepeat = useSetAtom(cycleRepeatModeActionAtom);

	const iconStyle = {
		width: "1.3em",
		height: "1.3em",
	};

	const renderRepeatIcon = () => {
		switch (currentRepeatMode) {
			case RepeatMode.One:
				return <RepeatOneActiveIcon color="#ffffffff" style={iconStyle} />;
			case RepeatMode.All:
				return <RepeatActiveIcon color="#ffffffff" style={iconStyle} />;
			default:
				return <RepeatIcon color="#ffffffff" style={iconStyle} />;
		}
	};

	return (
		<>
			{showOtherButtons && (
				<MediaButton className={styles.songMediaButton} onClick={toggleShuffle}>
					{isShuffleOn ? (
						<ShuffleActiveIcon color="#ffffffff" style={iconStyle} />
					) : (
						<ShuffleIcon color="#ffffffff" style={iconStyle} />
					)}
				</MediaButton>
			)}
			<MediaButton
				className={styles.songMediaButton}
				onClick={onRequestPrevSong}
			>
				<IconRewind color="#FFFFFF" />
			</MediaButton>
			<MediaButton
				className={styles.songMediaPlayButton}
				onClick={onPlayOrResume}
			>
				{musicIsPlaying ? (
					<IconPause color="#FFFFFF" />
				) : (
					<IconPlay color="#FFFFFF" />
				)}
			</MediaButton>
			<MediaButton
				className={styles.songMediaButton}
				onClick={onRequestNextSong}
			>
				<IconForward color="#FFFFFF" />
			</MediaButton>

			{showOtherButtons && (
				<MediaButton className={styles.songMediaButton} onClick={cycleRepeat}>
					{renderRepeatIcon()}
				</MediaButton>
			)}
		</>
	);
};

const TimeLabel: FC<{ isRemaining?: boolean }> = ({ isRemaining }) => {
	const currentPosition = useAtomValue(visibleMusicPlayingPositionAtom);
	const duration = useAtomValue(musicDurationAtom);
	const time = useMemo(
		() =>
			toDuration(
				isRemaining
					? (currentPosition - duration) / 1000
					: currentPosition / 1000,
			),
		[currentPosition, duration, isRemaining],
	);
	return <>{time}</>;
};

const TotalDurationLabel: FC = () => {
	const duration = useAtomValue(musicDurationAtom);
	const time = useMemo(() => toDuration(duration / 1000), [duration]);
	return <>{time}</>;
};

const manualSeekTriggerAtom = atom<{ time: number; timestamp: number } | null>(
	null,
);

const PrebuiltProgressBar: FC = React.memo(() => {
	const musicDuration = useAtomValue(musicDurationAtom);
	const musicPosition = useAtomValue(visibleMusicPlayingPositionAtom);
	const musicIsPlaying = useAtomValue(musicPlayingAtom);
	const musicId = useAtomValue(musicIdAtom);
	const musicBuffering = useAtomValue(musicBufferingAtom);
	const isLyricPageOpened = useAtomValue(isLyricPageOpenedAtom);
	const musicQualityTag = useAtomValue(musicQualityTagAtom);
	const onClickAudioQualityTag = useAtomValue(
		onClickAudioQualityTagAtom,
	).onEmit;
	const onSeekPosition = useAtomValue(onSeekPositionAtom).onEmit;
	const setManualSeekTrigger = useSetAtom(manualSeekTriggerAtom);

	const [showRemaining, setShowRemaining] = useAtom(showRemainingTimeAtom);

	const fontFamily = useAtomValue(lyricFontFamilyAtom);
	const fontWeight = useAtomValue(lyricFontWeightAtom);
	const letterSpacing = useAtomValue(lyricLetterSpacingAtom);

	const fontStyle = useMemo(
		() => ({
			fontFamily: fontFamily || undefined,
			fontWeight: fontWeight || undefined,
			letterSpacing: letterSpacing || undefined,
		}),
		[fontFamily, fontWeight, letterSpacing],
	);

	const handleSeek = (position: number) => {
		onSeekPosition?.(position);
		setManualSeekTrigger({ time: position, timestamp: Date.now() });
	};

	return (
		<div>
			<BouncingSlider
				isPlaying={musicIsPlaying}
				active={isLyricPageOpened}
				min={0}
				max={musicDuration}
				value={musicPosition}
				onChange={handleSeek}
				/* 换歌时已播放部分先淡出，再从开头重新开始 */
				resetKey={musicId}
				buffering={musicBuffering}
			/>
			<div className={styles.progressBarLabels}>
				<div style={fontStyle}>
					<TimeLabel />
				</div>
				<div>
					<AnimatePresence mode="popLayout">
						{musicQualityTag && (
							<AudioQualityTag
								className={styles.qualityTag}
								isDolbyAtmos={musicQualityTag.isDolbyAtmos}
								tagText={musicQualityTag.tagText}
								tagIcon={musicQualityTag.tagIcon}
								onClick={onClickAudioQualityTag}
							/>
						)}
					</AnimatePresence>
				</div>
				<div
					style={{ ...fontStyle, cursor: "pointer", userSelect: "none" }}
					onClick={() => setShowRemaining(!showRemaining)}
				>
					{showRemaining ? <TimeLabel isRemaining /> : <TotalDurationLabel />}
				</div>
			</div>
		</div>
	);
});

function getLyricFontSizeFromPreset(preset: LyricSizePreset): string {
	switch (preset) {
		case LyricSizePreset.Tiny:
			return "max(max(2.5vh, 1.25vw), 10px)";
		case LyricSizePreset.ExtraSmall:
			return "max(max(3vh, 1.5vw), 10px)";
		case LyricSizePreset.Small:
			return "max(max(4vh, 2vw), 12px)";
		case LyricSizePreset.Large:
			return "max(max(6vh, 3vw), 16px)";
		case LyricSizePreset.ExtraLarge:
			return "max(max(7vh, 3.5vw), 18px)";
		case LyricSizePreset.Huge:
			return "max(max(8vh, 4vw), 20px)";
		default:
			return "max(max(5vh, 2.5vw), 14px)";
	}
}

const PrebuiltCoreLyricPlayer: FC<{
	alignPosition: number;
	alignAnchor: "center" | "bottom" | "top";
	bottomLine?: React.ReactNode;
	optimizeOptions?: OptimizeLyricOptions;
	isSeeking?: boolean;
}> = ({
	alignPosition,
	alignAnchor,
	bottomLine,
	optimizeOptions,
	isSeeking,
}) => {
	const amllPlayerRef = useRef<LyricPlayerRef>(null);
	const musicIsPlaying = useAtomValue(musicPlayingAtom);
	const lyricLines = useAtomValue(musicLyricLinesAtom);
	const isLyricPageOpened = useAtomValue(isLyricPageOpenedAtom);
	const musicPlayingPosition = useAtomValue(visibleMusicPlayingPositionAtom);

	const lyricFontFamily = useAtomValue(lyricFontFamilyAtom);
	const lyricFontWeight = useAtomValue(lyricFontWeightAtom);
	const lyricLetterSpacing = useAtomValue(lyricLetterSpacingAtom);
	const lyricSizePreset = useAtomValue(lyricSizePresetAtom);

	const lyricPlayerImplementation = useAtomValue(
		lyricPlayerImplementationAtom,
	).lyricPlayer;

	const enableLyricLineBlurEffect = useAtomValue(enableLyricLineBlurEffectAtom);
	const enableLyricLineScaleEffect = useAtomValue(
		enableLyricLineScaleEffectAtom,
	);
	const enableLyricLineSpringAnimation = useAtomValue(
		enableLyricLineSpringAnimationAtom,
	);
	const lyricWordFadeWidth = useAtomValue(lyricWordFadeWidthAtom);
	const enableLyricTranslationLine = useAtomValue(
		enableLyricTranslationLineAtom,
	);
	const enableLyricRomanLine = useAtomValue(enableLyricRomanLineAtom);
	const enableLyricSwapTransRomanLine = useAtomValue(
		enableLyricSwapTransRomanLineAtom,
	);
	const onLyricLineClick = useAtomValue(onLyricLineClickAtom).onEmit;
	const onLyricLineContextMenu = useAtomValue(
		onLyricLineContextMenuAtom,
	).onEmit;
	const manualSeekTrigger = useAtomValue(manualSeekTriggerAtom);

	const processedLyricLines = useMemo(() => {
		const processed = structuredClone(lyricLines);
		if (!enableLyricTranslationLine) {
			for (const line of processed) {
				line.translatedLyric = "";
			}
		}
		if (!enableLyricRomanLine) {
			for (const line of processed) {
				line.romanLyric = "";
			}
		}
		if (enableLyricSwapTransRomanLine) {
			for (const line of processed) {
				[line.translatedLyric, line.romanLyric] = [
					line.romanLyric,
					line.translatedLyric,
				];
			}
		}
		return processed;
	}, [
		lyricLines,
		enableLyricTranslationLine,
		enableLyricRomanLine,
		enableLyricSwapTransRomanLine,
	]);

	useEffect(() => {
		if (manualSeekTrigger) {
			amllPlayerRef.current?.lyricPlayer?.setCurrentTime(
				manualSeekTrigger.time,
				true,
			);
		}
	}, [manualSeekTrigger]);

	return (
		<LyricPlayer
			style={
				{
					width: "100%",
					height: "100%",
					fontFamily: lyricFontFamily || undefined,
					fontWeight: lyricFontWeight || undefined,
					letterSpacing: lyricLetterSpacing || undefined,
					"--amll-lp-font-size": getLyricFontSizeFromPreset(lyricSizePreset),
				} as React.CSSProperties
			}
			ref={amllPlayerRef}
			playing={musicIsPlaying}
			disabled={!isLyricPageOpened}
			alignPosition={alignPosition}
			alignAnchor={alignAnchor}
			currentTime={musicPlayingPosition}
			isSeeking={isSeeking}
			lyricLines={processedLyricLines}
			optimizeOptions={optimizeOptions}
			enableBlur={enableLyricLineBlurEffect}
			enableScale={enableLyricLineScaleEffect}
			enableSpring={enableLyricLineSpringAnimation}
			wordFadeWidth={lyricWordFadeWidth}
			lyricPlayer={lyricPlayerImplementation}
			onLyricLineClick={(evt) => {
				const targetTime = evt.line.getLine().startTime;
				amllPlayerRef.current?.lyricPlayer?.setCurrentTime(targetTime, true);
				onLyricLineClick?.(evt, amllPlayerRef.current);
			}}
			onLyricLineContextMenu={(evt) =>
				onLyricLineContextMenu?.(evt, amllPlayerRef.current)
			}
			bottomLine={bottomLine}
		/>
	);
};

const PrebuiltVolumeControl: FC<{
	style?: React.CSSProperties;
	className?: string;
}> = ({ style, className }) => {
	const musicVolume = useAtomValue(musicVolumeAtom);
	const onChangeVolume = useAtomValue(onChangeVolumeAtom).onEmit;
	const showVolumeControl = useAtomValue(showVolumeControlAtom);
	if (showVolumeControl)
		return (
			<VolumeControl
				value={musicVolume}
				min={0}
				max={1}
				style={style}
				className={className}
				onChange={onChangeVolume}
			/>
		);
	return null;
};

const PrebuiltMusicControls: FC<
	{
		showOtherButtons?: boolean;
	} & HTMLProps<HTMLDivElement>
> = ({ className, showOtherButtons, ...props }) => {
	const playerControlsType = useAtomValue(playerControlsTypeAtom);
	const isLyricPageOpened = useAtomValue(isLyricPageOpenedAtom);
	const isFFT = playerControlsType === PlayerControlsType.FFT;
	// 歌词页关闭时外壳会先淡出（约 750ms），这期间继续画才不会被看出冻结；
	// 完全滚出视野后再停掉绘制循环。
	const [visualizerPaused, setVisualizerPaused] = useState(!isLyricPageOpened);
	useEffect(() => {
		if (isLyricPageOpened) {
			setVisualizerPaused(false);
			return;
		}
		const timer = setTimeout(() => setVisualizerPaused(true), 800);
		return () => clearTimeout(timer);
	}, [isLyricPageOpened]);
	return (
		<div
			className={classNames(styles.controls, className, {
				[styles.fftControls]: isFFT,
			})}
			{...props}
		>
			{playerControlsType === PlayerControlsType.Controls && (
				<PrebuiltMediaButtons showOtherButtons={showOtherButtons} />
			)}
			{isFFT && (
				<>
					<AudioFFTVisualizer
						className={styles.fftVisualizer}
						paused={visualizerPaused}
					/>
					<div className={styles.fftMediaButtons}>
						<PrebuiltMediaButtons showOtherButtons={showOtherButtons} />
					</div>
				</>
			)}
		</div>
	);
};

export interface PrebuiltLyricPlayerProps extends HTMLProps<HTMLDivElement> {
	bottomLineSlot?: React.ReactNode;
	optimizeOptions?: OptimizeLyricOptions;
	/**
	 * 本次 `visibleMusicPlayingPositionAtom` 对应的进度推送是否为一次跳转。
	 *
	 * 宿主在拖动进度、切歌或手动定位时必须将它与新的位置在同一次状态更新中传入；
	 * 普通逐帧播放进度保持 `false`。组件不会自行推断跳转。
	 * 该标记只作用于同一批更新中的进度值，不表示一个会持续的状态。
	 */
	isSeeking?: boolean;
	/**
	 * 布局中封面容器的 ref，可作为共享元素过渡的锚点
	 *
	 * 该容器包含沉浸布局的遮罩，但不包含封面自身的暂停缩放。
	 * 横竖布局切换时，ref 可能先解除绑定再指向新的节点，
	 * 调用方应跟随 ref 更新，不应缓存旧节点或移除由 React 管理的节点。
	 */
	coverFrameRef?: React.Ref<HTMLDivElement>;
	/**
	 * 传给封面组件根节点的 DOM 属性、样式及 ref
	 *
	 * 封面地址、媒体类型和播放状态仍由对应的 atom 管理。
	 * 可通过 `videoRef` 获取封面视频元素以协调画面交接，切换为图片封面时会被清空；
	 * 设置 `coverVideoPaused` 会禁止视频自动播放。
	 * 与 {@link PrebuiltLyricPlayerProps.coverFrameRef} 一样，布局切换时 ref 可能指向新的节点。
	 */
	coverProps?: Omit<
		ComponentPropsWithRef<typeof Cover>,
		"coverUrl" | "coverIsVideo" | "musicPaused"
	>;
	/**
	 * 传给收起控件的属性
	 *
	 * `ref` 指向控件容器，`buttonRef` 指向实际的按钮，`buttonLabel` 为按钮提供无障碍名称。
	 * 显式传入的 `onClick` 优先于 {@link onClickControlThumbAtom} 中的回调。
	 * ref 支持对象形式、回调形式以及 React 19 的清理函数。
	 */
	controlThumbProps?: ComponentPropsWithRef<typeof ControlThumb>;
	/**
	 * 传给歌曲信息文字容器的属性及 ref，不包含菜单按钮
	 *
	 * 只会应用到当前布局中正在显示的歌曲信息上。
	 */
	musicInfoProps?: ComponentPropsWithRef<typeof MusicInfo>["infoProps"];
	/**
	 * 宿主应用中播放列表面板的打开状态，会反映到播放列表按钮的 `aria-expanded` 上
	 *
	 * @default false
	 */
	playlistOpened?: boolean;
	/**
	 * 点击播放列表按钮时触发，参数为请求切换到的打开状态
	 *
	 * 本组件不会创建播放列表面板，也不会修改宿主的播放队列。
	 *
	 * @example
	 * ```tsx
	 * <PrebuiltLyricPlayer
	 *   playlistOpened={queueOpen}
	 *   onPlaylistOpenedChange={setQueueOpen}
	 *   playlistControls="play-queue"
	 *   playlistButtonLabel="播放队列"
	 * />
	 * ```
	 */
	onPlaylistOpenedChange?: (opened: boolean) => void;
	/** 播放列表面板的元素 ID，会作为播放列表按钮的 `aria-controls` */
	playlistControls?: string;
	/** 横竖布局中播放列表按钮共用的无障碍名称 */
	playlistButtonLabel?: string;
}

/** 把低频订阅收进背景子树，避免鼓点更新带动整个播放器重渲染。 */
const LowFreqBackgroundRender: FC<
	Omit<ComponentPropsWithRef<typeof BackgroundRender>, "lowFreqVolume">
> = (props) => {
	const lowFreqVolume = useAtomValue(visibleLowFreqVolumeAtom);
	return <BackgroundRender {...props} lowFreqVolume={lowFreqVolume} />;
};

/**
 * 已经部署好所有组件的歌词播放器组件，在正确设置所有的 Jotai 状态后可以开箱即用
 */
export const PrebuiltLyricPlayer: FC<PrebuiltLyricPlayerProps> = ({
	className,
	bottomLineSlot,
	optimizeOptions,
	isSeeking,
	coverFrameRef,
	coverProps,
	controlThumbProps,
	musicInfoProps,
	playlistOpened = false,
	onPlaylistOpenedChange,
	playlistControls,
	playlistButtonLabel,
	...rest
}) => {
	const [hideLyricView, setHideLyricView] = useAtom(hideLyricViewAtom);
	const musicCover = useAtomValue(musicCoverAtom);
	const musicCoverIsVideo = useAtomValue(musicCoverIsVideoAtom);
	const musicIsPlaying = useAtomValue(musicPlayingAtom);
	const isLyricPageOpened = useAtomValue(isLyricPageOpenedAtom);
	const lyricBackgroundFPS = useAtomValue(lyricBackgroundFPSAtom);
	const verticalCoverLayout = useAtomValue(verticalCoverLayoutAtom);
	const lyricBackgroundStaticMode = useAtomValue(lyricBackgroundStaticModeAtom);
	const lyricBackgroundStaticModeOverride = useAtomValue(
		lyricBackgroundStaticModeOverrideAtom,
	);
	const lyricBackgroundRenderScale = useAtomValue(
		lyricBackgroundRenderScaleAtom,
	);
	const onClickControlThumb = useAtomValue(onClickControlThumbAtom).onEmit;
	const onRequestPrevSong = useAtomValue(onRequestPrevSongAtom).onEmit;
	const onRequestNextSong = useAtomValue(onRequestNextSongAtom).onEmit;
	const onPlayOrResume = useAtomValue(onPlayOrResumeAtom).onEmit;
	const [isVertical, setIsVertical] = useState(false);
	const [alignPosition, setAlignPosition] = useState(0.25);
	const [alignAnchor, setAlignAnchor] = useState<"center" | "bottom" | "top">(
		"top",
	);
	const coverFrameElRef = useRef<HTMLDivElement>(null);
	const composedCoverFrameRef = useComposedRefs(coverFrameElRef, coverFrameRef);
	const [layoutEl, setLayoutEl] = useState<HTMLDivElement | null>(null);
	const backgroundRenderer = useAtomValue(lyricBackgroundRendererAtom);
	// 配置里存的可能是字符串标识，也可能是调用方直接塞进来的渲染器类。字符串一律
	// 过一遍支持性检查，解析成 css-bg 时说明当前环境没有能用的渲染器，改走下面的
	// CSS 背景分支
	const resolvedBackgroundRenderer = useMemo(() => {
		const configured = backgroundRenderer.renderer;
		if (typeof configured === "string") {
			return resolveBackgroundRenderer(configured);
		}
		return (
			configured ?? resolveBackgroundRenderer(DEFAULT_BACKGROUND_RENDERER_ID)
		);
	}, [backgroundRenderer.renderer]);
	const isolationRendererOptions = useAtomValue(isolationRendererOptionsAtom);
	const titaniumRendererOptions = useAtomValue(titaniumRendererOptionsAtom);
	const configureBackgroundRenderer = useCallback(
		(renderer: BaseRenderer) => {
			if (renderer instanceof IsolationRenderer) {
				renderer.setOptions(isolationRendererOptions);
			}
			if (renderer instanceof TitaniumRenderer) {
				renderer.setOptions(titaniumRendererOptions);
			}
		},
		[isolationRendererOptions, titaniumRendererOptions],
	);
	const showBottomControl = useAtomValue(showBottomControlAtom);

	const cssBackgroundProperty = useAtomValue(cssBackgroundPropertyAtom);

	useLayoutEffect(() => {
		// 如果是水平布局，则让歌词对齐到封面的中心
		if (!isVertical && coverFrameElRef.current && layoutEl) {
			const obz = new ResizeObserver(() => {
				if (!(coverFrameElRef.current && layoutEl)) return;
				const coverB = coverFrameElRef.current.getBoundingClientRect();
				const layoutB = layoutEl.getBoundingClientRect();
				setAlignPosition(
					(coverB.top + coverB.height / 2 - layoutB.top) / layoutB.height,
				);
			});
			obz.observe(coverFrameElRef.current);
			obz.observe(layoutEl);
			setAlignAnchor("center");
			return () => obz.disconnect();
		}
		// 如果是垂直布局，则把歌词对齐到顶部（歌曲信息下方）
		if (isVertical) {
			setAlignPosition(0.1);
			setAlignAnchor("top");
		}
		return;
	}, [isVertical, layoutEl]);

	const verticalImmerseCover =
		hideLyricView &&
		(verticalCoverLayout === VerticalCoverLayout.Auto
			? musicCoverIsVideo && isVertical
			: verticalCoverLayout === VerticalCoverLayout.ForceImmersive);

	return (
		<LayoutGroup>
			<AutoLyricLayout
				onElementMounted={setLayoutEl}
				className={classNames(styles.autoLyricLayout, className)}
				onLayoutChange={setIsVertical}
				verticalImmerseCover={verticalImmerseCover}
				coverFrameRef={composedCoverFrameRef}
				coverSlot={
					<Cover
						{...coverProps}
						coverUrl={musicCover}
						coverIsVideo={musicCoverIsVideo}
						musicPaused={
							!musicIsPlaying && !musicCoverIsVideo && !verticalImmerseCover
						}
						playing={musicIsPlaying}
						onPrevious={coverProps?.onPrevious ?? onRequestPrevSong}
						onNext={coverProps?.onNext ?? onRequestNextSong}
						onTogglePlay={coverProps?.onTogglePlay ?? onPlayOrResume}
					/>
				}
				thumbSlot={
					<ControlThumb onClick={onClickControlThumb} {...controlThumbProps} />
				}
				smallControlsSlot={
					<PrebuiltMusicInfo
						infoProps={
							isVertical && !hideLyricView ? musicInfoProps : undefined
						}
						className={classNames(
							styles.smallMusicInfo,
							hideLyricView && styles.hideLyric,
						)}
					/>
				}
				backgroundSlot={
					resolvedBackgroundRenderer === CSS_BACKGROUND_RENDERER_ID ? (
						<div
							style={{
								zIndex: -1,
								width: "100%",
								height: "100%",
								minWidth: "0",
								minHeight: "0",
								overflow: "hidden",
								background: cssBackgroundProperty,
							}}
						/>
					) : (
						<LowFreqBackgroundRender
							album={musicCover}
							albumIsVideo={musicCoverIsVideo}
							renderScale={lyricBackgroundRenderScale}
							fps={lyricBackgroundFPS}
							renderer={resolvedBackgroundRenderer}
							staticMode={
								lyricBackgroundStaticMode ||
								lyricBackgroundStaticModeOverride ||
								!isLyricPageOpened
							}
							configureRenderer={configureBackgroundRenderer}
							style={{
								zIndex: -1,
							}}
						/>
					)
				}
				bigControlsSlot={
					<>
						<PrebuiltMusicInfo
							infoProps={
								isVertical && hideLyricView ? musicInfoProps : undefined
							}
							className={classNames(
								styles.bigMusicInfo,
								hideLyricView && styles.hideLyric,
							)}
						/>
						<PrebuiltProgressBar />
						<PrebuiltMusicControls className={styles.bigControls} />
						{showBottomControl && (
							<div
								style={{
									display: "flex",
									justifyContent: "space-evenly",
								}}
							>
								<PrebuiltToggleIconButton
									type={PrebuiltToggleIconButtonType.Lyrics}
									checked={!hideLyricView}
									onClick={() => setHideLyricView(!hideLyricView)}
								/>
								<PrebuiltToggleIconButton
									type={PrebuiltToggleIconButtonType.AirPlay}
								/>
								<PrebuiltToggleIconButton
									type={PrebuiltToggleIconButtonType.Playlist}
									checked={playlistOpened}
									aria-expanded={playlistOpened}
									aria-controls={playlistControls}
									aria-label={playlistButtonLabel}
									onClick={() => onPlaylistOpenedChange?.(!playlistOpened)}
								/>
							</div>
						)}
						<PrebuiltVolumeControl className={styles.bigVolumeControl} />
					</>
				}
				controlsSlot={
					<>
						<PrebuiltMusicInfo
							className={styles.horizontalControls}
							infoProps={!isVertical ? musicInfoProps : undefined}
						/>
						<PrebuiltProgressBar />
						<PrebuiltMusicControls
							className={styles.controls}
							showOtherButtons
						/>
						<PrebuiltVolumeControl />
					</>
				}
				horizontalBottomControls={
					showBottomControl && (
						<>
							<PrebuiltToggleIconButton
								type={PrebuiltToggleIconButtonType.Playlist}
								checked={playlistOpened}
								aria-expanded={playlistOpened}
								aria-controls={playlistControls}
								aria-label={playlistButtonLabel}
								onClick={() => onPlaylistOpenedChange?.(!playlistOpened)}
							/>
							<PrebuiltToggleIconButton
								type={PrebuiltToggleIconButtonType.Lyrics}
								checked={!hideLyricView}
								onClick={() => setHideLyricView(!hideLyricView)}
							/>
							<div style={{ flex: "1" }} />
							<PrebuiltToggleIconButton
								type={PrebuiltToggleIconButtonType.AirPlay}
							/>
						</>
					)
				}
				lyricSlot={
					<PrebuiltCoreLyricPlayer
						alignPosition={alignPosition}
						alignAnchor={alignAnchor}
						bottomLine={bottomLineSlot}
						optimizeOptions={optimizeOptions}
						isSeeking={isSeeking}
					/>
				}
				hideLyric={hideLyricView}
				{...rest}
			/>
		</LayoutGroup>
	);
};

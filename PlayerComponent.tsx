/*
 * Vencord, a Discord client mod
 * Player UI for YTMControls with WS-driven seek bar and CSP-safe image loading.
 */

import { Forms, React, useStateFromStores } from "@webpack/common";
import { SeekBar } from "./SeekBar";
import { ytmStore } from "./YTMStore";
import { getProxyUrl, createProxyUrl } from "./imageUtil";

const { FormText } = Forms;

// --- Utilities ---

const msToHuman = (ms: number) => {
    if (isNaN(ms) || ms < 0) return "00:00";
    const totalSeconds = Math.floor(ms / 1000);
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;
    return `${minutes.toString().padStart(2, "0")}:${seconds.toString().padStart(2, "0")}`;
};

const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(v, max));

// Icon helper
const Svg = ({ path, label }: { path: string; label: string; }) => (
    <svg className="vc-ytm-button-icon vc-ytm-label" height="24" width="24" viewBox="0 0 24 24" role="img" aria-label={label}>
        <path d={path} fill="currentColor" />
    </svg>
);

// Minimal icons
const PlayButton = () => <Svg path="M8 6.82v10.36c0 .79.87 1.27 1.54.84l8.14-5.18c.62-.39.62-1.29 0-1.69L9.54 5.98C8.87 5.55 8 6.03 8 6.82z" label="play" />;
const PauseButton = () => <Svg path="M8 19c1.1 0 2-.9 2-2V7c0-1.1-.9-2-2-2s-2 .9-2 2v10c0 1.1.9 2 2 2zm6-12v10c0 1.1.9 2 2 2s2-.9 2-2V7c0-1.1-.9-2-2-2s-2 .9-2 2z" label="pause" />;
const SkipPrev = () => <Svg path="M7 6c.55 0 1 .45 1 1v10c0 .55-.45 1-1 1s-1-.45-1-1V7c0-.55.45-1 1-1zm3.66 6.82l5.77 4.07c.66.47 1.58-.01 1.58-.82V7.93c0-.81-.91-1.28-1.58-.82l-5.77 4.07c-.57.4-.57 1.24 0 1.64z" label="previous" />;
const SkipNext = () => <Svg path="M7.58 16.89l5.77-4.07c.56-.4.56-1.24 0-1.63L7.58 7.11C6.91 6.65 6 7.12 6 7.93v8.14c0 .81.91 1.28 1.58.82zM16 7v10c0 .55.45 1 1 1s1-.45 1-1V7c0-.55-.45-1-1-1s-1 .45-1 1z" label="next" />;
const Repeat = () => <Svg path="M7 7h10v1.79c0 .45.54.67.85.35l2.79-2.79c.2-.2.2-.51 0-.71l-2.79-2.79c-.31-.31-.85-.09-.85.36V5H6c-.55 0-1 .45-1 1v4c0 .55.45 1 1 1s1-.45 1-1V7zm10 10H7v-1.79c0-.45-.54-.67-.85-.35l-2.79 2.79c.2.2.2.51 0 .71l2.79 2.79c.31.31.85.09.85-.36V19h11c.55 0 1-.45 1-1v-4c0-.55-.45-1-1-1s-1 .45-1 1v3z" label="repeat" />;
const Shuffle = () => <Svg path="M10.59 9.17L6.12 4.7c-.39-.39-1.02-.39-1.41 0-.39.39-.39 1.02 0 1.41l4.46 4.46 1.42-1.4zm4.76-4.32l1.19 1.19L4.7 17.88c-.39.39-.39 1.02 0 1.41.39.39 1.02.39 1.41 0L17.96 7.46l1.19 1.19c.31.31.85.09.85-.36V4.5c0-.28-.22-.5-.5-.5h-3.79c-.45 0-.67.54-.36.85zm-.52 8.56l-1.41 1.41 3.13 3.13-1.2 1.2c-.31.31-.09.85.36.85h3.79c.28 0 .5-.22.5-.5v-3.79c0-.45-.54-.67-.85-.35l-1.19 1.19-3.13-3.14z" label="shuffle" />;

// --- Sub-Components ---

type SongLike = {
    imageSrc?: string | null;
    title?: string | null;
    artist?: string | null;
    // Optional alternates
    thumbnailUrl?: string | null;
    author?: string | null;
    videoId?: string;
};

const Info = ({ song }: { song: SongLike; }) => {
    const [imgSrc, setImgSrc] = React.useState<string | null>(null);

    React.useEffect(() => {
        const src = song?.imageSrc ?? song?.thumbnailUrl ?? null;
        setImgSrc(src ? getProxyUrl(src) : null);
    }, [song?.imageSrc, song?.thumbnailUrl]);

    const handleError = () => {
        // If loading failed (e.g. CSP), try proxy
        const raw = song?.imageSrc ?? song?.thumbnailUrl;
        if (raw && imgSrc !== createProxyUrl(raw)) {
            console.log("[YTMControls] Image load failed (likely CSP). Switching to proxy.");
            setImgSrc(createProxyUrl(raw));
        }
    };

    return (
        <div id="vc-ytm-info-wrapper">
            <div id="vc-ytm-image-wrapper">
                {imgSrc ? (
                    <img
                        id="vc-ytm-album-image"
                        src={imgSrc}
                        alt="Album art"
                        onError={handleError}
                    />
                ) : (
                    <div id="vc-ytm-album-image--placeholder" aria-label="No album art" />
                )}
            </div>

            <div id="vc-ytm-text">
                <FormText className="vc-ytm-title" selectable={false}>{song?.title ?? "Unknown Title"}</FormText>
                <FormText className="vc-ytm-artist" selectable={false}>{song?.artist ?? song?.author ?? "Unknown Artist"}</FormText>
            </div>
        </div>
    );
};

const YTMSeekBar = ({
    duration,
    elapsed,
    isPlaying
}: {
    duration: number;  // ms
    elapsed: number;   // ms
    isPlaying: boolean;
}) => {
    const [position, setPosition] = React.useState<number>(elapsed);
    const [isSeeking, setIsSeeking] = React.useState<boolean>(false);
    const targetRef = React.useRef<number | null>(null);

    // Drive from WS/store unless actively seeking
    React.useEffect(() => {
        if (isSeeking) return;
        setPosition(clamp(elapsed, 0, duration || Number.MAX_SAFE_INTEGER));
    }, [elapsed, duration, isSeeking]);

    // Release seeking when WS catches up (±1s tolerance)
    React.useEffect(() => {
        if (!isSeeking || targetRef.current == null) return;
        if (Math.abs(elapsed - targetRef.current) <= 1000) {
            setIsSeeking(false);
            targetRef.current = null;
        }
    }, [elapsed, isSeeking]);

    // Live drag updates local state only
    const onDrag = (v: number) => {
        if (!isSeeking) setIsSeeking(true);
        const next = clamp(v, 0, duration || 0);
        targetRef.current = next;
        setPosition(next);
    };

    // Commit seek on release; keep isSeeking until WS confirms
    const onCommit = (v: number) => {
        setIsSeeking(true);
        const next = clamp(v, 0, duration || 0);
        targetRef.current = next;
        ytmStore.sendCommand("seek-to", { seconds: Math.floor(next / 1000) });
    };

    return (
        <div id="vc-ytm-progress-bar">
            <FormText className="vc-ytm-progress-time">
                {msToHuman(position)}
            </FormText>

            <SeekBar
                initialValue={position}
                minValue={0}
                maxValue={duration || 0}
                asValueChanges={onDrag}
                onValueChange={onCommit}
                onValueRender={msToHuman}
            />

            <FormText className="vc-ytm-progress-time">
                {msToHuman(duration || 0)}
            </FormText>
        </div>
    );
};

const Controls = ({
    isPlaying,
    repeat,
    shuffle
}: {
    isPlaying: boolean;
    repeat: string;
    shuffle?: boolean;
}) => (
    <div className="vc-ytm-button-row" style={{ display: "flex" }}>
        <button className={`vc-ytm-button ${shuffle ? "active" : ""}`} onClick={() => ytmStore.sendCommand("shuffle")} title="Shuffle">
            <Shuffle />
        </button>

        <button className="vc-ytm-button" onClick={() => ytmStore.sendCommand("previous")} title="Previous">
            <SkipPrev />
        </button>

        <button className="vc-ytm-button vc-ytm-play" onClick={() => ytmStore.sendCommand("toggle-play")} title={isPlaying ? "Pause" : "Play"}>
            {isPlaying ? <PauseButton /> : <PlayButton />}
        </button>

        <button className="vc-ytm-button" onClick={() => ytmStore.sendCommand("next")} title="Next">
            <SkipNext />
        </button>

        <button
            className={`vc-ytm-button ${repeat !== 'NONE' ? "active" : ""}`}
            onClick={() => ytmStore.sendCommand("switch-repeat", { iteration: 1 })}
            title="Repeat"
            style={{ position: 'relative' }} // Required for positioning the '1'
        >
            {repeat === 'ONE' && <span className="vc-ytm-repeat-1">1</span>}
            <Repeat />
        </button>
    </div>
);

// --- Main Player Component ---
export const PlayerComponent = () => {
    const { songInfo, isConnected } = useStateFromStores([ytmStore], () => ({
        songInfo: ytmStore.songInfo,
        isConnected: ytmStore.isConnected
    }));

    const [shouldHide, setShouldHide] = React.useState(false);

    React.useEffect(() => {
        setShouldHide(false);

        // If music is paused (and there's a song loaded), start the hide timer.
        if (songInfo?.song && !songInfo.isPlaying) {
            const timeoutId = setTimeout(() => {
                setShouldHide(true);
            }, 5 * 60 * 1000); // 5 minutes

            return () => clearTimeout(timeoutId);
        }
    }, [songInfo?.song?.videoId, songInfo?.isPlaying]);

    if (!isConnected || !songInfo?.song || shouldHide) {
        return null;
    }

    // Derive fields with fallbacks and unit normalization
    const song = songInfo.song as SongLike;

    // const durationMs =
    //     (typeof songInfo.durationMs === "number" ? songInfo.durationMs : undefined) ??
    //     (typeof songInfo.song.songDuration === "number" ? Math.floor(songInfo.song.songDuration * 1000) : undefined) ??
    //     (typeof (song as any)?.duration === "number" ? Math.floor((song as any).duration * 1000) : 0);

    // const elapsedMs =
    //     (typeof songInfo.elapsedMs === "number" ? songInfo.elapsedMs : undefined) ??
    //     (typeof songInfo.position === "number" ? Math.floor(songInfo.position * 1000) : undefined) ??
    //     (typeof songInfo.elapsedSeconds === "number" ? Math.floor(songInfo.elapsedSeconds * 1000) : 0);

    const durationMs = songInfo.durationMs ?? 0;
    const elapsedMs = songInfo.elapsedMs ?? 0;
    const isPlaying = !!songInfo.isPlaying;
    const repeat = songInfo.repeat ?? 'NONE';
    const shuffle = !!songInfo.shuffle;

    return (
        <div id="vc-ytm-player">
            <Info song={song} />

            <YTMSeekBar
                duration={durationMs}
                elapsed={clamp(elapsedMs, 0, durationMs)}
                isPlaying={isPlaying}
            />

            <Controls isPlaying={isPlaying} repeat={repeat} shuffle={shuffle} />
        </div>
    );
};
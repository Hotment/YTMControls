/*
 * Vencord, a Discord client mod
 * This file is based on the structure of the original SpotifyControls plugin by the Vencord team.
*/
import { Settings } from "@api/Settings";
import { proxyLazyWebpack } from "@webpack";
import { Flux, FluxDispatcher, showToast } from "@webpack/common";

const CLIENT_ID = "ytm-controlls";
const APP_NAME = "YTM Controlls Discord Plugin";
const APP_VERSION = "1.0.0";
const API_BASE_URL = "http://127.0.0.1:9863/api/v1";
// Socket.IO path might be /socket.io/ by default, but docs say connect to .../api/v1/realtime
// We'll treat that as the endpoint. Socket.IO clients often append query params.
const WS_URL = "ws://127.0.0.1:9863/socket.io/?EIO=4&transport=websocket";

let ws: WebSocket;
let hasNotifiedThisSession = false;
let pingInterval: ReturnType<typeof setInterval> | null = null;

export const ytmStore = proxyLazyWebpack(() => {
    class YTMStore extends Flux.Store {
        songInfo: any = null;
        isConnected: boolean = false;
        isPollingAuth: boolean = false;

        constructor() {
            super(FluxDispatcher, {});
        }

        async request<T = unknown>(command: string, body?: any): Promise<T | null> {
            return this.sendCommand<T>(command, body);
        }

        async requestAuthCode() {
            try {
                const res = await fetch(`${API_BASE_URL}/auth/requestcode`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        appId: CLIENT_ID.toLowerCase(),
                        appName: APP_NAME,
                        appVersion: APP_VERSION
                    })
                });

                if (res.status === 403) {
                    try {
                        const error = await res.json();
                        if (error.code === "AUTHORIZATION_DISABLED") {
                            if (!hasNotifiedThisSession) {
                                showToast("Companion Authorization disabled in YTM Settings.", "error");
                                hasNotifiedThisSession = true;
                            }
                            return null;
                        }
                    } catch { /* ignore JSON parse fail */ }
                }

                if (!res.ok) throw new Error("Failed to get auth code");
                const data = await res.json();
                return data.code;
            } catch (e) {
                console.error("[YTMControls] Failed to request auth code:", e);
                // Check if we haven't already notified for AUTHORIZATION_DISABLED
                if (!hasNotifiedThisSession) {
                    showToast("Connection failed. Ensure YTM is running and 'Allow browser communication' is enabled.", "error");
                    hasNotifiedThisSession = true;
                }
                return null;
            }
        }

        async requestToken(code: string) {
            try {
                const res = await fetch(`${API_BASE_URL}/auth/request`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        appId: CLIENT_ID.toLowerCase(),
                        code: code
                    })
                });
                if (!res.ok) return null;
                const data = await res.json();
                return data.token;
            } catch (e) {
                return null;
            }
        }

        async getAccessToken() {
            // Check if we are already notifying to avoid spam if called multiple times (e.g. by WS retries)
            if (this.isPollingAuth) return null;

            console.log("[YTMControls] Access token missing. Starting auth flow...");
            const code = await this.requestAuthCode();
            if (!code) {
                // Toast already handled in requestAuthCode for network/auth errors
                return null;
            }

            // Reset notification flag so we can notify again if something else happens
            hasNotifiedThisSession = false;

            showToast(`YTM Auth Code: ${code} - Check YTM App!`, "success");
            console.log(`[YTMControls] Auth Code: ${code}. Waiting for user approval...`);

            this.isPollingAuth = true;

            const token = await new Promise<string | null>((resolve) => {
                let attempts = 0;
                const poll = async () => {
                    attempts++;
                    if (attempts > 60) { // 2 minutes
                        showToast("YTM Auth timed out.", "error");
                        resolve(null);
                        return;
                    }

                    const token = await this.requestToken(code);
                    if (token) {
                        console.log("[YTMControls] Token acquired!");
                        Settings.plugins.YTMDesktopControls.accessToken = token;
                        showToast("YTM Controls Connected!", "success");
                        resolve(token);
                    } else {
                        setTimeout(poll, 2000);
                    }
                };
                poll();
            });

            this.isPollingAuth = false;
            return token;
        }

        async sendCommand<T = unknown>(command: string, data?: any): Promise<T | null> {
            let token = Settings.plugins.YTMDesktopControls.accessToken;
            if (!token) {
                token = await this.getAccessToken();
                if (!token) return null;
            }

            let apiCommand = command;
            let apiData = data;

            if (command === "seek-to") {
                apiCommand = "seekTo";
                apiData = data?.seconds;
            } else if (command === "toggle-play") {
                apiCommand = "playPause";
            } else if (command === "switch-repeat") {
                apiCommand = "repeatMode";
                const current = this.songInfo?.repeat;
                let nextMode = 2;
                if (current === 'ALL') nextMode = 1;
                else if (current === 'ONE') nextMode = 0;
                apiData = nextMode;
            } else if (command === "shuffle") {
            }

            try {
                const res = await fetch(`${API_BASE_URL}/command`, {
                    method: "POST",
                    headers: {
                        "authorization": `${token}`,
                        "Content-Type": "application/json"
                    },
                    body: JSON.stringify({
                        command: apiCommand,
                        data: apiData
                    }),
                });

                if (res.status === 401) {
                    Settings.plugins.YTMDesktopControls.accessToken = "";
                    return null;
                }

                if (!res.ok) return null;
                return true as unknown as T;
            } catch (e) {
                console.error(`[YTMControls] Failed command ${apiCommand}`, e);
                return null;
            }
        }

        private normalizePlayerUpdate(state: any) {
            if (!state || !state.player) return null;

            const player = state.player;
            const video = state.video;

            return {
                isPlaying: player.trackState === 1,
                elapsedMs: Math.floor((player.videoProgress || 0) * 1000),
                durationMs: Math.floor((video?.durationSeconds || 0) * 1000),
                volume: player.volume,
                song: video ? {
                    title: video.title,
                    artist: video.author,
                    album: video.album,
                    thumbnailUrl: video.thumbnails?.[video.thumbnails.length - 1]?.url,
                    videoId: video.id
                } : null,
                repeat: player.queue?.repeatMode === 2 ? 'ALL' : player.queue?.repeatMode === 1 ? 'ONE' : 'NONE',
                shuffle: !!player.queue?.isInfinite
            };
        }

        get elapsedMs(): number {
            return this.songInfo?.elapsedMs ?? 0;
        }
        get durationMs(): number {
            return this.songInfo?.durationMs ?? 0;
        }
        get isPlaying(): boolean {
            return !!this.songInfo?.isPlaying;
        }

        connectWebSocket = async () => {
            console.log("[YTMControls] Initializing WebSocket...");
            let token = Settings.plugins.YTMDesktopControls.accessToken;
            if (!token) {
                console.log("[YTMControls] No token for WS. Attempting to get one...");
                token = await this.getAccessToken(); // This will await the polling
                if (!token) {
                    console.log("[YTMControls] Failed to get token. WS connect aborted.");
                    // Retry connect later? 
                    // We probably should rely on regular retries or manual trigger if auth failed.
                    // But let's add a timeout to retry in case user fixes settings.
                    setTimeout(() => this.connectWebSocket(), 10000);
                    return;
                }
            }


            if (ws && (ws.readyState === WebSocket.CONNECTING || ws.readyState === WebSocket.OPEN)) return;

            ws = new WebSocket(WS_URL);

            ws.onopen = () => {
                this.isConnected = true;
                this.emitChange();
                console.log("[YTMControls] WS Connected. Waiting for Open packet...");
            };

            ws.onmessage = (event) => {
                const msg = event.data.toString();

                // Packet types: 0:open, 2:ping, 3:pong, 40:connect(ns), 42:event

                if (msg.startsWith('0')) {
                    // Open packet received, handshake done.
                    // Now connect to namespace with auth.
                    // Server expects socket.handshake.auth.token
                    // So we send { token: ... } as the payload
                    ws.send(`40/api/v1/realtime,${JSON.stringify({ token: token })}`);

                    // Start pinger
                    if (pingInterval) clearInterval(pingInterval);
                    pingInterval = setInterval(() => {
                        if (ws.readyState === WebSocket.OPEN) ws.send('3');
                    }, 20000);
                }
                else if (msg.startsWith('2')) {
                    ws.send('3');
                }
                else if (msg.startsWith('40')) {
                    console.log("[YTMControls] WS Auth/Connect OK");
                }
                else if (msg.startsWith('44')) {
                    console.error("[YTMControls] WS Auth Error - Invalidating Token");
                    Settings.plugins.YTMDesktopControls.accessToken = "";
                    ws.close();
                }
                else if (msg.startsWith('42')) {
                    try {
                        // 42/namespace,["event", data] or 42["event", data]
                        const jsonStart = msg.indexOf('[');
                        if (jsonStart === -1) return;
                        const payload = JSON.parse(msg.substring(jsonStart));
                        const [event, data] = payload;

                        hasNotifiedThisSession = false;

                        if (event === "state-update") {
                            const newState = this.normalizePlayerUpdate(data);
                            if (newState) {
                                this.songInfo = newState;
                                this.emitChange();
                            }
                        }
                    } catch (e) {
                        console.error("[YTMControls] WS Parse Error", e);
                    }
                }
            };

            ws.onclose = () => {
                this.isConnected = false;
                this.songInfo = null;
                this.emitChange();
                if (pingInterval) clearInterval(pingInterval);
                console.log("[YTMControls] WS Closed. Reconnecting in 5s...");
                setTimeout(() => this.connectWebSocket(), 5000);
            };

            ws.onerror = (err) => {
                console.error("[YTMControls] WS Error", err);
                ws.close();
            };
        };

        stop() {
            if (ws) {
                console.log("[YTMControls] Plugin stopping, closing WebSocket.");
                ws.onclose = null;
                ws.close();
            }
            if (pingInterval) clearInterval(pingInterval);
        }
    }

    return new YTMStore();
});
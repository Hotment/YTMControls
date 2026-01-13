# YTMControls for Vencord

A Vencord user plugin that integrates with the [YouTube Music Desktop App](https://github.com/ytmdesktop/ytmdesktop) (v2.0.0+).

## Features
-   **Controls**: Play/Pause, Next, Previous, Shuffle, Repeat (Cycle).
-   **Now Playing**: Displays album art, song title, and artist.
-   **Seek Bar**: Interactive seek bar (drag to seek).
-   **One-Click Auth**: Easy integration with YTM Desktop via the Companion Server.

## Installation

1.  Ensure you have [Vencord](https://vencord.dev/) installed and are compiling from source.
2.  Place the `YTMControls` folder into `src/userplugins/`.
3.  Enable **YTMControls** in Vencord settings.

## Setup & Prerequisites

### 1. YouTube Music Desktop App
You must have the [YouTube Music Desktop App](https://github.com/ytmdesktop/ytmdesktop) installed and running.
-   Go to **Settings** -> **Integrations**.
-   Enable **Companion Server**.
-   **Crucial**: Enable **"Allow browser communication"** (this fixes CORS issues for connections).

### 2. Image Loading (Proxy vs CSP)
Discord's Content Security Policy (CSP) blocks images from Google servers (`lh3.googleusercontent.com`) by default. You have two options:

#### Option A: Use the Proxy (Recommended/Easiest)
This plugin includes a small local proxy script to bypass CSP restrictions.
1.  Navigate to the plugin folder (`src/userplugins/YTMControls`).
2.  Run `run_silent.vbs` (starts the proxy in the background) or `run_proxy.bat` (visible window).
3.  The plugin will automatically detect if direct loading fails and switch to the proxy.

#### Option B: Patch Vencord CSP (Advanced)
If you do not want to run the proxy script, you can edit Vencord's source code to whitelist Google images.
1.  Edit `src/main/csp/index.ts`.
2.  Add `"*.googleusercontent.com": ImageSrc,` at the end of the `CspPolicies` object.
3.  Rebuild Vencord with `pnpm build` and `pnpm inject`.

## Usage
1.  Start YTM Desktop.
2.  Start Discord (Vencord).
3.  The plugin will automatically attempt to connect.
4.  If it's your first time, a **Toast Notification** will appear with an Auth Code.
5.  Check YTM Desktop to approve the connection.

## Troubleshooting
-   **"Connection failed"**: Ensure YTM Desktop is running and "Allow browser communication" is enabled.
-   **Images not loading**: Ensure the proxy is running OR you have patched the CSP.
-   **WebSocket Errors**: The plugin automatically handles reconnects. If you get a 403, check your Authorization settings in YTM.

## Credits
Based on the structure of the original SpotifyControls plugin by the Vencord team.
Modified by Hotment.
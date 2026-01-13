/*
 * Vencord, a Discord client mod
 * This plugin is based on the structure of the original SpotifyControls plugin by the Vencord team.
*/
import ErrorBoundary from "@components/ErrorBoundary";
import { Settings } from "@api/Settings";
import { Devs } from "@utils/constants";
import definePlugin, { OptionType } from "@utils/types";
import { React } from "@webpack/common";
import { disableStyle, enableStyle } from "@api/Styles";

import hoverOnlyStyle from "./hoverOnly.css?managed";
import { PlayerComponent } from "./PlayerComponent";
import { ytmStore } from "./YTMStore";
import "./styles.css";

function toggleHoverControls(value: boolean) {
    if (value) enableStyle(hoverOnlyStyle);
    else disableStyle(hoverOnlyStyle);
}

export default definePlugin({
    name: "YTMDesktopControls",
    description: "Adds a YouTube Music player above the account panel.",
    authors: [{ name: "Hotment", id: 1096176878575956119n }, Devs.Ven],
    options: {
        hoverControls: {
            description: "Show controls and seek bar only when hovering over the player",
            type: OptionType.BOOLEAN,
            default: false,
            onChange: v => toggleHoverControls(v)
        },
        accessToken: {
            description: "The access token for the YTM Desktop Client",
            type: OptionType.STRING,
            default: "",
            hidden: true,
        },
    },

    patches: [
        {
            find: "this.isCopiedStreakGodlike",
            replacement: {
                match: /(?<=\i\.jsxs?\)\()(\i),{(?=[^}]*?userTag:\i,hidePrivateData:)/,
                replace: "$self.PanelWrapper,{VencordOriginal:$1,"
            }
        }
    ],

    start() {
        toggleHoverControls(Settings.plugins.YTMDesktopControls.hoverControls);
        ytmStore.connectWebSocket();
    },

    stop() {
        ytmStore.stop();
    },

    PanelWrapper({ VencordOriginal, ...props }) {
        return (
            <>
                <ErrorBoundary fallback={() => <div style={{ padding: "12px", color: "var(--text-danger)" }}>YTMControls failed to render. Check console for errors.</div>}>
                    <PlayerComponent />
                </ErrorBoundary>
                <VencordOriginal {...props} />
            </>
        );
    }
});


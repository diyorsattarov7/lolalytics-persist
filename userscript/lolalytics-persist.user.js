// ==UserScript==
// @name         Lolalytics Persist
// @namespace    https://github.com/diyorsattarov7
// @version      0.1.13
// @description  Persist Lolalytics tier, region, and patch.
// @match        *://lolalytics.com/*
// @match        *://www.lolalytics.com/*
// @grant        GM_getValue
// @grant        GM_setValue
// @run-at       document-start
// @downloadURL  https://raw.githubusercontent.com/diyorsattarov7/lolalytics-persist/master/userscript/lolalytics-persist.user.js
// @updateURL    https://raw.githubusercontent.com/diyorsattarov7/lolalytics-persist/master/userscript/lolalytics-persist.user.js
// ==/UserScript==

function createStorage() {
    if (
        typeof GM_getValue === "function" &&
        typeof GM_setValue === "function"
    ) {
        return {
            async get(key) {
                return GM_getValue(key, {});
            },

            async set(key, value) {
                GM_setValue(key, value);
            }
        };
    }

    const api = globalThis.browser?.storage?.local
        ?? globalThis.chrome?.storage?.local;

    if (!api) {
        throw new Error("No supported storage API found");
    }

    return {
        async get(key) {
            const result = await api.get(key);
            return result[key] ?? {};
        },

        async set(key, value) {
            await api.set({
                [key]: value
            });
        }
    };
}


(function () {
    "use strict";

    const STORAGE_KEY = "lolalytics-persist";
    const FILTER_KEYS = ["lane", "tier", "region", "patch"];

    function isTierListPage(url) {
        return url.pathname === "/lol/tierlist/" ||
               url.pathname === "/lol/tierlist";
    }

    function isMatchupPage(url) {
        return /^\/lol\/[^/]+\/vs\/[^/]+\//.test(url.pathname);
    }

    function isHomePage(url) {
        return url.pathname === "/";
    }

    function isFilterAllowed(key, url) {
        if (key === "region" && isMatchupPage(url)) {
            return false;
        }

        if (key === "lane" &&
            (isHomePage(url) || isTierListPage(url))) {
            return false;
        }

        return true;
    }

    function getFilters(url = location.href) {
        const parsed = new URL(url);
        const filters = {};

        for (const key of FILTER_KEYS) {
            if (!isFilterAllowed(key, parsed)) {
                continue;
            }

            const value = parsed.searchParams.get(key);

            if (value !== null) {
                filters[key] = value;
            }
        }

        return filters;
    }

    async function saveFilters(previousUrl = null) {
        const url = new URL(location.href);
        const current = getFilters(url.href);
        const saved = (await storage.get(STORAGE_KEY)) ?? {};
        const updated = { ...saved, ...current };

        if (previousUrl) {
            const previous = new URL(previousUrl);

            if (previous.pathname === url.pathname) {
                for (const key of FILTER_KEYS) {
                    if (!isFilterAllowed(key, url)) {
                        continue;
                    }

                    if (previous.searchParams.has(key) &&
                        !url.searchParams.has(key)) {
                        delete updated[key];

                        console.log(
                            "[Lolalytics Persist] Cleared:", key
                        );
                    }
                }
            }
        }

        if (JSON.stringify(updated) !== JSON.stringify(saved)) {
            await storage.set(STORAGE_KEY, updated);

            console.log("[Lolalytics Persist] Saved:", updated);
        }
    }

    async function restoreFilters() {
        const saved = (await storage.get(STORAGE_KEY)) ?? {};
        const url = new URL(location.href);

        let changed = false;

        if (isMatchupPage(url) && url.searchParams.has("region")) {
            url.searchParams.delete("region");
            changed = true;
        }

        if (isHomePage(url) && url.searchParams.has("lane")) {
            url.searchParams.delete("lane");
            changed = true;
        }

        for (const key of FILTER_KEYS) {
            if (!isFilterAllowed(key, url)) {
                continue;
            }

            if (!url.searchParams.has(key) && saved[key]) {
                url.searchParams.set(key, saved[key]);
                changed = true;
            }
        }

        if (changed) {
            console.log("[Lolalytics Persist] Restoring:", url.href);
            location.replace(url.href);
            return true;
        }

        return false;
    }

    async function initialize() {
        await saveFilters();

        if (await restoreFilters()) {
            return;
        }

        let previousUrl = location.href;
        let processing = false;

        setInterval(async () => {
            if (processing || location.href === previousUrl) {
                return;
            }

            processing = true;

            try {
                const oldUrl = previousUrl;
                previousUrl = location.href;

                await saveFilters(oldUrl);
                await restoreFilters();
            } catch (error) {
                console.error("[Lolalytics Persist] Error:", error);
            } finally {
                processing = false;
            }
        }, 300);
    }

    const storage = createStorage();

    initialize().catch(error => {
        console.error("[Lolalytics Persist] Error:", error);
    });
})();
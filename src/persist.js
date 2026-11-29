(function () {
    "use strict";

    const STORAGE_KEY = "lolalytics-persist";
    const FILTER_KEYS = ["tier", "region", "patch"];

    function isMatchupPage(url) {
        return /^\/lol\/[^/]+\/vs\/[^/]+\//.test(url.pathname);
    }

    function isFilterAllowed(key, url) {
        return !(key === "region" && isMatchupPage(url));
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

    async function saveFilters() {
        const current = getFilters();
        const saved = (await storage.get(STORAGE_KEY)) ?? {};
        const updated = { ...saved, ...current };

        // Remove legacy lane preferences.
        delete updated.lane;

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
                previousUrl = location.href;

                await saveFilters();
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
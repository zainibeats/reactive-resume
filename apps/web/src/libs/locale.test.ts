// @vitest-environment happy-dom
// @vitest-environment-options {"url":"https://localhost:3000"}

import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import Cookies from "js-cookie";
import { changeLocale, formatRelativeTime, getLocale, getLocaleMessages } from "./locale";

beforeEach(() => {
	Cookies.remove("locale");
	window.history.replaceState(null, "", "/");
	vi.stubGlobal("navigator", { languages: ["en-US"] });
	vi.spyOn(window.location, "reload").mockImplementation(() => {});
});

afterEach(() => {
	Cookies.remove("locale");
	vi.restoreAllMocks();
	vi.unstubAllGlobals();
});

describe("first-visit language", () => {
	it("follows the browser without persisting an inferred choice", () => {
		vi.stubGlobal("navigator", { languages: ["unsupported", "de-AT", "fr-FR"] });
		window.history.replaceState({ key: "visit" }, "", "/ats-checker?campaign=first#check");
		const href = window.location.href;
		expect(getLocale()).toBe("de-DE");
		expect(Cookies.get("locale")).toBeUndefined();
		expect(window.location.href).toBe(href);
		expect(window.history.state).toEqual({ key: "visit" });
		expect(window.location.reload).not.toHaveBeenCalled();
	});

	it.each([
		["?locale=ja-JP", "fr-FR", "ja-JP"],
		["?locale=en-US", undefined, "en-US"],
		["", "fr-FR", "fr-FR"],
		["?locale=unsupported", "fr-FR", "fr-FR"],
	])("keeps explicit URL %s and cookie %s ahead of browser language", (search, saved, expected) => {
		vi.stubGlobal("navigator", { languages: ["de-DE"] });
		window.history.replaceState(null, "", `/${search}`);
		if (saved) Cookies.set("locale", saved);
		expect(getLocale()).toBe(expected);
		expect(Cookies.get("locale")).toBe(expected);
	});
});

describe("changeLocale", () => {
	it.each([
		["en-US", "de-DE", "?filter=modern&locale=de-DE&tag=one&tag=two"],
		["de-DE", "en-US", "?filter=modern&tag=one&tag=two"],
	])("replaces %s with %s and persists the choice", (initial, selected, search) => {
		const state = { key: "current-page" };
		window.history.replaceState(state, "", `/resume-templates?filter=modern&locale=${initial}&tag=one&tag=two#gallery`);
		expect(getLocale()).toBe(initial);

		changeLocale(selected);

		expect(window.location.pathname).toBe("/resume-templates");
		expect(window.location.search).toBe(search);
		expect(window.location.hash).toBe("#gallery");
		expect(window.history.state).toEqual(state);
		expect(window.location.reload).toHaveBeenCalledOnce();
		expect(Cookies.get("locale")).toBe(selected);
		expect(getLocale()).toBe(selected);

		window.history.pushState(null, "", "/dashboard");
		expect(getLocale()).toBe(selected);
	});

	it("reloads even when the selected locale has the same URL", () => {
		window.history.replaceState(null, "", "/resume-templates#gallery");
		Cookies.set("locale", "de-DE");

		changeLocale("en-US");

		expect(window.location.href).toBe("https://localhost:3000/resume-templates#gallery");
		expect(window.location.reload).toHaveBeenCalledOnce();
		expect(getLocale()).toBe("en-US");
	});

	it.each([null, "", "invalid"])("ignores invalid selection %s", (value) => {
		window.history.replaceState(null, "", "/resume-templates?locale=de-DE#gallery");
		Cookies.set("locale", "de-DE");
		const href = window.location.href;

		changeLocale(value);

		expect(window.location.href).toBe(href);
		expect(Cookies.get("locale")).toBe("de-DE");
		expect(window.location.reload).not.toHaveBeenCalled();
	});
});

// Messages added by this fork may be missing from community catalogs; untranslated entries fall back to English
// instead of rendering a hashed message id.
describe("getLocaleMessages", () => {
	it("loads locale messages without empty entries", async () => {
		const { locale, messages } = await getLocaleMessages("en-GB");

		expect(locale).toBe("en-GB");
		expect(
			Object.values(messages).some((message) => message === "" || (Array.isArray(message) && message.length === 0)),
		).toBe(false);
	});
});

describe("formatRelativeTime", () => {
	const now = new Date("2026-03-10T12:00:00Z").getTime();
	const ago = (ms: number) => formatRelativeTime(new Date(now - ms), "en-US");

	beforeEach(() => {
		vi.useFakeTimers();
		vi.setSystemTime(now);
	});
	afterEach(() => vi.useRealTimers());

	it("moves to the next unit when the rounded value reaches it", () => {
		expect(ago(59 * 60_000 + 50_000)).toBe("1 hour ago");
		expect(ago(23 * 3_600_000 + 40 * 60_000)).toBe("yesterday");
		expect(ago(6 * 86_400_000 + 13 * 3_600_000)).toBe("last week");
		expect(formatRelativeTime(new Date(now + 59 * 60_000 + 50_000), "en-US")).toBe("in 1 hour");
	});

	it("does not call an edit from earlier today yesterday", () => {
		vi.setSystemTime(new Date(2026, 2, 10, 23, 50));
		expect(formatRelativeTime(new Date(2026, 2, 10, 0, 5), "en-US")).toBe("24 hours ago");
	});

	it("keeps the unit while the rounded value is below the next one", () => {
		expect(ago(30_000)).toBe("now");
		expect(ago(59 * 60_000 + 20_000)).toBe("59 minutes ago");
		expect(ago(100 * 60_000)).toBe("2 hours ago");
		expect(ago(23 * 3_600_000 + 20 * 60_000)).toBe("23 hours ago");
	});
});

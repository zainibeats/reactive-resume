import type { CustomSectionType } from "./data";
import { describe, expect, it } from "vite-plus/test";
import {
	baseSectionSchema,
	customFieldSchema,
	customSectionSchema,
	pageMarginsOf,
	pageSchema,
	parseResumeData,
	pictureSchema,
	resumeDataSchema,
	setPageMargins,
	skillsSectionSchema,
	summarySchema,
} from "./data";
import { defaultResumeData } from "./default";

const representativeCustomSectionItemByType = {
	summary: { id: "summary-item", hidden: false, content: "<p>Summary</p>" },
	experience: {
		id: "experience-item",
		hidden: false,
		company: "Analytical Engines",
		position: "Programmer",
		location: "London",
		period: "1842–1843",
		description: "<p>Wrote the first algorithm.</p>",
	},
} as const satisfies Partial<Record<CustomSectionType, Record<string, unknown>>>;

const customSectionFixture = (type: CustomSectionType, item: Record<string, unknown>) => ({
	id: `custom-${type}`,
	type,
	title: "Custom section",
	icon: "",
	columns: 1,
	hidden: false,
	keepTogether: false,
	startOnNewPage: false,
	items: [item],
});

describe("resumeDataSchema", () => {
	it("rejects a renderer-unsafe custom section before PDF or DOCX dispatch", () => {
		const rendererUnsafeSection = customSectionFixture("experience", representativeCustomSectionItemByType.summary);

		expect(customSectionSchema.safeParse(rendererUnsafeSection).success).toBe(false);
		expect(
			resumeDataSchema.safeParse({
				...defaultResumeData,
				customSections: [rendererUnsafeSection],
			}).success,
		).toBe(false);
	});

	it("returns renderer-safe normalized data without losing compatible overlapping fields", () => {
		const data = {
			...structuredClone(defaultResumeData),
			customSections: [
				customSectionFixture("experience", {
					...representativeCustomSectionItemByType.experience,
					content: "<p>Preserve this overlapping field</p>",
				}),
			],
		};
		const parsed = parseResumeData(data);

		expect(parsed.customSections[0]?.items[0]).toMatchObject({
			content: "<p>Preserve this overlapping field</p>",
			roles: [],
			website: { url: "", label: "", inlineLink: false },
		});
	});
});

describe("pictureSchema", () => {
	it("defaults missing and invalid legacy fit values to cover", () => {
		const { fit: _fit, ...legacyPicture } = defaultResumeData.picture;

		expect(pictureSchema.parse(legacyPicture).fit).toBe("cover");
		expect(pictureSchema.parse({ ...legacyPicture, fit: "stretch" }).fit).toBe("cover");
	});
});

describe("customFieldSchema", () => {
	it("falls back to empty link via .catch when missing", () => {
		const result = customFieldSchema.safeParse({ id: "1", icon: "phone", text: "x" });
		expect(result.success).toBe(true);
		if (result.success) expect(result.data.link).toBe("");
	});
});

describe("pageSchema", () => {
	it("defaults hideLinkUnderline to false when missing", () => {
		const { hideLinkUnderline: _, ...pageWithout } = defaultResumeData.metadata.page;
		const result = pageSchema.safeParse(pageWithout);
		expect(result.success).toBe(true);
		if (result.success) expect(result.data.hideLinkUnderline).toBe(false);
	});
});

describe("baseSectionSchema", () => {
	it("defaults icon to empty string when missing", () => {
		const result = baseSectionSchema.safeParse({ title: "Test", columns: 1, hidden: false });
		expect(result.success).toBe(true);
		if (result.success) expect(result.data.icon).toBe("");
	});
});

describe("summarySchema", () => {
	it("defaults icon to empty string when missing", () => {
		const result = summarySchema.safeParse({ title: "", columns: 1, hidden: false, content: "" });
		expect(result.success).toBe(true);
		if (result.success) expect(result.data.icon).toBe("");
	});
});

describe("skillsSectionSchema", () => {
	it("defaults layout to 'default' when missing", () => {
		const result = skillsSectionSchema.parse({
			title: "Skills",
			columns: 2,
			hidden: false,
			items: [],
		});
		expect(result.layout).toBe("default");
		expect(result.columns).toBe(2);
	});
});

describe("page margins", () => {
	it("reads resumes saved with only marginX and marginY as even margins", () => {
		const { page } = parseResumeData(structuredClone(defaultResumeData)).metadata;

		expect(page).not.toHaveProperty("marginTop");
		expect(pageMarginsOf(page)).toEqual({ top: 12, right: 14, bottom: 12, left: 14 });
	});

	it("lets each saved side override its axis and drops an invalid one", () => {
		const data = structuredClone(defaultResumeData);
		Object.assign(data.metadata.page, { marginTop: 30, marginLeft: 20, marginBottom: -1 });
		const { page } = parseResumeData(data).metadata;

		expect(page.marginBottom).toBeUndefined();
		expect(pageMarginsOf(page)).toEqual({ top: 30, right: 14, bottom: 12, left: 20 });
	});

	it("stores uneven sides with their averages for older clients, and even ones as marginX and marginY alone", () => {
		const { page } = structuredClone(defaultResumeData).metadata;

		setPageMargins(page, { top: 30, right: 10, bottom: 20, left: 40 });
		expect(page).toMatchObject({ marginX: 25, marginY: 25, marginTop: 30, marginRight: 10, marginBottom: 20 });
		expect(pageMarginsOf(page)).toEqual({ top: 30, right: 10, bottom: 20, left: 40 });

		setPageMargins(page, { top: 16, right: 19, bottom: 16, left: 19 });
		expect(page).toMatchObject({ marginX: 19, marginY: 16 });
		expect(Object.keys(page).filter((key) => /^margin[A-Z][a-z]/.test(key))).toEqual([]);
	});
});

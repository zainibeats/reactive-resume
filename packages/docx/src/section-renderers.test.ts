// @vitest-environment happy-dom

import type { CustomSection, ResumeData, SectionType } from "@reactive-resume/schema/resume/data";
import { describe, expect, it } from "vite-plus/test";
import { sampleResumeData } from "@reactive-resume/schema/resume/sample";
import { getDefaultSectionIconName } from "@reactive-resume/schema/resume/section-icons";
import { renderBuiltInSection, renderCustomSection, renderSummary, setRenderConfig } from "./section-renderers";

const baseConfig = {
	headingFont: "Inter",
	headingSizeHalfPt: 28,
	bodyFont: "Inter",
	bodySizeHalfPt: 20,
	textColorHex: "111111",
	primaryColorHex: "0563C1",
};

setRenderConfig(baseConfig);

const HEX = "#0563C1";

describe("renderSummary", () => {
	it("returns [] when the section is hidden", () => {
		const summary: ResumeData["summary"] = {
			title: "Summary",
			icon: getDefaultSectionIconName("summary"),
			content: "<p>Hello</p>",
			hidden: true,
			showHeading: true,
			columns: 1,
			keepTogether: false,
			startOnNewPage: false,
		};
		expect(renderSummary(summary, HEX)).toEqual([]);
	});

	it("includes a heading paragraph when both title and content are present", () => {
		const summary: ResumeData["summary"] = {
			title: "Summary",
			icon: getDefaultSectionIconName("summary"),
			content: "<p>Hello world</p>",
			hidden: false,
			showHeading: true,
			columns: 1,
			keepTogether: false,
			startOnNewPage: false,
		};
		const paragraphs = renderSummary(summary, HEX);
		// One heading + the htmlToParagraphs output for one <p>.
		expect(paragraphs.length).toBeGreaterThanOrEqual(2);
	});

	it("omits a disabled heading while retaining summary content", () => {
		const summary: ResumeData["summary"] = {
			title: "Summary",
			icon: getDefaultSectionIconName("summary"),
			content: "<p>Hello world</p>",
			hidden: false,
			showHeading: false,
			columns: 1,
			keepTogether: false,
			startOnNewPage: false,
		};

		const paragraphs = renderSummary(summary, HEX);

		expect(paragraphs).toHaveLength(1);
	});
});

describe("renderCustomSection", () => {
	const baseCustom: CustomSection = {
		id: "custom-1",
		type: "summary",
		title: "Notes",
		icon: getDefaultSectionIconName("summary"),
		columns: 1,
		hidden: false,
		showHeading: true,
		keepTogether: false,
		startOnNewPage: false,
		items: [],
	};

	it("returns [] when all items are hidden or empty", () => {
		const section: CustomSection = {
			...baseCustom,
			items: [{ id: "x", hidden: true } as never],
		};
		expect(renderCustomSection(section, HEX)).toEqual([]);
	});

	it("renders recipient + content for a cover-letter custom section", () => {
		const section: CustomSection = {
			...baseCustom,
			type: "cover-letter",
			title: "Cover Letter",
			items: [
				{
					id: "x",
					hidden: false,
					recipient: "<p>Dear Jane,</p>",
					content: "<p>Body</p>",
				} as never,
			],
		};
		const paragraphs = renderCustomSection(section, HEX);
		expect(paragraphs).toHaveLength(2);
	});
});

describe("setRenderConfig", () => {
	it("can be called repeatedly with a different config (no throw)", () => {
		expect(() => setRenderConfig({ ...baseConfig, headingFont: "Roboto", primaryColorHex: "ff0000" })).not.toThrow();

		// Restore for any later tests in the file
		setRenderConfig(baseConfig);
	});
});

const emptySection = <T extends SectionType>(type: T): ResumeData["sections"][T] =>
	({
		title: "Section",
		icon: getDefaultSectionIconName(type),
		columns: 1,
		hidden: false,
		showHeading: true,
		keepTogether: false,
		startOnNewPage: false,
		items: [],
		...(type === "skills" ? { layout: "default" as const, keywordLayout: "inline" as const } : {}),
	}) as ResumeData["sections"][T];

type DocxNode = { rootKey?: string; root?: unknown };

const asNodes = (value: unknown): DocxNode[] => (Array.isArray(value) ? (value as DocxNode[]) : []);

const findNode = (node: unknown, rootKey: string): DocxNode | undefined => {
	if (!node || typeof node !== "object") return undefined;
	const candidate = node as DocxNode;
	if (candidate.rootKey === rootKey) return candidate;

	for (const child of asNodes(candidate.root)) {
		const found = findNode(child, rootKey);
		if (found) return found;
	}

	return undefined;
};

/**
 * Finds the run (`w:r`) whose text (`w:t`) is `text`, then reports whether it is bold.
 * The docx library emits `<w:b/>` with an empty body for bold, and `<w:b w:val="false"/>`
 * for explicitly-unbold, so an empty `w:b` body is the discriminator.
 */
const isRunBold = (paragraphs: readonly unknown[], text: string): boolean => {
	for (const paragraph of paragraphs) {
		for (const run of asNodes((paragraph as DocxNode).root)) {
			if (run.rootKey !== "w:r") continue;
			const textNode = findNode(run, "w:t");
			if (!asNodes(textNode?.root).some((part) => (part as unknown) === text)) continue;

			const boldNode = findNode(findNode(run, "w:rPr"), "w:b");
			return boldNode !== undefined && asNodes(boldNode.root).length === 0;
		}
	}

	throw new Error(`No run found containing the text "${text}"`);
};

// This fork renders main entry headings unbold by default and exposes a per-item "Bold"
// checkbox (`mainEntryBold`). DOCX export must agree with the PDF renderer, which reads
// `item.mainEntryBold ?? false` in packages/pdf/src/templates/shared/sections.tsx.
describe("mainEntryBold in DOCX export", () => {
	const itemSection = <T extends SectionType>(type: T, item: unknown): ResumeData["sections"][T] =>
		({ ...emptySection(type), items: [item] }) as ResumeData["sections"][T];

	const noWebsite = { url: "", label: "", inlineLink: false };
	const baseItem = { id: "item-1", hidden: false, website: noWebsite, description: "" };

	const cases = [
		{
			label: "experience company",
			type: "experience" as const,
			text: "Analytical Engines",
			item: { ...baseItem, company: "Analytical Engines", position: "Engineer", location: "", period: "", roles: [] },
		},
		{
			label: "experience company with role progression",
			type: "experience" as const,
			text: "Analytical Engines",
			item: {
				...baseItem,
				company: "Analytical Engines",
				position: "Engineer",
				location: "",
				period: "",
				roles: [{ id: "role-1", position: "Senior Engineer", period: "1843", description: "" }],
			},
		},
		{
			label: "education school",
			type: "education" as const,
			text: "University of London",
			item: {
				...baseItem,
				school: "University of London",
				degree: "BSc",
				area: "",
				grade: "",
				location: "",
				period: "",
			},
		},
		{
			label: "project name",
			type: "projects" as const,
			text: "Difference Engine",
			item: { ...baseItem, name: "Difference Engine", period: "" },
		},
		{
			label: "certification title",
			type: "certifications" as const,
			text: "Certified Analyst",
			item: { ...baseItem, title: "Certified Analyst", issuer: "Institute", date: "" },
		},
		{
			label: "skill name",
			type: "skills" as const,
			text: "Mathematics",
			item: { ...baseItem, name: "Mathematics", icon: "", iconColor: "", proficiency: "", level: 0, keywords: [] },
		},
		{
			label: "language name",
			type: "languages" as const,
			text: "French",
			item: { id: "item-1", hidden: false, language: "French", fluency: "Fluent", level: 0 },
		},
		{
			label: "profile network",
			type: "profiles" as const,
			text: "GitHub",
			item: {
				id: "item-1",
				hidden: false,
				icon: "",
				iconColor: "",
				network: "GitHub",
				username: "ada",
				website: noWebsite,
			},
		},
	];

	it.each(cases)("leaves the $label unbold by default", ({ type, text, item }) => {
		const paragraphs = renderBuiltInSection(type, itemSection(type, item), HEX);

		expect(isRunBold(paragraphs, text)).toBe(false);
	});

	it.each(cases)("bolds the $label when mainEntryBold is enabled", ({ type, text, item }) => {
		const paragraphs = renderBuiltInSection(type, itemSection(type, { ...item, mainEntryBold: true }), HEX);

		expect(isRunBold(paragraphs, text)).toBe(true);
	});

	// Design → Entries → Row order: the toggle bolds the role when it leads, as the PDF does.
	it("bolds the leading role and leaves the company plain when entries lead with the role", () => {
		setRenderConfig({ ...baseConfig, lead: "role" });
		try {
			const item = {
				...baseItem,
				company: "Analytical Engines",
				position: "Engineer",
				location: "",
				period: "",
				roles: [],
			};
			const bold = renderBuiltInSection("experience", itemSection("experience", { ...item, mainEntryBold: true }), HEX);
			const plain = renderBuiltInSection("experience", itemSection("experience", item), HEX);

			expect(isRunBold(bold, "Engineer")).toBe(true);
			expect(isRunBold(bold, " — Analytical Engines")).toBe(false);
			expect(isRunBold(plain, "Engineer")).toBe(false);
		} finally {
			setRenderConfig(baseConfig);
		}
	});

	// Education leads with its field of study only, as the PDF does: a degree alone keeps the school first.
	it("leads education with the role only when the field of study is filled in", () => {
		setRenderConfig({ ...baseConfig, lead: "role" });
		try {
			const item = { ...baseItem, school: "Cambridge", degree: "BSc", area: "", grade: "", location: "", period: "" };
			const degreeOnly = renderBuiltInSection(
				"education",
				itemSection("education", { ...item, mainEntryBold: true }),
				HEX,
			);
			const withArea = renderBuiltInSection(
				"education",
				itemSection("education", { ...item, area: "Mathematics", mainEntryBold: true }),
				HEX,
			);

			expect(isRunBold(degreeOnly, "Cambridge")).toBe(true);
			expect(isRunBold(withArea, "BSc, Mathematics")).toBe(true);
		} finally {
			setRenderConfig(baseConfig);
		}
	});

	it("keeps headings without the toggle bold, and award titles unbold", () => {
		const publication = renderBuiltInSection(
			"publications",
			itemSection("publications", { ...baseItem, title: "On Computable Numbers", publisher: "LMS", date: "" }),
			HEX,
		);
		const reference = renderBuiltInSection(
			"references",
			itemSection("references", { ...baseItem, name: "Charles Babbage", role: "", email: "", phone: "" }),
			HEX,
		);
		const award = renderBuiltInSection(
			"awards",
			itemSection("awards", { ...baseItem, title: "Turing Award", awarder: "ACM", date: "" }),
			HEX,
		);

		expect(isRunBold(publication, "On Computable Numbers")).toBe(true);
		expect(isRunBold(reference, "Charles Babbage")).toBe(true);
		expect(isRunBold(award, "Turing Award")).toBe(false);
	});
});

describe("draft entries", () => {
	it("prints named entries without the drafts beside them in built-in and custom sections", () => {
		const item = sampleResumeData.sections.projects.items[0];
		if (!item) throw new Error("Missing project fixture");
		const website = { ...item.website, url: "" };
		const draft = { ...item, id: "draft", name: " ", website, description: "<p>Draft text</p>" };
		const named = { ...item, id: "named", name: "Named project", website, description: "<p>Finished text</p>" };
		const section = { ...sampleResumeData.sections.projects, title: "Projects", items: [draft, named] };

		for (const paragraphs of [
			renderBuiltInSection("projects", section, HEX),
			renderCustomSection({ ...section, id: "custom-projects", type: "projects" }, HEX),
		]) {
			const xml = JSON.stringify(paragraphs.map((paragraph) => paragraph.prepForXml({ stack: [] } as never)));
			expect(xml).toContain("Finished text");
			expect(xml).not.toContain("Draft text");
		}
		expect(renderBuiltInSection("projects", { ...section, items: [draft] }, HEX)).toEqual([]);
	});
});

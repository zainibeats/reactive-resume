import { beforeEach, expect, it, vi } from "vite-plus/test";
import { call } from "@orpc/server";
import { unzipSync, strFromU8 } from "fflate";
import { defaultResumeData } from "@reactive-resume/schema/resume/default";

const getResume = vi.hoisted(() => vi.fn());
vi.mock("../resume/service", () => ({ resumeService: { getById: getResume } }));
vi.mock("@reactive-resume/auth/config", () => ({
	auth: { api: { getSession: vi.fn().mockResolvedValue({ user: { id: "owner" } }) } },
	verifyOAuthToken: vi.fn(),
}));
vi.mock("@reactive-resume/db/client", () => ({
	db: { select: () => ({ from: () => ({ where: () => ({ limit: async () => [{ id: "owner", banned: false }] }) }) }) },
}));
const { documentExports } = await import("./exports");
const context = { locale: "en-US" as const, reqHeaders: new Headers() };
beforeEach(() => {
	const data = structuredClone(defaultResumeData);
	data.basics.name = "Ada Lovelace";
	data.summary.content = "<p>Builds analytical engines.</p>";
	getResume.mockResolvedValue({ id: "resume-1", name: "Ada", data });
});

it("exports saved data as round-trippable JSON, readable Markdown and a Word document", async () => {
	const json = await call(documentExports.resume, { id: "resume-1", format: "json" }, { context });
	expect(JSON.parse(await json.body.text())).toMatchObject({ basics: { name: "Ada Lovelace" } });
	expect(json.headers["content-disposition"]).toBe('attachment; filename="Ada-Lovelace-Resume.json"');
	const markdown = await call(documentExports.resume, { id: "resume-1", format: "md" }, { context });
	expect(await markdown.body.text()).toContain("Builds analytical engines.");
	const docx = await call(documentExports.resume, { id: "resume-1", format: "docx" }, { context });
	const files = unzipSync(new Uint8Array(await docx.body.arrayBuffer()));
	const xml = files["word/document.xml"];
	expect(xml).toBeDefined();
	if (!xml) throw new Error("Missing Word document");
	expect(strFromU8(xml)).toContain("Ada Lovelace");
	expect(getResume).toHaveBeenCalledWith({ id: "resume-1", userId: "owner" });
});

it("keeps editor list markers in the Word export used by API and native clients", async () => {
	const data = structuredClone(defaultResumeData);
	data.basics.name = "Ada Lovelace";
	data.summary.content = "<p>Plain paragraph</p><ul><li><p>Editor bullet</p></li><li>Plain bullet</li></ul>";
	getResume.mockResolvedValue({ id: "resume-1", name: "Ada", data });
	const docx = await call(documentExports.resume, { id: "resume-1", format: "docx" }, { context });
	const files = unzipSync(new Uint8Array(await docx.body.arrayBuffer()));
	const documentXml = files["word/document.xml"];
	const numberingXml = files["word/numbering.xml"];
	if (!documentXml || !numberingXml) throw new Error("Missing Word list definitions");
	const xml = strFromU8(documentXml);
	const plainParagraph = xml
		.match(/<w:p[ >][\s\S]*?<\/w:p>/g)
		?.find((paragraph) => paragraph.includes("Plain paragraph"));
	expect(plainParagraph).toContain("Plain paragraph");
	expect(plainParagraph).not.toContain("<w:numPr>");
	expect(plainParagraph).not.toContain("ListParagraph");
	expect(xml.match(/<w:numPr>/g)).toHaveLength(2);
	// docx resolves bullet references to numeric IDs when it packs the document.
	expect(xml.match(/<w:numId w:val="1"\/>/g)).toHaveLength(2);
	expect(strFromU8(numberingXml)).toContain('<w:num w:numId="1">');
	expect(xml).toContain("Editor bullet");
	expect(xml).toContain("Plain bullet");
	expect(strFromU8(numberingXml)).toContain('<w:numFmt w:val="bullet"/>');
});

it("exports an editable OpenDocument Text file", async () => {
	const odt = await call(documentExports.resume, { id: "resume-1", format: "odt" }, { context });
	expect(odt.headers["content-disposition"]).toContain(".odt");
	const files = unzipSync(new Uint8Array(await odt.body.arrayBuffer()));
	expect(strFromU8(files.mimetype ?? new Uint8Array())).toBe("application/vnd.oasis.opendocument.text");
	const content = files["content.xml"];
	expect(content).toBeDefined();
	if (!content) throw new Error("Missing OpenDocument content");
	const xml = strFromU8(content);
	expect(xml).toContain("Ada Lovelace");
	expect(xml).toContain("Builds analytical engines.");
});

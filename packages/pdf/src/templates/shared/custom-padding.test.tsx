// @vitest-environment happy-dom
import { expect, it } from "vite-plus/test";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import { act, createElement } from "react";
import { defaultResumeData } from "@reactive-resume/schema/resume/default";
import { ResumeDocument } from "../../document";
import { renderToBuffer } from "../../forme/testing";

/** Where the first printed text starts, in points from the page's left and top edges. */
const textStart = async (rule: string, sides = {}) => {
	const data = structuredClone(defaultResumeData);
	data.basics.name = "Margin Audit";
	data.metadata.template = "onyx";
	data.metadata.typography.body.fontFamily = "Helvetica";
	data.metadata.typography.heading.fontFamily = "Helvetica";
	Object.assign(data.metadata.page, { marginX: 47, marginY: 53, ...sides });
	data.metadata.stylesheet = { mode: "semantic", source: { languageVersion: 1, text: `@version 1; page { ${rule} }` } };

	const element = createElement(ResumeDocument, { data, template: "onyx" }) as unknown as Parameters<
		typeof renderToBuffer
	>[0];
	let bytes: Uint8Array = new Uint8Array();
	await act(async () => {
		bytes = new Uint8Array(await renderToBuffer(element));
	});
	const loadingTask = getDocument({ data: bytes, useSystemFonts: true });
	try {
		const page = await (await loadingTask.promise).getPage(1);
		const name = (await page.getTextContent()).items.find((item) => "str" in item && item.str.includes("Margin"));
		if (!name || !("transform" in name)) throw new Error("The name was not printed");
		return { left: name.transform[4], top: page.getViewport({ scale: 1 }).height - name.transform[5] - name.height };
	} finally {
		await loadingTask.destroy();
	}
};

it("keeps equal page margins when a stylesheet resets padding, as before individual margins", async () => {
	const plain = await textStart("");
	const reset = await textStart("padding: initial;");
	expect(plain.left).toBeCloseTo(47, 0);
	expect(reset).toEqual(plain);
});

it("lets custom padding override an individual page margin", async () => {
	expect((await textStart("", { marginLeft: 72 })).left).toBeCloseTo(72, 0);
	expect((await textStart("padding-horizontal: 11pt;", { marginLeft: 72 })).left).toBeCloseTo(11, 0);
	expect((await textStart("padding-left: 11pt;", { marginLeft: 72 })).left).toBeCloseTo(11, 0);
});

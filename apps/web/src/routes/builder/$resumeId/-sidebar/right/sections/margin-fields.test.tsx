// @vitest-environment happy-dom
import type { ResumeData } from "@reactive-resume/schema/resume/data";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { i18n } from "@lingui/core";
import { I18nProvider } from "@lingui/react";
import { defaultResumeData } from "@reactive-resume/schema/resume/default";
import { MarginFields } from "./margin-fields";

const state = vi.hoisted(() => ({ data: undefined as unknown as ResumeData, update: vi.fn() }));

vi.mock("@/features/resume/builder/draft", () => ({
	useCurrentResume: () => ({ data: state.data }),
	useUpdateResumeData: () => state.update,
}));

const renderFields = () =>
	render(
		<I18nProvider i18n={i18n}>
			<MarginFields />
		</I18nProvider>,
	);

beforeEach(() => {
	i18n.loadAndActivate({ locale: "en-US", messages: {} });
	state.data = structuredClone(defaultResumeData);
	state.update.mockReset().mockImplementation((mutate: (draft: ResumeData) => void) => mutate(state.data));
});
afterEach(cleanup);

describe("page margins", () => {
	it("sets both opposite sides at once, stored as marginX alone", () => {
		renderFields();
		fireEvent.change(screen.getByLabelText("Horizontal margin"), { target: { value: "20" } });
		expect(state.data.metadata.page).toMatchObject({ marginX: 20, marginY: 12 });
		expect(state.data.metadata.page).not.toHaveProperty("marginLeft");
	});

	it("shows and hides the sides of even margins without an edit, and sets one side alone", () => {
		renderFields();
		fireEvent.click(screen.getByRole("button", { name: "Set each side" }));
		fireEvent.click(screen.getByRole("button", { name: "Same on opposite sides" }));
		expect(screen.queryByLabelText("Bottom")).toBeNull();
		expect(state.update).not.toHaveBeenCalled();

		fireEvent.click(screen.getByRole("button", { name: "Set each side" }));
		fireEvent.change(screen.getByLabelText("Left"), { target: { value: "30" } });
		expect(state.data.metadata.page).toMatchObject({
			marginLeft: 30,
			marginRight: 14,
			marginTop: 12,
			marginBottom: 12,
		});
	});

	it("averages uneven margins in one edit", () => {
		Object.assign(state.data.metadata.page, { marginTop: 12, marginRight: 14, marginBottom: 12, marginLeft: 30 });
		renderFields();
		fireEvent.click(screen.getByRole("button", { name: "Same on opposite sides" }));
		expect(state.update).toHaveBeenCalledTimes(1);
		expect(state.data.metadata.page).toMatchObject({ marginX: 22, marginY: 12 });
		expect(state.data.metadata.page).not.toHaveProperty("marginLeft");
	});
});

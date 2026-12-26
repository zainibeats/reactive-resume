import type { PageMargins } from "@reactive-resume/schema/resume/data";
import { t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { useState } from "react";
import { pageMarginsOf, setPageMargins } from "@reactive-resume/schema/resume/data";
import { Button } from "@reactive-resume/ui/components/button";
import { FormControl, FormItem, FormLabel } from "@reactive-resume/ui/components/form";
import { Icon } from "@reactive-resume/ui/components/icon";
import { InputGroup, InputGroupAddon, InputGroupText } from "@reactive-resume/ui/components/input-group";
import { NumberInput } from "@/components/input/number-input";
import { useCurrentResume, useUpdateResumeData } from "@/features/resume/builder/draft";

type MarginField = { key: string; label: string; value: number; sides: (keyof PageMargins)[] };

/** The page margins: one value per axis, or one per side once they differ or the author asks for each side. */
export function MarginFields() {
	const sides = pageMarginsOf(useCurrentResume().data.metadata.page);
	const updateResumeData = useUpdateResumeData();
	const [eachSide, setEachSide] = useState(false);

	const uneven = sides.top !== sides.bottom || sides.left !== sides.right;
	const showSides = eachSide || uneven;

	// Each field sets the sides it names, so even margins stay stored as marginX and marginY.
	const fields: MarginField[] = showSides
		? [
				{ key: "left", label: t({ message: "Left", context: "Page margin side" }), value: sides.left, sides: ["left"] },
				{
					key: "right",
					label: t({ message: "Right", context: "Page margin side" }),
					value: sides.right,
					sides: ["right"],
				},
				{ key: "top", label: t({ message: "Top", context: "Page margin side" }), value: sides.top, sides: ["top"] },
				{
					key: "bottom",
					label: t({ message: "Bottom", context: "Page margin side" }),
					value: sides.bottom,
					sides: ["bottom"],
				},
			]
		: [
				{ key: "x", label: t`Horizontal margin`, value: sides.left, sides: ["left", "right"] },
				{ key: "y", label: t`Vertical margin`, value: sides.top, sides: ["top", "bottom"] },
			];

	const toggleSides = () => {
		// Even margins stay as they are, without an undo step that changes nothing.
		if (uneven) {
			// Back to one value per axis: each takes the average of its two sides.
			updateResumeData(
				(draft) => {
					const { top, right, bottom, left } = pageMarginsOf(draft.metadata.page);
					const x = (left + right) / 2;
					const y = (top + bottom) / 2;
					setPageMargins(draft.metadata.page, { top: y, right: x, bottom: y, left: x });
				},
				{ newStep: true },
			);
		}
		setEachSide(!showSides);
	};

	return (
		<>
			{fields.map((field) => (
				<FormItem key={field.key}>
					<FormLabel>{field.label}</FormLabel>
					<InputGroup>
						<FormControl
							render={
								<NumberInput
									value={field.value}
									min={0}
									max={100}
									step={1}
									onValueChange={(value) =>
										updateResumeData(
											(draft) => {
												const margins = pageMarginsOf(draft.metadata.page);
												for (const side of field.sides) margins[side] = value;
												setPageMargins(draft.metadata.page, margins);
											},
											{ coalesceKey: `margin-${field.key}` },
										)
									}
								/>
							}
						/>
						<InputGroupAddon align="inline-end">
							<InputGroupText>pt</InputGroupText>
						</InputGroupAddon>
					</InputGroup>
				</FormItem>
			))}
			<Button variant="ghost" size="sm" className="col-span-full justify-self-start" onClick={toggleSides}>
				<Icon name={showSides ? "link-simple-horizontal" : "link-simple-horizontal-break"} />
				{showSides ? <Trans>Same on opposite sides</Trans> : <Trans>Set each side</Trans>}
			</Button>
		</>
	);
}

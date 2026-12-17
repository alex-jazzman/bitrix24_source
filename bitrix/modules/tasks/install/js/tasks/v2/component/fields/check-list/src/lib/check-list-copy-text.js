export type CheckListCopySelection = {
	itemId: number | string,
	// Visible text from the DOM selection.
	selectedText: string,
	level: number,
	isChecklistTitle: boolean,
};

export function buildCopyText(
	selection: CheckListCopySelection[],
	numbers: Map<number | string, string>,
): string
{
	return selection.map(({ itemId, selectedText, level, isChecklistTitle }) => {
		const number = numbers.get(itemId);
		if (isChecklistTitle || !number)
		{
			return selectedText;
		}

		return `${'\t'.repeat(Math.max(0, level - 1))}${number}. ${selectedText}`;
	}).join('\n');
}

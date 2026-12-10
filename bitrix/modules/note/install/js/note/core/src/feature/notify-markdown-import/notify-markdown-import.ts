import { Loc } from 'main.core';
import { notify } from 'note.ui.notify';

export type MarkdownSelectionNotice = {
	skipped: number,
	overflow: number,
	validCount: number,
};

export type MarkdownImportSummary = {
	created: number,
	total: number,
};

export function notifySelection({ skipped, overflow, validCount }: MarkdownSelectionNotice): void
{
	if (skipped > 0)
	{
		show(Loc.getMessage('NOTE_CORE_MD_FILES_SKIPPED', { '#COUNT#': String(skipped) }));
	}

	if (overflow > 0)
	{
		show(Loc.getMessage('NOTE_CORE_MD_FILES_LIMIT', { '#COUNT#': String(overflow) }));
	}

	if (validCount === 0)
	{
		show(Loc.getMessage('NOTE_CORE_MD_FILES_NONE'));
	}
}

// Full success shows a clean count; the "N of M" form is kept only when some files failed,
// where the discrepancy is the useful signal.
export function notifyImportSummary({ created, total }: MarkdownImportSummary): void
{
	show(
		created === total
			? Loc.getMessage('NOTE_CORE_MD_FILES_CREATED', { '#COUNT#': String(created) })
			: Loc.getMessage('NOTE_CORE_MD_FILES_CREATED_PARTIAL', {
				'#CREATED#': String(created),
				'#TOTAL#': String(total),
			}),
	);
}

function show(content: string | null | undefined): void
{
	notify({ content: content ?? '', position: 'top-right' });
}

export type ReadingHeaderInput = {
	isLoading: boolean,
	isPreviewing: boolean,
	isEditMode: boolean,
	isArchived: boolean,
	isTrashed: boolean,
	isPublic: boolean,
	canShowEdit: boolean,
	canShowRestore: boolean,
	isSaving: boolean,
	hasToc: boolean,
	canUndo: boolean,
	canRedo: boolean,
};

export type ReadingHeaderButton = {
	id: string,
	icon: string,
	label: string,
	active?: boolean,
	disabled?: boolean,
};

/**
 * Deleting a base moves every document it held into the bin, so isTrashed alone covers that case too.
 * `isEditMode` keeps the button alive when the right disappears mid-session: without it "Done" would
 * vanish and leave the author inside an edit session with no way out.
 */
export function canShowEditButton(state: {
	canEdit: boolean,
	isEditMode: boolean,
	isArchived: boolean,
	isTrashed: boolean,
}): boolean
{
	return (Boolean(state.canEdit) || Boolean(state.isEditMode)) && !state.isArchived && !state.isTrashed;
}

/**
 * The bin and the archive gate the restore apart: the bin by the restore right of the document, the
 * archive by the right to edit the base it lies in.
 */
export function canShowRestoreButton(state: {
	isLoading: boolean,
	isPreviewing: boolean,
	isArchived: boolean,
	isTrashed: boolean,
	canRestore: boolean,
	canEditCollection: boolean,
}): boolean
{
	if (state.isLoading || state.isPreviewing)
	{
		return false;
	}

	if (state.isTrashed)
	{
		return Boolean(state.canRestore);
	}

	return Boolean(state.isArchived) && Boolean(state.canEditCollection);
}

/**
 * Buttons of the reading header on the phone, in their order: contents, the document menu and the pencil at
 * the far end, where "Done" stands in edit mode, so nothing moves on the way in and out of the editing.
 * Restore comes before the menu. A visitor of a public link gets the contents only.
 * In edit mode: undo, redo, contents, the menu and "Done" as a word at the far end.
 */
export function buildReadingHeaderButtons(input: ReadingHeaderInput, messages: Object): ReadingHeaderButton[]
{
	const toc = [];
	if (input.hasToc && !input.isPreviewing)
	{
		toc.push({
			id: 'toc',
			icon: 'toc',
			label: messages.toc ?? '',
		});
	}

	if (input.isPublic)
	{
		return toc;
	}

	const more = {
		id: 'more',
		icon: 'more',
		label: messages.more ?? '',
		disabled: Boolean(input.isLoading),
	};
	const primary = resolvePrimaryButton(input, messages);
	if (primary?.id === 'done')
	{
		return [
			{ id: 'undo', icon: 'undo', label: messages.undo ?? '', disabled: !input.canUndo },
			{ id: 'redo', icon: 'redo', label: messages.redo ?? '', disabled: !input.canRedo },
			...toc,
			more,
			primary,
		];
	}

	if (primary?.id === 'edit')
	{
		return [...toc, more, primary];
	}

	return [...toc, ...(primary ? [primary] : []), more];
}

function resolvePrimaryButton(input: ReadingHeaderInput, messages: Object): ?ReadingHeaderButton
{
	if (input.canShowRestore)
	{
		return {
			id: 'restore',
			icon: 'restore',
			label: (input.isTrashed ? messages.restoreFromTrash : messages.restore) ?? '',
		};
	}

	if (!input.canShowEdit || input.isPreviewing)
	{
		return null;
	}

	const disabled = Boolean(input.isLoading || input.isSaving);
	if (input.isEditMode)
	{
		// A word, not a picture: the shell and the row draw a button without an icon as its label.
		return { id: 'done', icon: '', label: messages.done ?? '', active: true, disabled };
	}

	return { id: 'edit', icon: 'edit', label: messages.edit ?? '', disabled };
}

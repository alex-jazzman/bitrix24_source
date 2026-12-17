import { type CustomSectionEntry } from '../../model/type-hub-store';

export type WorkspaceId = number | string;

export type WorkspaceSelection = {
	customSectionId: WorkspaceId;
	additionalCustomSectionIds: WorkspaceId[];
};

export type WorkspaceControlData = WorkspaceSelection & {
	customSections: CustomSectionEntry[];
};

export type WorkspaceDialogItem = {
	id: WorkspaceId;
	entityId: string;
	title: string;
	tabs: string;
	badges: Array<{ title: string }>;
};

export type WorkspaceDialogItems = {
	items: WorkspaceDialogItem[];
	selectedItems: WorkspaceDialogItem[];
};

type PrimaryTagStyle = {
	bgColor: string;
	textColor: string;
};

type TagLike = {
	getId: () => WorkspaceId;
	getEntityId: () => string;
	setTitle: (title: string) => void;
	setBgColor: (color: string | null) => void;
	setTextColor: (color: string | null) => void;
	isRendered?: () => boolean;
	render?: () => void;
};

type DialogItemLike = {
	getId: () => WorkspaceId;
	getEntityId: () => string;
	getTitle: () => string;
	setBadges: (badges: Array<{ title: string }>) => void;
};

type SearchRevealable = {
	hideAddButton?: () => void;
	showTextBox?: () => void;
};

type SelectorLike = {
	getTags?: () => TagLike[];
	getDialog?: () => { getItems?: () => DialogItemLike[] } | null;
};

export const WORKSPACE_ENTITY_ID = 'custom-section';

const PRIMARY_TAG_STYLE: PrimaryTagStyle = Object.freeze({
	bgColor: 'var(--ui-color-accent-soft-blue-3)',
	textColor: 'var(--ui-color-accent-soft-element-blue)',
});

// Primary (the isSelected one) first, then the additional ones in their saved order. A section flagged
// additional but missing from the ids (an inline-editor id the server has just replaced) goes last.
export function orderSelectedWorkspaces(
	sections: CustomSectionEntry[],
	additionalIds: WorkspaceId[],
): CustomSectionEntry[]
{
	const ordered: CustomSectionEntry[] = [];
	const append = (section: CustomSectionEntry | undefined): void => {
		if (section && !ordered.includes(section))
		{
			ordered.push(section);
		}
	};

	append(sections.find((section) => section.isSelected));
	additionalIds.forEach((id) => {
		append(sections.find((section) => isSameWorkspace(section.id, id)));
	});
	sections.filter((section) => section.isAdditional).forEach((section) => append(section));

	return ordered;
}

// The first selected workplace is primary, the rest are additional; nothing selected means CRM.
export function splitWorkspaceSelection(selectedIds: WorkspaceId[]): WorkspaceSelection
{
	const [primaryId, ...additionalIds] = selectedIds;

	return {
		customSectionId: primaryId ?? 0,
		additionalCustomSectionIds: additionalIds,
	};
}

// Only the primary workplace carries the permissions, so only its change resets them.
export function isPrimaryWorkspaceChanged(
	originalPrimaryId: WorkspaceId | null,
	selectedIds: WorkspaceId[],
): boolean
{
	return !isSameWorkspace(originalPrimaryId ?? 0, selectedIds[0] ?? 0);
}

export function shouldShowPermissionsResetAlert(
	meta: { isNew: boolean, permissionsUrl: string | null },
	originalPrimaryId: WorkspaceId | null,
	selectedIds: WorkspaceId[],
	enabled: boolean,
): boolean
{
	if (meta.permissionsUrl === null || meta.isNew)
	{
		return false;
	}

	return isPrimaryWorkspaceChanged(originalPrimaryId, enabled ? selectedIds : []);
}

export function buildWorkspaceControlData(
	enabled: boolean,
	selectedIds: WorkspaceId[],
	customSections: CustomSectionEntry[],
): WorkspaceControlData
{
	return {
		...splitWorkspaceSelection(enabled ? selectedIds : []),
		customSections,
	};
}

// Dialog items of the workplaces, the selected ones in the given order; the first is badged primary.
// There is no "not selected" item: an empty selection is the CRM placement.
export function buildWorkspaceDialogItems(
	sections: CustomSectionEntry[],
	selectedIds: WorkspaceId[],
	primaryBadge: string,
): WorkspaceDialogItems
{
	const primaryId = selectedIds[0] ?? null;
	const items = sections.map((section) => ({
		id: section.id,
		entityId: WORKSPACE_ENTITY_ID,
		title: section.title,
		tabs: 'recents',
		badges: buildPrimaryBadges(primaryId !== null && isSameWorkspace(section.id, primaryId), primaryBadge),
	}));
	const selectedItems: WorkspaceDialogItem[] = [];
	selectedIds.forEach((id) => {
		const item = items.find((candidate) => isSameWorkspace(candidate.id, id));
		if (item && !selectedItems.includes(item))
		{
			selectedItems.push(item);
		}
	});

	return { items, selectedItems };
}

export function createWorkspaceSelectorOptions(
	dialogItems: WorkspaceDialogItems,
	targetNode: HTMLElement | null,
): Record<string, any>
{
	return {
		multiple: true,
		dialogOptions: {
			items: dialogItems.items,
			selectedItems: dialogItems.selectedItems,
			dropdownMode: true,
			height: 200,
			showAvatars: false,
			targetNode,
		},
	};
}

// The compact dialog is opened from the passport button, past the TagSelector's own add button, so the search
// field the dialog focuses stays hidden and the focus stays on the button. Reveal it the way the add button
// does; the dialog hides it back on close.
export function revealWorkspaceSearch(selector: SearchRevealable | null): void
{
	selector?.hideAddButton?.();
	selector?.showTextBox?.();
}

// After the dialog closes, the focus goes back to its opener only when it is lost or left in the hidden
// selector host; a click elsewhere keeps the focus where the user put it.
export function shouldReturnFocusToOpener(activeElement: Element | null, host: Element | null): boolean
{
	if (activeElement === null || activeElement.tagName === 'BODY')
	{
		return true;
	}

	return host !== null && host.contains(activeElement);
}

// The dialog is anchored to a wrapper around the passport button; the focus goes to the button itself.
export function findWorkspaceDialogOpener(targetNode: HTMLElement | null): HTMLElement | null
{
	if (targetNode === null)
	{
		return null;
	}

	return targetNode.matches('button') ? targetNode : targetNode.querySelector('button');
}

// The first tag and its dialog item are marked primary, every other one is reset to the plain look.
export function applyPrimaryWorkspaceBadge(selector: SelectorLike | null, primaryBadge: string): void
{
	const dialogItems = (selector?.getDialog?.()?.getItems?.() ?? [])
		.filter((item) => item.getEntityId() === WORKSPACE_ENTITY_ID)
	;
	const tags = (selector?.getTags?.() ?? []).filter((tag) => tag.getEntityId() === WORKSPACE_ENTITY_ID);
	const primaryId = tags.length > 0 ? tags[0].getId() : null;
	const isPrimary = (id: WorkspaceId): boolean => primaryId !== null && isSameWorkspace(id, primaryId);

	dialogItems.forEach((item) => {
		item.setBadges(buildPrimaryBadges(isPrimary(item.getId()), primaryBadge));
	});

	tags.forEach((tag) => {
		const item = dialogItems.find((candidate) => isSameWorkspace(candidate.getId(), tag.getId()));
		const title = item?.getTitle() ?? '';
		if (isPrimary(tag.getId()))
		{
			tag.setTitle(primaryBadge === '' ? title : `${title} (${primaryBadge})`);
			tag.setBgColor(PRIMARY_TAG_STYLE.bgColor);
			tag.setTextColor(PRIMARY_TAG_STYLE.textColor);
		}
		else
		{
			tag.setTitle(title);
			tag.setBgColor(null);
			tag.setTextColor(null);
		}

		if (tag.isRendered?.())
		{
			tag.render?.();
		}
	});
}

function buildPrimaryBadges(isPrimary: boolean, primaryBadge: string): Array<{ title: string }>
{
	return isPrimary && primaryBadge !== '' ? [{ title: primaryBadge }] : [];
}

function isSameWorkspace(a: WorkspaceId, b: WorkspaceId): boolean
{
	return String(a) === String(b);
}

import { type LabelDto, resolveLabelColor } from 'mail.label.core';

export const LABEL_ENTITY_ID = 'mail-label';
export const LABEL_TAB_ID = 'labels';

export type SelectorItem = {
	id: number,
	entityId: string,
	title: string,
	tabs: string[],
	selected: boolean,
	avatarOptions: { bgColor: string, bgImage: string },
};

export function buildSelectorItems(labels: LabelDto[], selectedLabelIds: Set<number>): SelectorItem[]
{
	return labels.map((label: LabelDto): SelectorItem => ({
		id: label.id,
		entityId: LABEL_ENTITY_ID,
		title: label.name,
		tabs: [LABEL_TAB_ID],
		selected: selectedLabelIds.has(label.id),
		// The avatar slot of the selector is where an item shows its color; without an image it is
		// a plain circle, and the slot is aria-hidden, so the title stays the item's whole meaning.
		avatarOptions: { bgColor: resolveLabelColor(label.color), bgImage: 'none' },
	}));
}

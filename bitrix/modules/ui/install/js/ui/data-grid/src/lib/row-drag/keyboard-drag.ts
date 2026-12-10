import { Loc } from 'main.core';

import { type DropSlot } from './drop-slots';

/**
 * A row or a group lifted by the keyboard: it starts at the place it stands at, or the one given, and goes by the
 * arrows from place to place in the order of the body; the first and the last place hold it.
 */
export class KeyboardDrag<T extends { isOrigin: boolean }>
{
	#slots: T[];
	#index: number;

	constructor(slots: T[], start: T | null = null)
	{
		this.#slots = slots;
		const index = start === null ? -1 : slots.indexOf(start);
		this.#index = Math.max(0, index === -1 ? slots.findIndex((slot: T): boolean => slot.isOrigin) : index);
	}

	current(): T
	{
		return this.#slots[this.#index];
	}

	step(delta: -1 | 1): T
	{
		this.#index = Math.min(Math.max(this.#index + delta, 0), this.#slots.length - 1);

		return this.current();
	}

	/**
	 * Takes the places found anew, as the body changes under a lifted row, and stands at the one the current place
	 * is now; null when it is gone.
	 */
	resync(slots: T[], isCurrent: (slot: T) => boolean): T | null
	{
		const index = slots.findIndex(isCurrent);
		if (index === -1)
		{
			return null;
		}

		this.#slots = slots;
		this.#index = index;

		return this.current();
	}
}

/** A row lifted by the keyboard among its places. */
export type KeyboardRowDrag = KeyboardDrag<DropSlot>;
export const KeyboardRowDrag = KeyboardDrag;

/** The place a screen reader tells: its number in its list, and the parent or the group the list is of. */
export function describeSlot(slot: DropSlot, groupTitle: string | null, parentTitle: string | null): string
{
	const place = { '#POSITION#': String(slot.position), '#COUNT#': String(slot.count) };
	if (slot.parentId !== null && parentTitle !== null)
	{
		const parent = { ...place, '#PARENT#': parentTitle };

		return Loc.getMessage('UI_DATA_GRID_ROW_DRAG_POSITION_PARENT_ARIA', parent) ?? '';
	}

	if (slot.groupKey !== null && groupTitle !== null)
	{
		return Loc.getMessage('UI_DATA_GRID_ROW_DRAG_POSITION_GROUP_ARIA', { ...place, '#GROUP#': groupTitle }) ?? '';
	}

	return Loc.getMessage('UI_DATA_GRID_ROW_DRAG_POSITION_ARIA', place) ?? '';
}

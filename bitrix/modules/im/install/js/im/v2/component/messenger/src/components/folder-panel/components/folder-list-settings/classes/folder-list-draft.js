import { type ImModelFolder } from 'im.v2.model';
import { type FolderListSaveFields } from 'im.v2.provider.service.folder';

export type FolderListDraftState = {
	order: number[],
	hiddenOrder: number[],
	hideMarks: number[],
	restoreMarks: number[],
};

export type FolderListRegistry = {
	visible: ImModelFolder[],
	hidden: ImModelFolder[],
	sortedIds: number[],
};

export type FolderListDrop = {
	visibleIds: number[],
	hiddenIds: number[],
	droppedId: number,
};

const NO_SLOT = -1;

const union = (list: number[], added: number[]): number[] => {
	return [...list, ...added.filter((item) => !list.includes(item))];
};

const without = (list: number[], removed: number[]): number[] => {
	return list.filter((item) => !removed.includes(item));
};

const isSameList = (first: number[], second: number[]): boolean => {
	return first.length === second.length && first.every((item, index) => item === second[index]);
};

const keepSlots = (visibleIds: number[], carriedIds: number[], previousOrder: number[]): number[] => {
	const order = [...visibleIds];
	carriedIds
		.map((folderId) => ({ folderId, slot: previousOrder.indexOf(folderId) }))
		.sort((first, second) => first.slot - second.slot)
		.forEach(({ folderId, slot }) => order.splice(slot, 0, folderId));

	return order;
};

export class FolderListDraft
{
	#state: FolderListDraftState;
	#visible: Map<number, ImModelFolder>;
	#hidden: Map<number, ImModelFolder>;
	#sortedIds: number[];

	static createState(): FolderListDraftState
	{
		return { order: [], hiddenOrder: [], hideMarks: [], restoreMarks: [] };
	}

	constructor(state: FolderListDraftState, registry: FolderListRegistry)
	{
		this.#state = state;
		this.#visible = new Map(registry.visible.map((folder) => [folder.id, folder]));
		this.#hidden = new Map(registry.hidden.map((folder) => [folder.id, folder]));
		this.#sortedIds = registry.sortedIds;
	}

	getVisibleRows(): ImModelFolder[]
	{
		return this.#getFolders(this.#getOrder().filter((folderId) => this.isShown(folderId)));
	}

	getHiddenRows(): ImModelFolder[]
	{
		const rowIds = this.#arrange(this.#state.hiddenOrder, [...this.#hidden.keys()])
			.filter((folderId) => !this.isShown(folderId));

		return this.#getFolders(rowIds);
	}

	getSaveFields(): FolderListSaveFields
	{
		return {
			order: this.#getOrder(),
			restore: [...this.#hidden.keys()].filter((folderId) => this.#isRestoreMarked(folderId)),
			hide: [...this.#visible.keys()].filter((folderId) => this.#isHideMarked(folderId)),
		};
	}

	hasChanges(): boolean
	{
		const { order, restore, hide } = this.getSaveFields();

		return restore.length > 0 || hide.length > 0 || !isSameList(order, [...this.#visible.keys()]);
	}

	/**
	 * Whether the row stands among the visible ones: the section it is drawn in and, once the screen is
	 * saved, what the folder is going to be. The controls of the row follow it - the mark "Show" belongs
	 * to the hidden section, the item "Hide" of the row menu to the visible one.
	 */
	isShown(folderId: number): boolean
	{
		if (this.#hidden.has(folderId))
		{
			return this.#isRestoreMarked(folderId) && this.#state.order.includes(folderId);
		}

		return !(this.#isHideMarked(folderId) && this.#state.hiddenOrder.includes(folderId));
	}

	canDropIntoHidden(folderId: number): boolean
	{
		return this.#hidden.has(folderId) || this.#canBeHidden(folderId);
	}

	/**
	 * The answer of the row to the single question its controls ask - is this folder going to be seen.
	 * A hidden folder is marked to come back and a visible one to go away, so one and the same answer
	 * means the opposite mark on the two sides of the screen.
	 */
	withVisibility(folderId: number, shown: boolean): FolderListDraftState
	{
		return this.#withMark(folderId, this.#hidden.has(folderId) ? shown : !shown);
	}

	withDrop({ visibleIds, hiddenIds, droppedId }: FolderListDrop): FolderListDraftState
	{
		const carriedDown = hiddenIds.filter((folderId) => this.#visible.has(folderId));
		const carriedUp = visibleIds.filter((folderId) => this.#hidden.has(folderId));
		const landedHome = this.#visible.has(droppedId)
			? visibleIds.includes(droppedId)
			: hiddenIds.includes(droppedId);
		const undone = landedHome ? [droppedId] : [];

		return {
			order: keepSlots(visibleIds, carriedDown, this.#getOrder()),
			hiddenOrder: hiddenIds.filter((folderId) => this.canDropIntoHidden(folderId)),
			hideMarks: without(union(this.#state.hideMarks, carriedDown.filter((id) => this.#canBeHidden(id))), undone),
			restoreMarks: without(union(this.#state.restoreMarks, carriedUp), undone),
		};
	}

	#withMark(folderId: number, marked: boolean): FolderListDraftState
	{
		const { order, hiddenOrder, hideMarks, restoreMarks } = this.#state;
		if (!marked)
		{
			return {
				order: this.#hidden.has(folderId) ? without(order, [folderId]) : order,
				hiddenOrder: this.#visible.has(folderId) ? without(hiddenOrder, [folderId]) : hiddenOrder,
				hideMarks: without(hideMarks, [folderId]),
				restoreMarks: without(restoreMarks, [folderId]),
			};
		}

		// The mark carries the row into the section it is heading for, the way a drag does: the screen
		// says what a folder will be by where it stands, and a row standing still under a set mark
		// would be saying two things at once. Waiting for the save is said by the mark itself.
		if (this.#hidden.has(folderId))
		{
			return {
				...this.#state,
				order: this.#getOrderWithRestoredFolder(folderId),
				restoreMarks: union(restoreMarks, [folderId]),
			};
		}

		return {
			...this.#state,
			hiddenOrder: union(this.getHiddenRows().map((folder: ImModelFolder) => folder.id), [folderId]),
			hideMarks: union(hideMarks, [folderId]),
		};
	}

	/**
	 * The visible order with a folder marked to come back: the folder returns in front of the first row
	 * that stands after it in the registry, or to the end when none does. The registry keeps the order of
	 * the server, so the row is drawn where the save is going to leave it.
	 */
	#getOrderWithRestoredFolder(folderId: number): number[]
	{
		const currentOrder = this.#getOrder();
		const newSlot = currentOrder.findIndex((rowId: number) => this.#isAfterInRegistry(rowId, folderId));
		if (newSlot === NO_SLOT)
		{
			return [...currentOrder, folderId];
		}

		const rowsBefore = currentOrder.slice(0, newSlot);
		const rowsAfter = currentOrder.slice(newSlot);

		return [...rowsBefore, folderId, ...rowsAfter];
	}

	#isAfterInRegistry(rowId: number, folderId: number): boolean
	{
		return this.#sortedIds.indexOf(rowId) > this.#sortedIds.indexOf(folderId);
	}

	#getOrder(): number[]
	{
		return this.#arrange(this.#state.order, [...this.#visible.keys()])
			.filter((folderId) => this.#visible.has(folderId) || this.isShown(folderId));
	}

	#arrange(preferred: number[], fallback: number[]): number[]
	{
		return union(preferred.filter((folderId) => this.#has(folderId)), fallback);
	}

	#isHideMarked(folderId: number): boolean
	{
		return this.#visible.has(folderId) && this.#state.hideMarks.includes(folderId);
	}

	#isRestoreMarked(folderId: number): boolean
	{
		return this.#hidden.has(folderId) && this.#state.restoreMarks.includes(folderId);
	}

	#canBeHidden(folderId: number): boolean
	{
		return this.#visible.get(folderId)?.canHide === true;
	}

	#has(folderId: number): boolean
	{
		return this.#visible.has(folderId) || this.#hidden.has(folderId);
	}

	#getFolder(folderId: number): ImModelFolder
	{
		return this.#visible.get(folderId) ?? this.#hidden.get(folderId);
	}

	#getFolders(folderIds: number[]): ImModelFolder[]
	{
		return folderIds.map((folderId) => this.#getFolder(folderId));
	}
}

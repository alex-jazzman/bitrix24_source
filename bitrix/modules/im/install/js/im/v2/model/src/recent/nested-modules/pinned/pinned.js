import { BuilderModel, type GetterTree, type MutationTree } from 'ui.vue3.vuex';

type PinnedState = {
	byFolder: {
		[folderId: number]: Set<string>
	},
};

type FolderPinsPayload = {
	folderId: number,
	dialogIds: string[],
};

type ToggleInFolderPayload = {
	folderId: number,
	dialogId: string,
	pinned: boolean,
};

// Pins of a folder are a set of their own, told apart from the item flag of the list row:
// the same chat can be pinned in one folder and loose in another.
// A whole page of pins arrives through two mutations, and which one the writer may use is decided by
// how much of the folder that writer has seen: setFolderPins replaces the set and belongs to a reader
// of the whole folder, addFolderPins only adds and belongs to a reader of a slice of it - a filtered
// read carries fewer pinned rows, so replacing from it would drop the pins its filter hid.
export class PinnedModel extends BuilderModel
{
	getState(): PinnedState
	{
		return {
			byFolder: {},
		};
	}

	getGetters(): GetterTree
	{
		return {
			// A folder that has not been loaded yet has an empty set, never an absent one:
			// the caller reads a set and does not check for existence.
			/** @function recent/pinned/getByFolder */
			getByFolder: (state: PinnedState) => (folderId: number): Set<string> => {
				return state.byFolder[folderId] ?? new Set();
			},
		};
	}

	/* eslint-disable no-param-reassign */
	getMutations(): MutationTree
	{
		return {
			setFolderPins: (state: PinnedState, payload: FolderPinsPayload) => {
				const { folderId, dialogIds } = payload;

				state.byFolder[folderId] = new Set(dialogIds);
			},
			addFolderPins: (state: PinnedState, payload: FolderPinsPayload) => {
				const { folderId, dialogIds } = payload;
				const currentPins = state.byFolder[folderId] ?? new Set();

				state.byFolder[folderId] = new Set([...currentPins, ...dialogIds]);
			},
			toggleInFolder: (state: PinnedState, payload: ToggleInFolderPayload) => {
				const { folderId, dialogId, pinned } = payload;

				if (!state.byFolder[folderId])
				{
					state.byFolder[folderId] = new Set();
				}

				if (pinned)
				{
					state.byFolder[folderId].add(dialogId);
				}
				else
				{
					state.byFolder[folderId].delete(dialogId);
				}
			},
		};
	}
}

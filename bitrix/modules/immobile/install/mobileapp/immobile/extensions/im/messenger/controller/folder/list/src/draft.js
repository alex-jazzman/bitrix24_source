/**
 * @module im/messenger/controller/folder/list/draft
 */
jn.define('im/messenger/controller/folder/list/draft', (require, exports, module) => {
	const { Type } = require('type');
	const { canHideFolder } = require('im/messenger/controller/recent/service/lib/folder-composition');

	const union = (list, added) => [...list, ...added.filter((folderId) => !list.includes(folderId))];

	const without = (list, removed) => list.filter((folderId) => !removed.includes(folderId));

	const isSameSequence = (first, second) => {
		return first.length === second.length && first.every((folderId, index) => folderId === second[index]);
	};

	/**
	 * Builds a sequence in which the kept ids stand at the slots they hold in the previous one,
	 * so a folder the user placed by hand keeps its place while the rest follows the incoming order.
	 */
	const keepSlots = (sequence, kept, previous) => {
		const order = [...sequence];
		kept
			.map((folderId) => ({ folderId, slot: previous.indexOf(folderId) }))
			.sort((first, second) => first.slot - second.slot)
			.forEach(({ folderId, slot }) => order.splice(slot < 0 ? order.length : slot, 0, folderId))
		;

		return order;
	};

	const toFolderMap = (folders) => {
		return new Map((Type.isArray(folders) ? folders : []).map((folder) => [folder.id, folder]));
	};

	/**
	 * The edits the user makes on the folder list screen: the order of the navigation, the folders
	 * to bring back and the folders to take away. Holds ids alone - the rows are always drawn from
	 * the model, so a folder renamed or deleted elsewhere shows up at once and the edits survive it.
	 * Knows nothing of the layout, of the list view and of the network, as the sources draft does.
	 *
	 * A marked folder moves to the section it is heading for right away; a row has no state of its
	 * own saying it waits for a save.
	 */
	class FolderListDraft
	{
		#visible;
		#hidden;
		#order;
		#hiddenOrder;
		#toShow;
		#toHide;
		#movedIds;

		/**
		 * @param {{visible: Array<FolderModelState>, hidden: Array<FolderModelState>}} folders
		 */
		constructor(folders)
		{
			this.#order = [];
			this.#hiddenOrder = [];
			this.#toShow = new Set();
			this.#toHide = new Set();
			this.#movedIds = new Set();

			this.syncFolders(folders);
		}

		/**
		 * The two lists of the model are the baseline the edits are read against, so they are taken
		 * again on every mutation the screen hears.
		 *
		 * @param {{visible: Array<FolderModelState>, hidden: Array<FolderModelState>}} folders
		 */
		syncFolders(folders)
		{
			this.#visible = toFolderMap(folders?.visible);
			this.#hidden = toFolderMap(folders?.hidden);
		}

		/**
		 * @return {Array<FolderModelState>}
		 */
		getVisibleRows()
		{
			return this.#toRows(this.#getOrder().filter((folderId) => this.isShown(folderId)));
		}

		/**
		 * @return {Array<FolderModelState>}
		 */
		getHiddenRows()
		{
			return this.#toRows(this.#getHiddenOrder().filter((folderId) => !this.isShown(folderId)));
		}

		/**
		 * The single visibility edit of a row, whichever section it stands in: a hidden folder is
		 * marked to come back, a visible one to go away, and the same call taken twice leaves no mark.
		 * A folder coming back by this edit stands at the slot it has been holding, read off the sort
		 * key the server keeps its rows by.
		 *
		 * @param {number} folderId
		 */
		toggleVisibility(folderId)
		{
			if (this.#hidden.has(folderId))
			{
				this.#setShowMark(folderId, !this.#toShow.has(folderId));

				return;
			}

			if (this.#visible.has(folderId))
			{
				this.#setHideMark(folderId, !this.#toHide.has(folderId));
			}
		}

		/**
		 * A row carried by a drag inside the visible section - the only gesture the screen has, so a
		 * drag says a position and never a visibility edit. The folders on their way out keep the
		 * slots they held: the save sends them among the visible ones until it is written.
		 *
		 * @param {{folderId: number, index: number}} drop - index within the visible section
		 */
		moveTo({ folderId, index })
		{
			const shownIds = this.getVisibleRows().map((row) => row.id);
			if (!shownIds.includes(folderId))
			{
				return;
			}

			const previousOrder = this.#getOrder();
			const next = without(shownIds, [folderId]);
			next.splice(Math.min(Math.max(index, 0), next.length), 0, folderId);

			this.#order = keepSlots(next, without(previousOrder, next), previousOrder);
			this.#movedIds.add(folderId);
		}

		/**
		 * Whether the row stands among the visible ones: the section it is drawn in, and with it the
		 * side of the visibility edit its menu offers.
		 *
		 * @param {number} folderId
		 * @return {boolean}
		 */
		isShown(folderId)
		{
			return this.#hidden.has(folderId) ? this.#toShow.has(folderId) : !this.#toHide.has(folderId);
		}

		/**
		 * @return {boolean}
		 */
		isChanged()
		{
			const { folderIds, foldersToShow, foldersToHide } = this.getSaveFields();

			return foldersToShow.length > 0
				|| foldersToHide.length > 0
				|| !isSameSequence(folderIds, [...this.#visible.keys()])
			;
		}

		/**
		 * What the save of the screen sends. The order carries the folders going away as well: they
		 * are visible until the save is written, and a decision is said by the two sets alone.
		 *
		 * @return {{folderIds: Array<number>, foldersToShow: Array<number>, foldersToHide: Array<number>}}
		 */
		getSaveFields()
		{
			return {
				folderIds: this.#getOrder(),
				foldersToShow: [...this.#hidden.keys()].filter((folderId) => this.#toShow.has(folderId)),
				foldersToHide: [...this.#visible.keys()].filter((folderId) => this.#toHide.has(folderId)),
			};
		}

		/**
		 * Moves the baseline onto what the server applied and spends every edit. Called after a
		 * successful save alone: after a refusal the edits stay and can be sent again.
		 *
		 * @param {{visible: Array<FolderModelState>, hidden: Array<FolderModelState>}} applied
		 */
		markSaved(applied)
		{
			this.syncFolders(applied);
			this.reset();
		}

		/**
		 * Drops every edit at once - the only case where the whole choice of the user disappears.
		 */
		reset()
		{
			this.#order = [];
			this.#hiddenOrder = [];
			this.#toShow.clear();
			this.#toHide.clear();
			this.#movedIds.clear();
		}

		/**
		 * The folder is gone: it leaves the order and both sets, and the edits of the rest stay.
		 *
		 * @param {number} folderId
		 */
		forget(folderId)
		{
			this.#toShow.delete(folderId);
			this.#toHide.delete(folderId);
			this.#movedIds.delete(folderId);
			this.#order = without(this.#order, [folderId]);
			this.#hiddenOrder = without(this.#hiddenOrder, [folderId]);
		}

		/**
		 * The folder changed visibility elsewhere: the row follows the model, and the edit that asked
		 * for exactly what happened has nothing left to ask. The edits of the other folders stay.
		 *
		 * @param {number} folderId
		 */
		moveToActualSection(folderId)
		{
			this.#toShow.delete(folderId);
			this.#toHide.delete(folderId);

			if (this.#visible.has(folderId))
			{
				this.#hiddenOrder = without(this.#hiddenOrder, [folderId]);
				if (!this.#order.includes(folderId))
				{
					this.#order = this.#withHeldSlot(folderId);
				}

				return;
			}

			this.#order = without(this.#order, [folderId]);
		}

		/**
		 * The order of the server applied to the folders the user did not move: the sequence they
		 * built by hand stays theirs until it is saved, and a folder they marked to come back keeps
		 * the slot it stands at.
		 *
		 * @param {Array<number>} serverOrderedIds - the visible folders in the order of the model
		 */
		applyServerOrder(serverOrderedIds)
		{
			const incoming = (Type.isArray(serverOrderedIds) ? serverOrderedIds : [])
				.filter((folderId) => this.#visible.has(folderId))
			;
			const previous = this.#getOrder();
			const kept = previous.filter(
				(folderId) => this.#movedIds.has(folderId) || !incoming.includes(folderId),
			);

			this.#order = keepSlots(without(incoming, kept), kept, previous);
		}

		#setShowMark(folderId, marked)
		{
			if (marked)
			{
				this.#toShow.add(folderId);
				this.#order = this.#withHeldSlot(folderId);

				return;
			}

			this.#toShow.delete(folderId);
			this.#order = without(this.#order, [folderId]);
		}

		#setHideMark(folderId, marked)
		{
			if (!marked)
			{
				this.#toHide.delete(folderId);
				this.#hiddenOrder = without(this.#hiddenOrder, [folderId]);

				return;
			}

			if (!this.#canBeHidden(folderId))
			{
				return;
			}

			this.#toHide.add(folderId);
			this.#hiddenOrder = union(this.getHiddenRows().map((row) => row.id), [folderId]);
		}

		/**
		 * The order with the folder put at the slot the server keeps it by, so the row is drawn where
		 * the save is going to leave it.
		 */
		#withHeldSlot(folderId)
		{
			const folder = this.#getFolder(folderId);
			const order = without(this.#getOrder(), [folderId]);
			const slot = order.findIndex((rowId) => this.#standsAfter(this.#getFolder(rowId), folder));
			const kept = [...order];
			kept.splice(slot === -1 ? kept.length : slot, 0, folderId);

			return kept;
		}

		#standsAfter(row, folder)
		{
			return row.sort > folder.sort || (row.sort === folder.sort && row.id > folder.id);
		}

		/**
		 * The sequence the save sends: the visible folders as the user ordered them, plus the ones
		 * they marked to come back at the positions those are drawn at.
		 */
		#getOrder()
		{
			return this.#arrange(this.#order, [...this.#visible.keys()])
				.filter((folderId) => this.#visible.has(folderId) || this.isShown(folderId))
			;
		}

		#getHiddenOrder()
		{
			return this.#arrange(this.#hiddenOrder, [...this.#hidden.keys()]);
		}

		#arrange(preferred, fallback)
		{
			return union(preferred.filter((folderId) => this.#has(folderId)), fallback);
		}

		#canBeHidden(folderId)
		{
			return canHideFolder(this.#visible.get(folderId));
		}

		#has(folderId)
		{
			return this.#visible.has(folderId) || this.#hidden.has(folderId);
		}

		#getFolder(folderId)
		{
			return this.#visible.get(folderId) ?? this.#hidden.get(folderId);
		}

		#toRows(folderIds)
		{
			return folderIds.map((folderId) => this.#getFolder(folderId));
		}
	}

	module.exports = { FolderListDraft };
});

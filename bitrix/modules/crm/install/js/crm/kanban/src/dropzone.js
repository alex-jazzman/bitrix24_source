import { Dom, Loc, onCustomEvent } from 'main.core';
import 'main.kanban';

import { DropZoneEvent } from './dropzone-event';
import { ReconciliationWait } from './reconciliation-wait';

const RECONCILIATION_RETRY_DELAY = 1000;
const RECONCILIATION_MAX_ATTEMPTS = 10;

/**
 * @param options
 * @extends {BX.Kanban.DropZone}
 */
export class DropZone extends BX.Kanban.DropZone
{
	droppedItems = [];
	capturedItems = [];
	reconciliations = new Set();

	constructor(options)
	{
		super(options);

		this.droppedItems = [];
		this.capturedItems = [];
		this.reconciliations = new Set();
	}

	/**
	 *
	 * @param {Element} itemNode
	 * @param {number} x
	 * @param {number} y
	 */
	onDragDrop(itemNode, x, y)
	{
		// The core drag and drop is shared by the whole page: a field of the quick form editor lands here too.
		const draggableItem = this.getGrid().getItemByElement(itemNode);
		if (!draggableItem)
		{
			return;
		}

		var gridData = this.getGrid().getData();
		var data = this.getData();

		this.getGrid().dropZonesShow = true;

		if (
			(this.getGrid().getChecked().length > 1) &&
			(
				gridData.entityType === "LEAD" && data.type === "WIN" ||
				gridData.entityType === "INVOICE"
			)
		)
		{
			this.getGrid().getPopupCancel(Loc.getMessage("CRM_KANBAN_MASS_CONVERT_DISABLE_MSGVER_1")).show();

			if (this.getGrid().getChecked().length > 0)
			{
				for (var i = 0; i < this.getGrid().getChecked().length; i++)
				{
					Dom.removeClass(
						this.getGrid().getChecked()[i].layout.container,
						"main-kanban-item-disabled"
					);
				}

				this.getGrid().resetMultiSelectMode();
			}

			return;
		}

		var checkedElements = this.getGrid().getChecked();

		const capturedGroupItems = checkedElements.length > 1
			? this.getCapturedGroupItems(checkedElements, draggableItem)
			: []
		;
		const previousItemIds = new Map();
		capturedGroupItems.forEach((item) => {
			const sourceColumn = item.getColumn();
			const previousItem = sourceColumn?.getPreviousItemSibling(item);
			previousItemIds.set(item, previousItem ? parseInt(previousItem.getId(), 10) : 0);
		});

		this.captureItem(draggableItem);
		this.getDropZoneArea().unsetActive();

		if(checkedElements.length > 1 && this.droppedItem)
		{
			this.droppedItems = capturedGroupItems;
			this.capturedItems = this.createCapturedItems(this.droppedItems, previousItemIds);

			for (var i = 0; i < this.droppedItems.length; i++)
			{
				this.getGrid().hideItem(this.droppedItems[i]);
				if (draggableItem !== this.droppedItems[i])
				{
					this.droppedItems[i].getColumn().decPrice(
						this.droppedItems[i].data.price
					);
					this.droppedItems[i].getColumn().renderSubTitle();
				}
			}

			this.getGrid().resetMultiSelectMode();
		}
	}

	createCapturedItems(items, previousItemIds = new Map())
	{
		return items.reduce((snapshot, item) => {
			const sourceColumn = item.getColumn();
			if (!sourceColumn)
			{
				return snapshot;
			}

			const previousItem = sourceColumn.getPreviousItemSibling(item);
			item.setCapturedStages(sourceColumn.getId(), this.getId());

			snapshot.push({
				item,
				sourceColumnId: sourceColumn.getId(),
				sourceColumn,
				prevItemId: previousItemIds.has(item)
					? previousItemIds.get(item)
					: (previousItem ? parseInt(previousItem.getId(), 10) : 0),
			});

			return snapshot;
		}, []);
	}

	getCapturedGroupItems(checkedItems, draggableItem)
	{
		return [...new Set([...checkedItems, draggableItem])];
	}

	/**
	 *
	 * @param {BX.Kanban.Item} item
	 */
	captureItem(item)
	{
		const event = new DropZoneEvent();
		event.setItem(item);
		event.setDropZone(this);
		BX.onCustomEvent(this.getGrid(), "Kanban.DropZone:onBeforeItemCaptured", [event]);

		if (!event.isActionAllowed())
		{
			return;
		}

		this.empty();

		// every capture marks the card, the single one included: Grid.loadNew() keeps its hands off a
		// card the capture is holding by exactly this pair of stages, and a single drag into a drop
		// zone needs that as much as a group one
		const sourceColumn = item.getColumn();
		if (sourceColumn)
		{
			item.setCapturedStages(sourceColumn.getId(), this.getId());
		}

		// a new capture decides the fate of the card anew, so the mark of the previous undo has
		// nothing left to protect and must not swallow the echo of this move
		item.dropRestoredFromDropZoneStage();

		this.droppedItem = item;
		this.getDropZoneArea().show();
		this.setCaptured();
		this.unsetActive();
		this.animateRemove(item.layout.container);

		this.getGrid().hideItem(item);

		BX.onCustomEvent(this.getGrid(), 'Kanban.DropZone:onItemCaptured', [item, this, event.groupIds]);

		this.captureTimeout = setTimeout(
			() => {
				this.empty();
				this.getDropZoneArea().hide();
				this.getGrid().dropZonesShow = false;
			},
			this.getDropZoneArea().getDropZoneTimeout(),
		);
	}

	restore()
	{
		this.getGrid().dropZonesShow = false;

		if (this.captureTimeout)
		{
			clearTimeout(this.captureTimeout);
		}

		if (this.droppedItem === null)
		{
			return;
		}

		this.unsetActive();
		this.unsetCaptured();

		if (this.capturedItems.length > 0)
		{
			this.restoreCapturedGroup();

			return;
		}

		const item = this.droppedItem;
		if (item.isStageChangedOutsideCapture())
		{
			const currentColumn = item.getColumn();
			const wasHidden = !item.isVisible();
			this.getGrid().unhideItem(item);
			if (wasHidden && currentColumn)
			{
				currentColumn.incPrice(parseFloat(item.getData().price));
				currentColumn.renderSubTitle();
			}
			onCustomEvent(this.getGrid(), 'Kanban.DropZone:onItemRestored', [item, this]);

			this.clearCapturedItems();
			this.reloadStageChangedOutsideCapture([item]);

			return;
		}

		const event = new BX.Kanban.DropZoneEvent();
		event.setItem(item);
		event.setDropZone(this);
		onCustomEvent(this.getGrid(), 'Kanban.DropZone:onBeforeItemRestored', [event]);

		this.getGrid().unhideItem(item);

		onCustomEvent(this.getGrid(), 'Kanban.DropZone:onItemRestored', [item, this]);
		item.setRestoredFromDropZoneStage(this.getId());

		this.clearCapturedItems();
	}

	/**
	 * Gives every captured card back to its source stage and sends one reverse request per stage.
	 * @returns {void}
	 */
	restoreCapturedGroup()
	{
		const groups = new Map();
		const touchedColumns = new Set();
		const itemsToReload = [];

		for (const record of this.capturedItems)
		{
			const { item, sourceColumnId, prevItemId } = record;
			if (this.getGrid().getItem(item.getId()) === null)
			{
				continue;
			}

			const event = new DropZoneEvent();
			event.setItem(item);
			event.setDropZone(this);
			event.setGroupRestore();
			onCustomEvent(this.getGrid(), 'Kanban.DropZone:onBeforeItemRestored', [event]);
			if (!event.isActionAllowed())
			{
				continue;
			}

			// the fate of the card is decided before its price moves anywhere
			const isStageChangedOutside = item.isStageChangedOutsideCapture();

			// BX.Kanban.Grid.unhideItem() gives the counter back to the column the card is in
			// right now, so the price has to go to the same column: a card that ended up
			// somewhere else would otherwise show up in one column and be paid for in another.
			// A card the server refused is visible again with its price already returned.
			const currentColumn = item.getColumn();
			const wasHidden = !item.isVisible();
			this.getGrid().unhideItem(item);
			if (wasHidden && currentColumn)
			{
				currentColumn.incPrice(item.data.price);
				touchedColumns.add(currentColumn);
			}
			onCustomEvent(this.getGrid(), 'Kanban.DropZone:onItemRestored', [item, this]);
			item.setRestoredFromDropZoneStage(this.getId());

			// A card somebody moved while it was captured keeps the stage that source gave it:
			// no reverse request is sent for it. Its reload is deferred until the capture and the
			// related itemMoving state are cleared, otherwise Column.addItem could send one more
			// status request for the whole group.
			if (isStageChangedOutside)
			{
				itemsToReload.push(item);

				continue;
			}

			if (!groups.has(sourceColumnId))
			{
				groups.set(sourceColumnId, {
					stageId: sourceColumnId,
					itemIds: [],
					representative: item,
					prevItemIds: {},
				});
			}

			const itemId = parseInt(item.getId(), 10);
			groups.get(sourceColumnId).itemIds.push(itemId);
			groups.get(sourceColumnId).prevItemIds[itemId] = parseInt(prevItemId, 10) || 0;
		}

		touchedColumns.forEach((column) => column.renderSubTitle());
		if (groups.size > 0)
		{
			onCustomEvent(
				this.getGrid(),
				'Kanban.DropZone:onBeforeGroupRestored',
				[[...groups.values()], this],
			);
		}

		this.clearCapturedItems();
		this.reloadStageChangedOutsideCapture(itemsToReload);
	}

	/**
	 *
	 * @returns {Element}
	 */
	getContainer()
	{
		if (this.layout.container !== null)
		{
			return this.layout.container
		}

		var childrens = [];

		childrens.push(this.getNameContainer());
		if (this.getId() !== 'DELETED')
		{
			childrens.push(this.getCancelLink());
		}
		childrens.push(this.getBgContainer());

		this.layout.container = Dom.create("div", {
			attrs: {
				className: "main-kanban-dropzone",
				"data-id": this.getId()
			},
			children: childrens
		});

		this.makeDroppable();

		var dropZonesArray = [];

		for(var prop in this.dropZoneArea.dropZones)
		{
			dropZonesArray.push(this.dropZoneArea.dropZones[prop]);
		}

		if(dropZonesArray.length === 1)
		{
			this.layout.container.style.minWidth = "auto";
			this.layout.container.style.maxWidth = "none";
		}

		return this.layout.container;
	}

	makeDroppable()
	{
		var container = this.getContainer();

		container.onbxdestdraghover = this.onDragEnter.bind(this);
		container.onbxdestdraghout = this.onDragLeave.bind(this);
		container.onbxdestdragfinish = this.onDragDrop.bind(this);

		jsDD.registerDest(container, 4);
	}

	/**
	 * @param {Element} itemNode
	 * @param {number} x
	 * @param {number} y
	 */
	onDragEnter(itemNode, x, y)
	{
		var item = this.getGrid().getItemByElement(itemNode);

		if (!item || item.isItemMoveDisabled())
		{
			return;
		}

		this.setActive();
		this.getDropZoneArea().setActive();
	}

	empty()
	{
		if (this.captureTimeout)
		{
			clearTimeout(this.captureTimeout);
		}

		const droppedItem = this.droppedItem;
		// The mark is readable only until the capture is dropped, so both lists are made here.
		const capturedItems = this.getCapturedItems();
		const itemsToSettle = capturedItems.filter(
			(item) => !item.isStageChangedOutsideCapture(),
		);
		const itemsToReload = capturedItems.filter(
			(item) => item.isStageChangedOutsideCapture(),
		);
		const touchedColumns = new Set();
		capturedItems
			.filter((item) => item.isStageChangedOutsideCapture())
			.forEach((item) => {
				const currentColumn = item.getColumn();
				if (this.getGrid().getItem(item.getId()) !== item || item.isVisible() || !currentColumn)
				{
					return;
				}

				this.getGrid().unhideItem(item);
				currentColumn.incPrice(parseFloat(item.getData().price));
				touchedColumns.add(currentColumn);
			});
		touchedColumns.forEach((column) => column.renderSubTitle());

		this.clearCapturedItems();
		this.reloadStageChangedOutsideCapture(itemsToReload);

		if (droppedItem === null)
		{
			return;
		}

		this.unsetActive();
		this.unsetCaptured();

		this.settleCapturedItems(itemsToSettle);

		onCustomEvent(this.getGrid(), 'Kanban.DropZone:onItemEmptied', [droppedItem, this]);
	}

	reloadStageChangedOutsideCapture(items)
	{
		if (items.length === 0)
		{
			return Promise.resolve();
		}

		const grid = this.getGrid();
		if (items.includes(grid.itemMoving?.item))
		{
			grid.clearItemMoving();
		}

		const itemIds = items.map((item) => item.getId());
		this.reconciliations ??= new Set();
		const wait = new ReconciliationWait();
		const cancel = () => wait.cancel();
		this.reconciliations.add(cancel);

		let load = null;
		const retry = () => {
			if (wait.cancelled || wait.attempts >= RECONCILIATION_MAX_ATTEMPTS)
			{
				return Promise.resolve();
			}

			return wait.pause(RECONCILIATION_RETRY_DELAY).then(() => (wait.cancelled ? null : load()));
		};

		load = () => {
			if (wait.cancelled || wait.attempts >= RECONCILIATION_MAX_ATTEMPTS)
			{
				return Promise.resolve();
			}

			if (document.hidden)
			{
				return retry();
			}

			wait.attempts += 1;
			let request = null;
			try
			{
				request = grid.loadNew([...itemIds], false, true, true, true);
			}
			catch
			{
				return retry();
			}

			return Promise.resolve(request).then(
				() => {
					const wasNotLoaded = !wait.cancelled
						&& itemIds.some((id) => grid.getItem(id)?.getCapturedStages())
					;

					return wasNotLoaded ? retry() : null;
				},
				() => retry(),
			);
		};

		return load().then(
			(result) => {
				wait.cleanup();
				this.reconciliations.delete(cancel);

				return result;
			},
			(error) => {
				wait.cleanup();
				this.reconciliations.delete(cancel);

				throw error;
			},
		);
	}

	/**
	 * Every card the capture is holding, the dragged one included and each of them once.
	 * @returns {Array<BX.CRM.Kanban.Item>}
	 */
	getCapturedItems()
	{
		return [...new Set([
			...this.capturedItems.map(({ item }) => item),
			...this.droppedItems,
			this.droppedItem,
		])].filter(Boolean);
	}

	/**
	 * The undo window closed and nobody used it, so the move the capture was holding back is final.
	 * The capture only hid the cards, and while it lasts every path that would settle them steps
	 * aside (Grid.loadNew, PullOperation.updateItem); once the capture is gone there is nobody left
	 * to do it, and a card would stay in the grid hidden - drawn nowhere, counted nowhere and still
	 * handed out by id.
	 *
	 * Where the card belongs is decided by the columns, not by the drop zone: the stage of a drop
	 * zone may be a column of the grid as well (Kanban::isAlwaysShowInDropzone keeps WIN and LOOSE
	 * in the drop zones, and the closed deals filter leaves them as columns), and then the card is
	 * simply moved there. Only a stage without a column takes the card out of the grid.
	 * @param {Array<BX.CRM.Kanban.Item>} items
	 * @returns {void}
	 */
	settleCapturedItems(items)
	{
		if (this.getId() === 'DELETED')
		{
			// the bin has no undo link (getContainer), so it has no window that could close on its
			// own: the fate of its cards belongs to DeleteAction, which gives back the ones the
			// server refused to delete
			return;
		}

		const grid = this.getGrid();
		const targetColumn = grid.getColumn(this.getId());
		const itemsToMove = items.filter((item) => (
			targetColumn !== null
			&& grid.getItem(item.getId()) === item
			&& !item.isVisible()
		));

		if (itemsToMove.length > 1)
		{
			this.settleCapturedGroup(itemsToMove, targetColumn);

			return;
		}

		items.forEach((item) => this.settleCapturedItem(item, targetColumn));
	}

	/**
	 * @param {Array<BX.CRM.Kanban.Item>} itemsToMove
	 * @param {BX.CRM.Kanban.Column} targetColumn
	 * @returns {void}
	 */
	settleCapturedGroup(itemsToMove, targetColumn)
	{
		const grid = this.getGrid();
		if (itemsToMove.includes(grid.itemMoving?.item))
		{
			grid.clearItemMoving();
		}

		const beforeItem = targetColumn.getItems()[0] ?? null;
		const itemsBySourceColumn = new Map();
		const failedItems = new Set();
		const finalizeSettling = () => {
			const itemIdsToReload = new Set();
			itemsToMove.forEach((item) => {
				const shouldReload = (
					failedItems.has(item)
					|| item.shouldReloadAfterSettlingFromDropZone()
				);
				item.dropSettlingFromDropZone();
				if (shouldReload)
				{
					itemIdsToReload.add(item.getId());
				}
			});

			if (itemIdsToReload.size > 0)
			{
				void grid.loadNew([...itemIdsToReload], false, true, true, true);
			}
		};

		itemsToMove.forEach((item) => {
			item.setSettlingFromDropZone(this.getId());
			const sourceColumn = item.getColumn();
			if (!itemsBySourceColumn.has(sourceColumn))
			{
				itemsBySourceColumn.set(sourceColumn, []);
			}
			itemsBySourceColumn.get(sourceColumn).push(item);
		});

		const removals = [...itemsBySourceColumn].map(([sourceColumn, sourceItems]) => {
			const removal = sourceItems.length > 1
				? sourceColumn.removeItems(sourceItems)
				: sourceColumn.removeItem(sourceItems[0])
			;

			return Promise.resolve(removal).then(
				() => ({ sourceColumn, sourceItems }),
				() => {
					sourceItems.forEach((item) => failedItems.add(item));

					return null;
				},
			);
		});

		void Promise.all(removals).then((removedGroups) => {
			const readyItems = [];
			removedGroups.filter(Boolean).forEach(({ sourceColumn, sourceItems }) => {
				sourceItems.forEach((item) => {
					if (
						grid.getItem(item.getId()) !== item
						|| grid.getColumn(targetColumn.getId()) !== targetColumn
						|| item.getColumn() !== sourceColumn
					)
					{
						failedItems.add(item);

						return;
					}

					readyItems.push(item);
				});
			});

			if (readyItems.length === 0)
			{
				finalizeSettling();

				return;
			}

			try
			{
				this.placeSettledGroup(readyItems, targetColumn, beforeItem);
			}
			catch
			{
				readyItems.forEach((item) => failedItems.add(item));
			}
			finalizeSettling();
		});
	}

	/**
	 * Puts the cards taken out of their source columns at the top of the target column at once:
	 * one render of the column for the whole group.
	 * @param {Array<BX.CRM.Kanban.Item>} readyItems
	 * @param {BX.CRM.Kanban.Column} targetColumn
	 * @param {?BX.CRM.Kanban.Item} beforeItem
	 * @returns {void}
	 */
	placeSettledGroup(readyItems, targetColumn, beforeItem)
	{
		const targetItems = targetColumn.getItems();
		const beforeIndex = targetItems.indexOf(beforeItem);
		const countableItems = readyItems.filter((item) => item.isCountable());

		readyItems.forEach((item) => {
			item.setColumnId(targetColumn.getId());
			item.setOptions({ visible: true, useAnimation: false });
			if (item.checked)
			{
				item.unSelectItem();
			}
			targetColumn.setPullItemBackground(item, '#fff');
			Dom.style(item.layout.container, {
				height: 'auto',
				opacity: '100%',
				zIndex: null,
			});
		});
		targetItems.splice(beforeIndex >= 0 ? beforeIndex : targetItems.length, 0, ...readyItems);
		if (countableItems.length > 0)
		{
			targetColumn.incrementTotal(countableItems.length);
		}

		if (this.getGrid().isRendered())
		{
			targetColumn.render();
		}

		targetColumn.incPrice(
			readyItems.reduce((sum, item) => sum + parseFloat(item.getData().price), 0),
		);
		targetColumn.renderSubTitle();
	}

	/**
	 * @param {BX.CRM.Kanban.Item} item
	 * @param {?BX.CRM.Kanban.Column} targetColumn
	 * @returns {void}
	 */
	settleCapturedItem(item, targetColumn)
	{
		const grid = this.getGrid();
		// the card is compared by the object, not by the id: a rebuilt grid (a filter applied
		// inside the undo window) holds new cards under the same ids, and settling the orphan
		// left from the capture would put it into a live column and add its price on top of
		// the right one. A card the server refused is visible in its own stage and needs nothing
		if (grid.getItem(item.getId()) !== item || item.isVisible())
		{
			return;
		}

		if (targetColumn === null)
		{
			grid.removeItem(item);

			return;
		}

		if (grid.itemMoving?.item === item)
		{
			// the move is over. Left in place, itemMoving turns the addItem below into one more
			// onItemMoved (grid.js:321-344) and into one more request to the server
			grid.clearItemMoving();
		}

		const sourceColumn = item.getColumn();
		// the direct move told the server prev_entity_id = 0 (Grid.checkItemStatusAfterMoved),
		// so the card belongs at the top of the column - where a reload would draw it
		const beforeItem = targetColumn.getItems()[0] ?? null;

		// empty() has already dropped the capture mark, but the card still belongs to this
		// asynchronous move until Column.removeItem finishes
		item.setSettlingFromDropZone(this.getId());
		const completeSettling = (settlingFailed) => {
			const shouldReload = settlingFailed || item.shouldReloadAfterSettlingFromDropZone();
			item.dropSettlingFromDropZone();
			if (shouldReload)
			{
				void grid.loadNew([item.getId()], false, true, true, true);
			}
		};
		void sourceColumn.removeItem(item).then(
			() => {
				let settlingFailed = false;
				try
				{
					// Pull can delete or move the card, or detach the target column, while
					// removeItem is still in flight. A stale settle must yield to the server state.
					if (
						grid.getItem(item.getId()) !== item
						|| grid.getColumn(targetColumn.getId()) !== targetColumn
						|| item.getColumn() !== sourceColumn
					)
					{
						settlingFailed = true;

						return;
					}

					// Column.addItem gives the counter of the target column back by itself: it unhides
					// an invisible card. The price left the source column when the card was hidden
					targetColumn.addItem(item, beforeItem);
					targetColumn.incPrice(parseFloat(item.getData().price));
					targetColumn.renderSubTitle();
				}
				catch (error)
				{
					settlingFailed = true;
					throw error;
				}
				finally
				{
					completeSettling(settlingFailed);
				}
			},
			() => completeSettling(true),
		);
	}

	/**
	 * The grid is rebuilt (a filter applied inside the undo window) and this drop zone is being
	 * detached. Its window would outlive the detachment - DropZoneArea.removeDropZone does not stop
	 * the timer - and would end on cards the rebuilt grid has already replaced. The rebuild draws
	 * the move by itself, from the answer of the server, so there is nothing left to settle here.
	 * @returns {void}
	 */
	abandonCapture()
	{
		if (this.captureTimeout)
		{
			clearTimeout(this.captureTimeout);
		}

		this.reconciliations?.forEach((cancel) => cancel());
		this.reconciliations?.clear();
		this.clearCapturedItems();
	}

	clearCapturedItems()
	{
		this.dropCaptureState(this.getCapturedItems());

		this.capturedItems = [];
		this.droppedItems = [];
		this.droppedItem = null;
	}

	/**
	 * Every way a capture can end goes through here, so neither the mark of an outside stage change
	 * nor the pull marks the capture collected outlive the capture they were made for. A card that
	 * keeps isChangedInPullRequest() would lose its next move entirely: Grid.onItemMoved() reads the
	 * mark, drops it and returns without checkItemStatusAfterMoved(), so the move never reaches the
	 * server and the required fields check is skipped along with it.
	 * @param {Array<?BX.CRM.Kanban.Item>} items
	 * @returns {void}
	 */
	dropCaptureState(items)
	{
		items.forEach((item) => {
			item?.dropCapturedStages();
			item?.dropChangedInPullRequest();
			item?.dropColumnChangedInPullRequest();
		});
	}
}

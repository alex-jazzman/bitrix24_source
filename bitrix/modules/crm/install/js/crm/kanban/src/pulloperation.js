import { Type } from 'main.core';

import { Sorter } from 'crm.kanban.sort';

import {
	getStageRealSort,
	getStageTargetColumn,
	renumberStageRealSorts,
} from './stage-editor-placement';
import { ViewMode } from './viewmode';

export default class PullOperation
{
	grid: BX.CRM.Kanban.Grid;
	itemId: Number;
	action: String;
	actionParams: Object;

	static createInstance(data: Object): PullOperation
	{
		return (new PullOperation(data.grid))
			.setItemId(data.itemId)
			.setAction(data.action)
			.setActionParams(data.actionParams)
		;
	}

	/**
	 * A push may come without the name of the item: such an item is not drawn by the push,
	 * the load that follows the push adds it.
	 */
	static isItemWithoutName(actionParams: Object): boolean
	{
		const data = actionParams?.item?.data;

		return Type.isPlainObject(data) && !Type.isString(data.name);
	}

	constructor(grid: BX.CRM.Kanban.Grid): void
	{
		this.grid = grid;
	}

	setItemId(itemId: Number): PullOperation
	{
		this.itemId = itemId;

		return this;
	}

	getItemId(): Number
	{
		return this.itemId;
	}

	setAction(action: String): PullOperation
	{
		this.action = action;

		return this;
	}

	getAction(): String
	{
		return this.action;
	}

	setActionParams(actionParams: Object): PullOperation
	{
		this.actionParams = actionParams;

		return this;
	}

	getActionParams(): Object
	{
		return this.actionParams;
	}

	execute(): boolean
	{
		const action = this.getAction();

		if (action === 'updateItem')
		{
			return this.updateItem();
		}

		if (action === 'addItem')
		{
			this.addItem();

			return true;
		}

		if (action === 'addStage')
		{
			this.addStage();

			return true;
		}

		if (action === 'updateStage')
		{
			this.updateStage();
		}

		return true;
	}

	updateItem(): boolean
	{
		const params = this.getActionParams();
		const item = this.grid.getItem(params.item.id);
		const paramsItem = params.item;

		if (!item)
		{
			return true;
		}

		// The undo has just taken the card out of this very stage, so the event may be the echo of
		// the move it cancelled: the queue of the pull held it back for seconds and it arrived
		// already stale. Do not apply this ambiguous payload, but leave it in the queue so loadNew()
		// can distinguish the stale echo from a real outside move using the current server state.
		if (String(paramsItem.data.columnId) === item.getRestoredFromDropZoneStage())
		{
			return true;
		}

		// The card is still on its way to another column (Grid.movePromisedItem): a second move now
		// would race the first one and its totals would follow the column the card is leaving. The
		// reload of the queue waits for the card and applies the server state (Grid.loadNew).
		if (item.movePromise)
		{
			return true;
		}

		const { viewMode } = this.grid.getData();
		if ([ViewMode.MODE_ACTIVITIES, ViewMode.MODE_DEADLINES].includes(viewMode))
		{
			item.useAnimation = false;

			this.grid.insertItem(item);

			return true;
		}

		const insertItemParams = {};
		const { lastActivity, columnId: newColumnId, price } = paramsItem.data;
		if (Type.isObjectLike(lastActivity) && lastActivity.timestamp !== item.data.lastActivity.timestamp)
		{
			insertItemParams.canShowLastActivitySortTour = true;
		}

		const oldPrice = parseFloat(item.data.price);
		const oldColumnId = item.columnId;
		// a hidden card can be held by a drop zone capture of this client: it is out of the counter
		// and out of the total of its column until the capture ends
		const isHidden = !item.isVisible();
		const capturedStages = item.getCapturedStages();
		const isSettling = item.isSettlingFromDropZone();
		const settlingStage = item.getSettlingFromDropZoneStage();

		for (const key in paramsItem.data)
		{
			if (key in item.data)
			{
				item.data[key] = paramsItem.data[key];
			}
		}

		item.rawData = paramsItem.rawData;
		item.setActivityExistInnerHtml();
		item.useAnimation = true;
		item.setChangedInPullRequest();
		if (oldColumnId !== newColumnId)
		{
			item.setColumnChangedInPullRequest();
		}

		this.grid.resetMultiSelectMode();

		if (isHidden || isSettling)
		{
			// The card keeps its place until the capture ends. Handing it over to the column of the
			// reported stage would take it away from the capture and, since Column.addItem unhides
			// an invisible card, would even show it: with a counter but without a price, because
			// the price was given back to the source column when the card was hidden. The new data
			// is already copied; an own move is finished by the capture, while an outside move and a
			// card hidden for another reason still go through the reload of the pull queue.
			if (isSettling && String(newColumnId) !== settlingStage)
			{
				item.deferReloadAfterSettlingFromDropZone();
			}

			return (
				!isSettling
				&& (!capturedStages || item.isStageChangedOutsideCapture())
			);
		}

		const newColumn = this.grid.getColumn(newColumnId);
		const newPrice = parseFloat(price);

		insertItemParams.newColumnId = newColumnId;
		this.grid.insertItem(item, insertItemParams);

		item.columnId = newColumnId;

		if (!this.grid.getTypeInfoParam('showTotalPrice'))
		{
			return true;
		}

		if (oldColumnId === newColumnId)
		{
			if (oldPrice < newPrice)
			{
				newColumn.incPrice(newPrice - oldPrice);
				newColumn.renderSubTitle();
			}
			else if (oldPrice > newPrice)
			{
				newColumn.decPrice(oldPrice - newPrice);
				newColumn.renderSubTitle();
			}

			return true;
		}

		const oldColumn = this.grid.getColumn(oldColumnId);
		if (oldColumn)
		{
			oldColumn.decPrice(oldPrice);
			oldColumn.renderSubTitle();
		}

		if (newColumn)
		{
			newColumn.incPrice(newPrice);
			newColumn.renderSubTitle();
		}

		return true;
	}

	addItem(): void
	{
		const params = this.getActionParams();
		const oldItem = this.grid.getItem(params.item.id);
		if (oldItem)
		{
			return;
		}

		if (PullOperation.isItemWithoutName(params))
		{
			return;
		}

		const column = this.grid.getColumn(params.item.data.columnId);
		if (!column)
		{
			return;
		}

		const sorter = Sorter.createWithCurrentSortType(column.getItems());

		const beforeItem = sorter.calcBeforeItemByParams(params.item.data.sort);
		if (beforeItem)
		{
			params.item.targetId = beforeItem.getId();
		}

		this.grid.addItem(params.item);
	}

	addStage(): void
	{
		const params = this.getActionParams();
		const stage = params.stage;
		if (!Type.isPlainObject(stage) || this.grid.getColumn(stage.id))
		{
			return;
		}

		const targetColumn = getStageTargetColumn(stage, this.grid.getColumns());
		this.grid.addColumn({
			...this.#getStageColumnOptions(stage),
			targetId: targetColumn?.getId(),
		});

		// Other channels send the stored sort and leave the sorts of the other stages as they are.
		if (stage.sortNormalized === true)
		{
			renumberStageRealSorts(this.grid.getColumns());
		}
	}

	updateStage(): void
	{
		const params = this.getActionParams();
		const stage = params.stage;
		if (!Type.isPlainObject(stage))
		{
			return;
		}

		const column = this.grid.getColumn(stage.id);
		if (!column)
		{
			return;
		}

		if (Type.isFunction(column.closeStageDescriptionTooltip))
		{
			column.closeStageDescriptionTooltip();
		}

		const stageOptions = this.#getStageColumnOptions(stage, column.getData());
		this.grid.updateColumn(column, stageOptions);
		BX.onCustomEvent('Crm.Stage.DescriptionChanged', [{
			entityType: this.grid.getData().entityType,
			categoryId: this.grid.getData().params?.CATEGORY_ID ?? 0,
			stageId: stage.id,
			description: stageOptions.data.description,
		}]);
		this.grid.moveColumn(
			column,
			getStageTargetColumn(stage, this.grid.getColumns(), column),
		);

		// The other stages keep their stored sorts unless crm.kanban has renumbered them all.
		if (stage.sortNormalized === true)
		{
			renumberStageRealSorts(this.grid.getColumns());
		}
	}

	#getStageColumnOptions(stage: Object, currentData: Object = {}): Object
	{
		const description = Type.isString(stage.description)
			? stage.description
			: Type.isString(currentData.description) ? currentData.description : ''
		;

		return {
			id: stage.id,
			name: stage.name,
			color: stage.color,
			data: {
				...stage,
				description,
				type: stage.type ?? stage.TYPE,
				sort: parseInt(stage.sort, 10),
				real_sort: getStageRealSort(stage) ?? currentData.real_sort,
			},
		};
	}
}

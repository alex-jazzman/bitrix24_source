import History from "./history";
import { EventEmitter } from 'main.core.events';
import {Item} from 'crm.timeline.item';
import CompatibleItem from "../items/compatible-item";
import {StreamType} from 'crm.timeline.item';

export const PINNED_ITEMS_COUNT_CHANGE_EVENT = 'BX.Crm.Timeline:onPinnedItemsCountChange';

/** @memberof BX.Crm.Timeline.Streams */
export default class FixedHistory extends History
{
	#lastEmittedCount: ?number = null;

	constructor()
	{
		super();
		this._items = [];
		this._wrapper = null;
		this._fixedHistory = this;
		this._history = this;
		this._isRequestRunning = false;
	}

	doInitialize()
	{
		const datetimeFormat = BX.message("FORMAT_DATETIME").replace(/:SS/, "");
		this._timeFormat = BX.date.convertBitrixFormat(datetimeFormat);

		let itemData = this.getSetting("itemData");
		if(!BX.type.isArray(itemData))
		{
			itemData = [];
		}

		let i, length, item;
		for(i = 0, length = itemData.length; i < length; i++)
		{
			item = this.createItem(itemData[i]);
			item._isFixed = true;
			this._items.push(item);
		}
	}

	setHistory(history)
	{
		this._history = history;
	}

	checkItemForTermination(item)
	{
		return false;
	}

	layout()
	{
		this._wrapper = BX.create("DIV", {});
		this.createAnchor();
		this._container.insertBefore(this._wrapper,  this._editorContainer.nextElementSibling);

		for (let i = 0; i < this._items.length; i++)
		{
			this._items[i].setContainer(this._wrapper);
			this._items[i].layout();
		}

		this.refreshLayout();

		this._manager.processHistoryLayoutChange();
		this.#emitPinnedItemsCountChange();
	}

	#emitPinnedItemsCountChange(): void
	{
		const count = this.getItems().length;
		if (this.#lastEmittedCount === count)
		{
			return;
		}

		this.#lastEmittedCount = count;
		const manager = this.getSetting('manager');
		EventEmitter.emit(
			PINNED_ITEMS_COUNT_CHANGE_EVENT,
			{
				ownerTypeId: manager.getOwnerTypeId(),
				ownerId: manager.getOwnerId(),
				count,
			},
		);
	}

	refreshLayout()
	{
	}

	formatDate(date)
	{
	}

	createCurrentDaySection()
	{
	}

	createDaySection(date)
	{
	}

	createAnchor(index)
	{
		this._anchor = BX.create("DIV", { attrs:{className: "crm-entity-stream-section-fixed-anchor"} });
		this._wrapper.appendChild(this._anchor);
	}

	onWindowScroll(e)
	{
	}

	onItemsLoad(sender, result)
	{
	}

	loadItems()
	{
		this._isRequestRunning = true;

		BX.CrmDataLoader.create(
			this._id,
			{
				serviceUrl: this.getSetting("serviceUrl", ""),
				action: "GET_FIXED_HISTORY_ITEMS",
				params:
					{
						"OWNER_TYPE_ID" : this._manager.getOwnerTypeId(),
						"OWNER_ID": this._manager.getOwnerId(),
					}
			}
		).load(BX.delegate(this.onItemsLoad, this));
	}

	bulkCreateItems(itemData): void
	{
		this.createAnchor();

		for (const data of itemData)
		{
			const itemId = BX.prop.getInteger(data, 'id', BX.prop.getInteger(data, 'ID', 0));
			if (itemId <= 0 || this.findItemById(itemId) !== null)
			{
				continue;
			}

			const item = this.createItem(data);
			if (!item)
			{
				continue;
			}

			if (item instanceof CompatibleItem)
			{
				item._isFixed = true;
			}
			this._items.push(item);
			item.layout();
		}

		this.#emitPinnedItemsCountChange();
	}

	addItem(item: Item, index): void
	{
		super.addItem(item, index);

		if (item instanceof CompatibleItem)
		{
			item._isFixed = true;
		}

		this.#emitPinnedItemsCountChange();
	}

	setItems(items: Array): void
	{
		super.setItems(items);
		this.#emitPinnedItemsCountChange();
	}

	getItemClassName()
	{
		return 'crm-entity-stream-section crm-entity-stream-section-history crm-entity-stream-section-top-fixed';
	}

	getStreamType(): number
	{
		return StreamType.pinned;
	}

	static create(id, settings)
	{
		let self = new FixedHistory();
		self.initialize(id, settings);
		this.instances[self.getId()] = self;
		return self;
	}
}

FixedHistory.instances = {};

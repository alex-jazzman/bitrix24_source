import { BaseEvent, EventEmitter } from 'main.core.events';
import { Type, Dom } from 'main.core';

type Props = {
	filterId: string,
};

export type ReadInitiatedData = {
	gridId: string,
	findInitiator: () => ?HTMLElement,
};

export const FilterEvent = {
	readInitiated: 'BX.Tasks.Flow.Filter:onReadInitiated',
};

export class Filter
{
	// The events below are global, so a binding built over the same filter earlier would report the read of
	// one action of the user once more: it is dropped when its place is taken.
	static #bindings: Map<string, Filter> = new Map();

	#props: Props;
	#subscriptions: Array<[string, Function]> = [];
	#filter: BX.Main.Filter;
	#MIN_QUERY_LENGTH = 3;
	#fields: any;

	constructor(props: Props)
	{
		this.#props = props;
		this.#init();
	}

	#init()
	{
		this.#filter = BX.Main.filterManager.getById(this.#props.filterId);
		this.#updateFields();
		this.#takePlaceOfPreviousBinding();
		this.#subscribeToEvents();
	}

	#updateFields()
	{
		this.#fields = this.#filter.getFilterFieldsValues();
	}

	// One binding per filter answers the events of the page: the binding built before this one over the same
	// filter drops its subscriptions, so one action of the user starts one read of the shell.
	#takePlaceOfPreviousBinding()
	{
		Filter.#bindings.get(this.#props.filterId)?.#unSubscribeToEvents();
		Filter.#bindings.set(this.#props.filterId, this);
	}

	// A handler is unsubscribed by the very function that was subscribed, so the bound handlers are kept.
	#unSubscribeToEvents()
	{
		this.#subscriptions.forEach(([eventName, handler]) => EventEmitter.unsubscribe(eventName, handler));
		this.#subscriptions = [];
	}

	#subscribe(eventName: string, handler: Function)
	{
		this.#subscriptions.push([eventName, handler]);
		EventEmitter.subscribe(eventName, handler);
	}

	#subscribeToEvents()
	{
		this.#subscribe('BX.Filter.Search:input', this.#inputFilterHandler.bind(this));
		this.#subscribe('BX.Main.Filter:beforeApply', this.#beforeApplyFilterHandler.bind(this));
		this.#subscribe('BX.Main.Filter:apply', this.#applyFilterHandler.bind(this));
		this.#subscribe('Tasks.Toolbar:onItem', this.#counterClickHandler.bind(this));
	}

	#inputFilterHandler()
	{
		this.#setActive(this.isFilterActive());
	}

	// The foreign filter moves focus to its search field once it applies, so the initiator is taken here,
	// before the grid request and before that focus move.
	#beforeApplyFilterHandler(baseEvent: BaseEvent)
	{
		const [filterId] = baseEvent.getCompatData() ?? [];

		if (filterId === this.#props.filterId)
		{
			this.#rememberReadInitiator();
		}
	}

	#applyFilterHandler()
	{
		this.#updateFields();
	}

	#counterClickHandler(baseEvent: BaseEvent)
	{
		this.#rememberReadInitiator();

		const data = baseEvent.getData();

		if (data.counter && data.counter.filter)
		{
			this.#toggleByField({ [data.counter.filterField]: data.counter.filterValue });
		}
	}

	#rememberReadInitiator()
	{
		const active = document.activeElement;
		const initiator = (
			Type.isElementNode(active) && active !== document.body && active !== document.documentElement
				? active
				: null
		);
		const initiatorId = initiator?.id ?? '';

		const data: ReadInitiatedData = {
			gridId: this.#filter.getParam('GRID_ID'),
			findInitiator: () => {
				if (initiator?.isConnected || !Type.isStringFilled(initiatorId))
				{
					return initiator;
				}

				return document.getElementById(initiatorId);
			},
		};

		EventEmitter.emit(FilterEvent.readInitiated, new BaseEvent({ data }));
	}

	hasFilteredFields()
	{
		const filteredFields = this.#filter.getFilterFieldsValues();
		const fields = Object.values(filteredFields);
		for (const field of fields)
		{
			if (this.isArrayFieldFiller(field) || this.isStringFieldFilled(field))
			{
				return true;
			}
		}

		return false;
	}

	isFilterActive()
	{
		const isPresetApplied = !['default_filter', 'tmp_filter'].includes(this.#filter.getPreset().getCurrentPresetId());
		const isSearchFilled = !this.isSearchEmpty();
		const hasFilledFields = this.hasFilteredFields();

		return isPresetApplied || isSearchFilled || hasFilledFields;
	}

	isArrayFieldFiller(field)
	{
		return Type.isArrayFilled(field);
	}

	isStringFieldFilled(field)
	{
		return field !== 'NONE' && Type.isStringFilled(field);
	}

	isSearchEmpty()
	{
		const query = this.#filter.getSearch().getSearchString();

		return !query || query.length < this.#MIN_QUERY_LENGTH;
	}

	#toggleByField(field)
	{
		const name = Object.keys(field)[0];
		const value = field[name];

		if (!this.#isFilteredByFieldValue(name, value))
		{
			this.#filter.getApi().extendFilter({ [name]: value });

			return;
		}

		this.#filter.getFilterFields().forEach((field) => {
			if (field.getAttribute('data-name') === name)
			{
				this.#filter.getFields().deleteField(field);
			}
		});

		this.#filter.getSearch().apply();
	}

	#isFilteredByFieldValue(field, value)
	{
		return this.#isFilteredByField(field) && this.#fields[field] === value;
	}

	#isFilteredByField(field)
	{
		if (!Object.keys(this.#fields).includes(field))
		{
			return false;
		}

		if (Type.isArray(this.#fields[field]))
		{
			return this.#fields[field].length > 0;
		}

		return this.#fields[field] !== '';
	}

	#setActive(isActive)
	{
		const wrap = this.#filter.popupBindElement;

		if (isActive)
		{
			Dom.removeClass(wrap, 'main-ui-filter-default-applied');
			Dom.addClass(wrap, 'main-ui-filter-search--showed');
		}
		else
		{
			Dom.addClass(wrap, 'main-ui-filter-default-applied');
			Dom.removeClass(wrap, 'main-ui-filter-search--showed');
		}
	}
}
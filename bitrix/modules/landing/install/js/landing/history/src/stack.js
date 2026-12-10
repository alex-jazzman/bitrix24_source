import {Text, Type} from 'main.core';
import {Backend} from 'landing.backend';
import {HISTORY_TYPES} from './internal/constants';

const LOAD_TIMEOUT = 5000;

type StackItem = {
	entityId: number,
	command: string,
}

export default class Stack
{
	/**
	 * ID and type of main entity (landing or design block)
	 */
	mainEntityId: number;
	entityType: string;

	items: [StackItem] = [];
	step: number;
	#loadVersion: number = 0;

	/**
	 * All entities in stack and them current steps
	 */
	entitySteps: {[number]: number} = {};

	constructor(entityId: number, entityType: string = HISTORY_TYPES.landing)
	{
		this.mainEntityId = entityId;
		this.entityType = entityType;
	}

	init(): Promise
	{
		return this.#loadFromBackend()
			.then(this.#adjustMultiPage.bind(this));
	}

	reload(canApply: () => boolean = () => true): Promise
	{
		return this.#loadFromBackend(canApply);
	}

	async #loadFromBackend(canApply: () => boolean = () => true): Promise
	{
		const version = ++this.#loadVersion;
		let timeoutId = 0;
		try
		{
			const data = await Promise.race([
				BX.Landing.Backend.getInstance().action(
					this.#getLoadBackendActionName(),
					this.#getLoadBackendParams(),
				),
				new Promise((resolve, reject) => {
					timeoutId = setTimeout(() => reject(new Error('History load timed out')), LOAD_TIMEOUT);
				}),
			]);

			if (version !== this.#loadVersion || !canApply())
			{
				return;
			}

			if (!Type.isArray(data?.stack))
			{
				throw new TypeError('Invalid history snapshot');
			}

			const items = [];
			const entitySteps = {};
			data.stack.forEach((item) => {
				if (
					item.entityId
					&& Type.isNumber(item.entityId)
					&& item.command
					&& Type.isString(item.command)
				)
				{
					items.push({ entityId: item.entityId, command: item.command });
					if (item.current === true)
					{
						entitySteps[item.entityId] = items.length;
					}
				}
			});

			const step = Math.max(0, Math.min(items.length, Text.toNumber(data.step)));
			this.items = items;
			this.entitySteps = entitySteps;
			this.step = step;
		}
		catch (error)
		{
			console.error('History load error', error);
		}
		finally
		{
			clearTimeout(timeoutId);
		}
	}

	#getLoadBackendActionName(): string
	{
		if (this.entityType === HISTORY_TYPES.designerBlock)
		{
			return "History::getForDesignerBlock";
		}

		return "History::getForLanding";
	}

	#getLoadBackendParams(): string
	{
		if (this.entityType === HISTORY_TYPES.designerBlock)
		{
			return {blockId: this.mainEntityId};
		}

		return {lid: this.mainEntityId};
	}

	#adjustMultiPage(): Promise
	{
		const currentItem = this.items[this.step - 1];
		if (
			currentItem
			&& this.entityType === HISTORY_TYPES.landing
			&& this.#isMultiPage()
		)
		{
			const entitiesToClearFuture = [];
			this.items.forEach((item, index) => {
				const step = index + 1;
				if (step >= this.step)
				{
					return;
				}

				// Clear future for all entities, except current, that have future (have steps after own current)
				if (
					item.entityId !== currentItem.entityId
					&& this.entitySteps[item.entityId] < step
				)
				{
					entitiesToClearFuture.push(item.entityId);
				}
			});

			if (entitiesToClearFuture.length > 0)
			{
				const backend = Backend.getInstance();
				const promises = [];
				entitiesToClearFuture.forEach(entityId => {
					promises.push(backend.action('History::clearFutureForLanding', {
						landingId: entityId,
					}));
				});

				return Promise.all(promises)
					.then(this.reload.bind(this));
			}
		}

		return Promise.resolve();
	}

	#isMultiPage(): boolean
	{
		return Object.keys(this.entitySteps).length > 1;
	}

	setTypeDesignerBlock(blockId: number): Promise
	{
		if (this.mainEntityId !== blockId || this.entityType !== HISTORY_TYPES.designerBlock)
		{
			this.items = [];
			this.entitySteps = {};
			this.step = 0;
		}

		this.mainEntityId = blockId;
		this.entityType = HISTORY_TYPES.designerBlock;

		return this.reload();
	}

	getCommandName(undo: boolean = true): ?string
	{
		let step = undo ? this.step : this.step + 1;
		step--; // array index correction

		return this.items[step] ? this.items[step].command : null;
	}

	getCommandEntityId(undo: boolean = true): ?number
	{
		let step = undo ? this.step : this.step + 1;
		step--; // array index correction

		return this.items[step] ? this.items[step].entityId : null;
	}

	/**
	 * Check is stack undoable
	 * @return {boolean}
	 */
	canUndo(): boolean
	{
		return this.step > 0 && this.step <= this.items.length;
	}

	/**
	 * Check is stack reduable
	 * @return {boolean}
	 */
	canRedo(): boolean
	{
		return this.step >= 0 && this.step < this.items.length;
	}

	/**
	 * Change stack when undo or redo
	 * @param undo - if false - redo
	 * @return {Promise}
	 */
	offset(undo: boolean = true)
	{
		const newStep = undo ? this.step - 1 : this.step + 1;
		if (newStep >= 0 && newStep <= this.items.length)
		{
			this.#loadVersion++;
			this.step = newStep;
		}

		return Promise.resolve();
	}

	push(): Promise
	{
		// For some types actions history.push called before backend changes. Need add input timeout
		return new Promise(resolve => {
			setTimeout(() => {
				return this.reload()
					.then(resolve);
			}, 500);
		})
	}
}
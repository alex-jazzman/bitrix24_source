/**
 * @module im/messenger/db/repository/copilot
 */
jn.define('im/messenger/db/repository/copilot', (require, exports, module) => {
	const { Feature } = require('im/messenger/lib/feature');
	const {
		CopilotTable,
	} = require('im/messenger/db/table');
	const { Type } = require('type');
	const { getLogger } = require('im/messenger/lib/logger');
	const { AsyncQueue, createPromiseWithResolvers } = require('im/messenger/lib/utils');
	const logger = getLogger('repository--copilot');

	/**
	 * @class CopilotRepository
	 */
	class CopilotRepository
	{
		constructor()
		{
			this.copilotTable = new CopilotTable();
			/** @type {Map<DialogId, {queue: AsyncQueue, pending: number}>} */
			this.writeQueues = new Map();
		}

		/**
		 * @return {Promise<[]>}
		 */
		async getList()
		{
			if (!Feature.isLocalStorageEnabled)
			{
				return [];
			}

			const copilotItemsData = await this.copilotTable.getList({});

			const copilotItems = [];
			copilotItemsData.items.forEach((copilotItem) => {
				copilotItems.push(copilotItem);
			});
			logger.log(`${this.constructor.name}.getList.items:`, copilotItems);

			return copilotItems;
		}

		/**
		 * @param {Array<CopilotModelState>} copilotItems
		 */
		saveFromModel(copilotItems)
		{
			const copilotItemsToAdd = copilotItems.map((copilotItem) => {
				return this.copilotTable.validate(this.validateCopilotItem(copilotItem));
			});
			logger.log(`${this.constructor.name}.saveFromModel.items:`, copilotItemsToAdd);

			return this.#runInDialogQueues(
				copilotItemsToAdd.map((copilotItem) => copilotItem.dialogId),
				() => this.copilotTable.add(copilotItemsToAdd, true),
			);
		}

		/**
		 * @param {Array<CopilotModelState>} copilotItems
		 */
		saveFromRest(copilotItems)
		{
			return Promise.all(copilotItems
				.filter((copilotItem) => Type.isStringFilled(copilotItem?.dialogId))
				.map((copilotItem) => this.#runInDialogQueue(copilotItem.dialogId, async () => {
					const storedItem = await this.copilotTable.getById(copilotItem.dialogId);
					const mergedItem = this.#mergeRestItem(storedItem, copilotItem);
					const requestToAdd = this.copilotTable.validate(this.validateCopilotItem(mergedItem));
					logger.log(`${this.constructor.name}.saveFromRest.item:`, requestToAdd);

					return this.copilotTable.add([requestToAdd], true);
				})))
			;
		}

		/**
		 * @param {Array<DialogId>} idList
		 */
		deleteByIdList(idList)
		{
			return this.#runInDialogQueues(
				idList,
				() => this.copilotTable.deleteByIdList(idList),
			);
		}

		async #runInDialogQueues(dialogIds, operation)
		{
			const uniqueDialogIds = [...new Set(dialogIds)];
			if (uniqueDialogIds.length === 0)
			{
				return operation();
			}

			const { resolve: release, promise: releasePromise } = createPromiseWithResolvers();
			const gates = uniqueDialogIds.map((dialogId) => {
				const { resolve: acquire, promise: acquired } = createPromiseWithResolvers();
				const completed = this.#runInDialogQueue(dialogId, async () => {
					acquire();
					await releasePromise;
				});

				return { acquired, completed };
			});

			await Promise.all(gates.map((gate) => gate.acquired));
			try
			{
				return await operation();
			}
			finally
			{
				release();
				await Promise.all(gates.map((gate) => gate.completed));
			}
		}

		#runInDialogQueue(dialogId, operation)
		{
			if (!this.writeQueues.has(dialogId))
			{
				this.writeQueues.set(dialogId, { queue: new AsyncQueue(), pending: 0 });
			}
			const entry = this.writeQueues.get(dialogId);
			entry.pending += 1;
			const { resolve, reject, promise } = createPromiseWithResolvers();
			const complete = () => {
				entry.pending -= 1;
				if (entry.pending === 0 && this.writeQueues.get(dialogId) === entry)
				{
					this.writeQueues.delete(dialogId);
				}
			};

			entry.queue.enqueue(
				async () => {
					await operation();
					complete();
					resolve();
				},
				(error) => {
					logger.error(`${this.constructor.name}.#runInDialogQueue error`, error);
					complete();
					reject(error);
				},
			);

			return promise;
		}

		#mergeRestItem(storedItem, copilotItem)
		{
			const current = Type.isObjectLike(storedItem) ? storedItem : {};
			const aiProvider = Object.hasOwn(copilotItem, 'aiProvider')
				&& Type.isStringFilled(copilotItem.aiProvider)
				? copilotItem.aiProvider
				: (Type.isStringFilled(current.aiProvider) ? current.aiProvider : '')
			;

			return {
				dialogId: copilotItem.dialogId,
				aiProvider,
				roles: this.#mergeRoles(current.roles, copilotItem.roles),
				chats: Object.hasOwn(copilotItem, 'chats')
					? this.#mergeByKey(current.chats, copilotItem.chats, 'dialogId')
					: this.#asArray(current.chats),
				messages: Object.hasOwn(copilotItem, 'messages')
					? this.#mergeByKey(current.messages, copilotItem.messages, 'id')
					: this.#asArray(current.messages),
			};
		}

		#mergeRoles(storedRoles, incomingRoles)
		{
			const roles = new Map();
			Object.entries(this.#asObject(storedRoles)).forEach(([key, role]) => {
				roles.set(key, role);
			});
			Object.entries(this.#asObject(incomingRoles)).forEach(([key, role]) => {
				roles.set(key, this.#mergeValue(roles.get(key), role));
			});

			return Object.fromEntries(roles);
		}

		#mergeByKey(storedItems, incomingItems, key)
		{
			const items = new Map();
			this.#asArray(storedItems).forEach((item) => {
				if (!Type.isNil(item?.[key]))
				{
					items.set(String(item[key]), item);
				}
			});
			this.#asArray(incomingItems).forEach((item) => {
				if (!Type.isNil(item?.[key]))
				{
					const id = String(item[key]);
					items.set(id, this.#mergeValue(items.get(id), item));
				}
			});

			return [...items.values()];
		}

		#mergeValue(storedValue, incomingValue)
		{
			if (Type.isPlainObject(storedValue) && Type.isPlainObject(incomingValue))
			{
				return { ...storedValue, ...incomingValue };
			}

			return incomingValue;
		}

		#asArray(value)
		{
			const normalized = this.#parseLegacyJson(value);

			return Type.isArray(normalized) ? normalized : [];
		}

		#asObject(value)
		{
			const normalized = this.#parseLegacyJson(value);

			return Type.isPlainObject(normalized) ? normalized : {};
		}

		#parseLegacyJson(value)
		{
			if (!Type.isString(value))
			{
				return value;
			}

			try
			{
				return JSON.parse(value);
			}
			catch
			{
				return null;
			}
		}

		/**
		 * @return {object}
		 */
		validateCopilotItem(copilotItem)
		{
			const result = {
				dialogId: 'chat0',
				roles: {},
				aiProvider: '',
				chats: [],
				messages: [],
			};

			if (Type.isStringFilled(copilotItem.aiProvider))
			{
				result.aiProvider = copilotItem.aiProvider;
			}

			if (Type.isStringFilled(copilotItem.dialogId))
			{
				result.dialogId = copilotItem.dialogId;
			}

			if (Type.isPlainObject(copilotItem.roles) && Object.keys(copilotItem.roles).length > 0)
			{
				result.roles = copilotItem.roles;
			}

			if (Type.isArrayFilled(copilotItem.chats))
			{
				result.chats = copilotItem.chats;
			}

			if (Type.isArrayFilled(copilotItem.messages))
			{
				result.messages = copilotItem.messages;
			}

			return result;
		}
	}

	module.exports = {
		CopilotRepository,
	};
});

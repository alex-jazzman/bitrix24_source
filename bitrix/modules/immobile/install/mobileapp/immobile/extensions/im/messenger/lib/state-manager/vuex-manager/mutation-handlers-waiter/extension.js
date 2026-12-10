/**
 * @module im/messenger/lib/state-manager/vuex-manager/mutation-handlers-waiter
 */
jn.define('im/messenger/lib/state-manager/vuex-manager/mutation-handlers-waiter', (require, exports, module) => {
	const { Type } = require('type');
	const { Uuid } = require('utils/uuid');

	const {
		MessengerMutationManagerEvent,
		MessengerMutationWaitResult,
	} = require('im/messenger/lib/state-manager/vuex-manager/const');
	const { serviceLocator } = require('im/messenger/lib/di/service-locator');
	const { getLogger } = require('im/messenger/lib/logger');
	const logger = getLogger('core--messenger-mutation-handlers-waiter');

	/**
	 * Upper bound of waiting for the mutation handlers. The complete event travels over the event bus,
	 * and an undelivered event would leave both the waiting promise and its subscriber alive forever.
	 */
	const MUTATION_HANDLERS_WAIT_TIMEOUT_MS = 5000;

	/**
	 * @class MessengerMutationHandlersWaiter
	 */
	class MessengerMutationHandlersWaiter
	{
		#moduleName;
		#actionName;
		#actionUid;
		#mutationList;

		constructor(moduleName, actionName)
		{
			this.#moduleName = moduleName;
			this.#actionName = actionName;
			this.#actionUid = `${this.moduleName}/${this.actionName}|${Uuid.getV4()}`;
			this.#mutationList = [];
		}

		get #emitter()
		{
			return serviceLocator.get('emitter');
		}

		get moduleName()
		{
			return this.#moduleName;
		}

		get actionName()
		{
			return this.#actionName;
		}

		get actionUid()
		{
			return this.#actionUid;
		}

		get mutationList()
		{
			return this.#mutationList;
		}

		get isActionComplete()
		{
			return Type.isArray(this.mutationList) && this.mutationList.length === 0;
		}

		addMutation(mutationName)
		{
			const mutationFullName = `${this.moduleName}/${mutationName}`;
			this.#mutationList.push(mutationFullName);
		}

		deleteMutation(mutationName)
		{
			this.#mutationList = this.mutationList.filter((name) => name !== mutationName);
		}

		/**
		 * @desc Waits until the complete event crosses out every registered mutation, but no longer
		 * than the given bound. The promise never rejects: an unhandled rejection in the calling action
		 * stops the dialog from loading its messages.
		 * @param {{ timeoutMs?: number }} [options]
		 * @return {Promise<string>} member of MessengerMutationWaitResult
		 */
		async waitComplete({ timeoutMs = MUTATION_HANDLERS_WAIT_TIMEOUT_MS } = {})
		{
			if (this.isActionComplete)
			{
				logger.log('MessengerMutationHandlersWaiter.waitComplete: mutation list is empty');

				return MessengerMutationWaitResult.complete;
			}

			logger.warn('MessengerMutationHandlersWaiter: start waiting', this.actionUid, this.mutationList);

			return new Promise((resolve) => {
				let timeoutId = null;

				const handlersCompleteHandler = (mutation) => {
					const actionUid = mutation?.payload?.actionUid;
					if (this.actionUid !== actionUid)
					{
						return;
					}

					const mutationName = mutation.type;
					if (!Type.isStringFilled(mutationName))
					{
						return;
					}

					this.deleteMutation(mutationName);

					logger.log('MessengerMutationHandlersWaiter: mutation complete', this.actionUid, mutationName);
					if (this.isActionComplete)
					{
						logger.warn('MessengerMutationHandlersWaiter: stop waiting, action complete', this.actionUid);
						finishWaiting(MessengerMutationWaitResult.complete);

						return;
					}

					logger.log('MessengerMutationHandlersWaiter: keep waiting', this.actionUid, this.mutationList);
				};

				// The single exit of the waiting: both outcomes drop the subscription and the timer here.
				const finishWaiting = (result) => {
					this.#emitter.off(MessengerMutationManagerEvent.handleComplete, handlersCompleteHandler);
					clearTimeout(timeoutId);
					resolve(result);
				};

				this.#emitter.on(MessengerMutationManagerEvent.handleComplete, handlersCompleteHandler);

				timeoutId = setTimeout(() => {
					logger.error(
						'MessengerMutationHandlersWaiter: stop waiting, timeout expired',
						this.actionUid,
						this.actionName,
						this.mutationList,
						timeoutMs,
					);
					finishWaiting(MessengerMutationWaitResult.timeout);
				}, timeoutMs);
			});
		}
	}

	module.exports = {
		MessengerMutationHandlersWaiter,
	};
});

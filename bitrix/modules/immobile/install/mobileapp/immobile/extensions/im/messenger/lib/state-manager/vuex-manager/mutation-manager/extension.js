/**
 * @module im/messenger/lib/state-manager/vuex-manager/mutation-manager
 */
jn.define('im/messenger/lib/state-manager/vuex-manager/mutation-manager', (require, exports, module) => {
	const { Type } = require('type');
	const { MutationManager } = require('statemanager/vuex-manager');

	const { MessengerMutationManagerEvent } = require('im/messenger/lib/state-manager/vuex-manager/const');
	const { serviceLocator } = require('im/messenger/lib/di/service-locator');
	const { getLogger } = require('im/messenger/lib/logger');
	const logger = getLogger('core--messenger-mutation-manager');

	/**
	 * @class MessengerMutationManager
	 */
	class MessengerMutationManager extends MutationManager
	{
		get #emitter()
		{
			return serviceLocator.get('emitter');
		}

		async handle(mutation = {}, state = {})
		{
			await super.handle(mutation, state);

			if (this.checkPostCompleteByMutation(mutation))
			{
				logger.log(
					'MessengerMutationManager: handlers are executed for',
					mutation.type,
					mutation.payload.actionUid,
				);
				this.postCompleteEvent(mutation);
			}
		}

		/**
		 * @param {Object} mutation
		 * @return {Boolean}
		 */
		checkPostCompleteByMutation(mutation)
		{
			const availableMutationsName = ['messagesModel'];
			const isAwaitedModelMutation = availableMutationsName
				.some((modelName) => mutation?.type?.includes(modelName))
			;
			if (!isAwaitedModelMutation)
			{
				return false;
			}

			const actionUid = mutation?.payload?.actionUid;

			return Type.isStringFilled(actionUid);
		}

		/**
		 * Sends only what the waiting side reads. Business data of the mutation stays in the store:
		 * an oversized event is dropped by the native bus and the waiting side never resolves.
		 *
		 * @param {Object} mutation
		 * @void
		 */
		postCompleteEvent(mutation)
		{
			const completeEvent = {
				type: mutation.type,
				payload: {
					actionUid: mutation.payload.actionUid,
				},
			};

			this.#emitter.emit(MessengerMutationManagerEvent.handleComplete, [completeEvent]);
		}
	}

	module.exports = {
		MessengerMutationManager,
	};
});

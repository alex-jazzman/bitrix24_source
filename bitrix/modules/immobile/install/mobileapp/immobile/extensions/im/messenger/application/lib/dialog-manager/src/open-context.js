/**
 * @module im/messenger/application/lib/dialog-manager/src/open-context
 */
jn.define('im/messenger/application/lib/dialog-manager/src/open-context', (require, exports, module) => {
	const { DialogType } = require('im/messenger/const');
	const { isProjectsGroupsRestricted } = require('im/messenger/lib/plan-limit');

	/**
	 * Child chat types that remain openable as regular chats under tariff restriction
	 * even when their parent project is locally cached.
	 */
	const STANDALONE_CHILD_TYPES = new Set([DialogType.tasksTask, DialogType.calendar]);

	/**
	 * relatedEntity.type of an integration whose related entity is a chat — the shape the
	 * comments of a channel post are opened with.
	 */
	const PARENT_CHAT_ENTITY_TYPE = 'chat';

	/**
	 * @class DialogOpenContext
	 *
	 * Carries data a single openDialog invocation produces: dialog model, options,
	 * parent widget, plus lazy-memoized derived facts. Filters and gate checks consume
	 * this context, so the manager doesn't have to precompute every fact upfront and
	 * the filter pipeline doesn't grow a field per fact.
	 */
	class DialogOpenContext
	{
		/** @type {Promise<boolean>|null} */
		#isProjectOrChildOfProjectPromise = null;
		/** @type {Promise<boolean>|null} */
		#isChannelCommentPromise = null;
		/** @type {(dialogId: string) => Promise<DialoguesModelState|null>} */
		#loadDialogModel;

		/**
		 * @param {object} params
		 * @param {DialoguesModelState|null} params.dialogModel
		 * @param {DialogOpenOptions} params.options
		 * @param {PageManager} params.parentWidget
		 * @param {(dialogId: string) => Promise<DialoguesModelState|null>} params.loadDialogModel
		 */
		constructor({ dialogModel, options, parentWidget, loadDialogModel })
		{
			this.dialogModel = dialogModel;
			this.options = options;
			this.parentWidget = parentWidget;
			this.#loadDialogModel = loadDialogModel;
		}

		/**
		 * Resolves to true when the dialog being opened is a project itself or a child
		 * chat of a project. Memoized — the underlying parent lookup runs at most once
		 * per context, so multiple consumers (filters, nested-strategy gate) share the
		 * same async work.
		 *
		 * @return {Promise<boolean>}
		 */
		isProjectOrChildOfProject()
		{
			this.#isProjectOrChildOfProjectPromise = this.#isProjectOrChildOfProjectPromise
				?? this.#computeIsProjectOrChildOfProject();

			return this.#isProjectOrChildOfProjectPromise;
		}

		/**
		 * @return {Promise<boolean>}
		 */
		async #computeIsProjectOrChildOfProject()
		{
			const dialogModel = this.dialogModel;
			if (!dialogModel)
			{
				return false;
			}

			if (dialogModel.type === DialogType.collab)
			{
				return true;
			}

			if (!dialogModel.parentChatId)
			{
				return false;
			}

			// Under tariff restriction, task and calendar child chats stay openable
			// as regular chats — skip the project flow entirely so the tariff widget
			// is not shown and nested navigation is not applied, even if the parent
			// project is already in the local store from before the tariff change.
			if (isProjectsGroupsRestricted() && STANDALONE_CHILD_TYPES.has(dialogModel.type))
			{
				return false;
			}

			const parentDialogId = `chat${dialogModel.parentChatId}`;
			const parentModel = await this.#loadDialogModel(parentDialogId);

			return parentModel?.type === DialogType.collab;
		}

		/**
		 * Resolves to true when the dialog being opened is the comment chat of a channel post.
		 * The type of the options is enough on a cold open, when the model never loaded and the
		 * chat is created by chatType alone. Memoized for symmetry with the other facts.
		 *
		 * @return {Promise<boolean>}
		 */
		isChannelComment()
		{
			this.#isChannelCommentPromise = this.#isChannelCommentPromise ?? this.#computeIsChannelComment();

			return this.#isChannelCommentPromise;
		}

		/**
		 * @return {Promise<boolean>}
		 */
		async #computeIsChannelComment()
		{
			return this.options.chatType === DialogType.comment || this.dialogModel?.type === DialogType.comment;
		}

		/**
		 * The parent chat as the caller declared it in the options of the open. The model is not
		 * a source here and the name says so: a caller that carries the parent with the call asks
		 * for the parent to be raised, a caller that opens the same chat by its address alone
		 * (a push, a deep link) does not, even though the model with its own parentChatId is
		 * loaded by this point. When nothing is declared the fact is null.
		 *
		 * @return {number|null}
		 */
		parentChatIdFromOptions()
		{
			const relatedEntity = this.options.integrationSettings?.relatedEntity;
			if (relatedEntity?.type !== PARENT_CHAT_ENTITY_TYPE)
			{
				return null;
			}

			const parentChatId = Number(relatedEntity.id);

			return parentChatId > 0 ? parentChatId : null;
		}

		/**
		 * The ready address of the parent, when the caller knows it. Nothing is derived here:
		 * a consumer that needs an address falls back to the one built from
		 * parentChatIdFromOptions().
		 *
		 * @return {string|null}
		 */
		parentDialogId()
		{
			return this.options.integrationSettings?.relatedEntity?.customData?.parentDialogId ?? null;
		}
	}

	module.exports = { DialogOpenContext };
});
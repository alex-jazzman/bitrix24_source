/**
 * @module bizproc/workflow/comments/opener
 */
jn.define('bizproc/workflow/comments/opener', (require, exports, module) => {
	const { Loc } = require('loc');
	const { requireLazy } = require('require-lazy');
	const { showErrorToast } = require('toast');

	// The name carries the case of the controller class, and that is load-bearing: a segment written in
	// lower case is looked up as a lower-case namespace, which only the aliases of bizproc/autoload.php
	// answer to - and a new controller is not added to them.
	const CHAT_ACTION = 'bizproc.Workflow.Chat.get';
	const DIALOG_OPENER_EXTENSION = 'im:messenger/api/dialog-opener';
	// the entity the chat of a process is bound to, as the messenger receives it
	const RELATED_ENTITY_TYPE = 'bizproc-workflow';
	// OpenDialogContextType.default of im, kept by value: the constant lives in a module of im, and this
	// one opens a discussion on portals that carry no im at all
	const OPEN_CONTEXT = 'default';

	/**
	 * The discussion of a process is drawn with the settings the messenger keeps for a chat of its own: the
	 * header, the sidebar and the menu of a message are left as they are, and only the entity the chat
	 * belongs to is named (Q1 of the SDD).
	 *
	 * @param {number} chatId
	 * @param {string} workflowId
	 * @return {DialogOpenOptions}
	 */
	function createOpenWorkflowCommentsOptions(chatId, workflowId)
	{
		return {
			dialogId: `chat${chatId}`,
			context: OPEN_CONTEXT,
			integrationSettings: {
				relatedEntity: {
					type: RELATED_ENTITY_TYPE,
					id: workflowId,
					customData: {},
				},
			},
		};
	}

	// The chat a process answered with is kept for the run of the application: a second tap on a process
	// that had none does not go to the action again with the leave to create one, and taps that came
	// together share the request that is already in flight. The pair never changes once it exists - a
	// process has one chat, and it outlives the process itself.
	const knownChats = new Map();
	const chatRequests = new Map();

	/**
	 * The single door of the mobile to the discussion of a process. A process nobody has written about
	 * carries no chat, so the chat is asked for here and not while the payload of the screen is collected:
	 * the turn of a person to the discussion is what creates it.
	 *
	 * The messenger and the chat are asked for together: they do not depend on each other, and on the first
	 * tap of a process without a chat a person waits for the slower of the two instead of their sum. A chat
	 * created for an application that carries no messenger is not lost: the feature is only on where im is
	 * installed on the portal (WorkflowChatFeature::isAvailable), so the discussion opens from the card.
	 *
	 * @param {?number} chatId
	 * @param {string} workflowId
	 * @return {Promise}
	 */
	async function openWorkflowComments(chatId, workflowId)
	{
		const [messenger, id] = await Promise.all([
			// The loader of requireLazy is left off on purpose: it cannot stand for a wait on two things at
			// once, and a visible wait belongs to the screen that owns the button, not to the door of the
			// discussion. An import that fails needs nothing caught here either - the core keeps the refusal
			// to itself and resolves with undefined (require-lazy/lazy/extension.js:43-52), so the only way
			// a missing extension reaches this code is the check of DialogOpener below.
			requireLazy(DIALOG_OPENER_EXTENSION, false),
			resolveChatId(chatId, workflowId),
		]);

		// the refusal of the discussion has already been told, and a second message would only bury it
		if (!id)
		{
			return null;
		}

		const { DialogOpener } = messenger ?? {};
		if (!DialogOpener)
		{
			showErrorToast({ message: Loc.getMessage('MBP_WORKFLOW_COMMENTS_OPENER_FAILED') });

			return null;
		}

		return DialogOpener.open(createOpenWorkflowCommentsOptions(id, workflowId))
			.catch((error) => {
				console.error('bizproc/workflow/comments: unable to open the discussion of the process', error);
				showErrorToast({ message: Loc.getMessage('MBP_WORKFLOW_COMMENTS_OPENER_FAILED') });

				return null;
			})
		;
	}

	/**
	 * @param {?number} chatId
	 * @param {string} workflowId
	 * @return {Promise<?number>}
	 */
	function resolveChatId(chatId, workflowId)
	{
		const fromPayload = readChatId(chatId);
		if (fromPayload)
		{
			return Promise.resolve(fromPayload);
		}

		const known = knownChats.get(workflowId);
		if (known)
		{
			return Promise.resolve(known);
		}

		const started = chatRequests.get(workflowId);
		if (started)
		{
			return started;
		}

		const request = requestChatId(workflowId)
			.then((id) => {
				if (id)
				{
					knownChats.set(workflowId, id);
				}

				return id;
			})
			.finally(() => {
				chatRequests.delete(workflowId);
			})
		;
		chatRequests.set(workflowId, request);

		return request;
	}

	/**
	 * @param {string} workflowId
	 * @return {Promise<?number>}
	 */
	async function requestChatId(workflowId)
	{
		try
		{
			const response = await BX.ajax.runAction(CHAT_ACTION, {
				data: { workflowId, createIfNotExists: true },
			});

			return readChatId(response?.data?.chatId);
		}
		catch (response)
		{
			// the rule of the discussion refused, or the answer never came: the discussion stays closed and
			// a person is told why instead of facing a screen that did nothing
			showErrorToast({ message: readErrorMessage(response) });

			return null;
		}
	}

	function readChatId(value)
	{
		const chatId = Number.parseInt(value, 10);

		return Number.isInteger(chatId) && chatId > 0 ? chatId : null;
	}

	function readErrorMessage(response)
	{
		const message = response?.errors?.[0]?.message;

		return message || Loc.getMessage('MBP_WORKFLOW_COMMENTS_OPENER_FAILED');
	}

	module.exports = {
		createOpenWorkflowCommentsOptions,
		openWorkflowComments,
	};
});

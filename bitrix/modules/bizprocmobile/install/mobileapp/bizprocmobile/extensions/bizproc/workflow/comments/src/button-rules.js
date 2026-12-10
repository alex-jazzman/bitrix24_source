/**
 * @module bizproc/workflow/comments/src/button-rules
 */
jn.define('bizproc/workflow/comments/src/button-rules', (require, exports, module) => {
	const OpeningTarget = Object.freeze({
		chat: 'chat',
		legacyPage: 'legacy-page',
		none: 'none',
	});

	/**
	 * The discussion as both screens of the mobile receive it. A portal older than the application carries
	 * none of these fields, and the button then works as it did before the feature.
	 *
	 * An ANSWER is what this reads, even an empty one: a screen that has not been answered at all takes
	 * {@link unknownWorkflowChatPayload} instead, because the two mean different things to the button.
	 *
	 * @param {object} [payload]
	 * @return {{ isWorkflowChatEnabled: boolean, chatId: ?number, hasLegacyComments: boolean }}
	 */
	function readWorkflowChatPayload(payload = {})
	{
		const chatId = Number.parseInt(payload?.chatId, 10);

		return {
			isWorkflowChatEnabled: payload?.isWorkflowChatEnabled === true,
			chatId: Number.isInteger(chatId) && chatId > 0 ? chatId : null,
			hasLegacyComments: payload?.hasLegacyComments === true,
		};
	}

	/**
	 * The discussion of a screen nobody has answered about it: the request has not come back, or came back
	 * an error. Kept apart from a portal without the feature on purpose - they differ in where the entry to
	 * the discussion leads, and guessing the wrong one takes a person of a portal WITH the feature to the
	 * page of the accumulated comments, which such a portal keeps for reading alone.
	 *
	 * @return {{ isWorkflowChatEnabled: ?boolean, chatId: ?number, hasLegacyComments: boolean }}
	 */
	function unknownWorkflowChatPayload()
	{
		return {
			isWorkflowChatEnabled: null,
			chatId: null,
			hasLegacyComments: false,
		};
	}

	/**
	 * Whether the screen has been told about the discussion at all. A screen that has not been shows no
	 * entry to it: the numbers of the discussion are unknown along with everything else, so a button would
	 * carry a zero of its own making, and a tap on it would have nowhere honest to go.
	 *
	 * Only the null of {@link unknownWorkflowChatPayload} means that. A payload that simply carries no
	 * field is an answer all the same - the answer of a portal older than the application - and the button
	 * of such a screen keeps leading where it always led.
	 *
	 * @param {{ isWorkflowChatEnabled: ?boolean }} props
	 * @return {boolean}
	 */
	function isWorkflowChatKnown(props = {})
	{
		return props?.isWorkflowChatEnabled !== null;
	}

	/**
	 * The comments a process accumulated before the move are reached by a separate entry, and only while
	 * there is something to read there. A portal the feature has not reached shows no entry at all: the
	 * button of comments leads to that same page, and a second way in would be a duplicate of it.
	 *
	 * @param {{ isWorkflowChatEnabled: boolean, hasLegacyComments: boolean }} props
	 * @return {boolean}
	 */
	function shouldShowLegacyCommentsEntry(props = {})
	{
		return props?.isWorkflowChatEnabled === true && props?.hasLegacyComments === true;
	}

	/**
	 * The page of the accumulated comments, drawn the way the button of comments drew it before the move:
	 * the entry of the screen and the button of a portal without the feature open one and the same page,
	 * so its presentation is built in one place.
	 *
	 * @param {{ workflowId: string, siteDir: string, backgroundColor: string, title: string }} params
	 * @return {object}
	 */
	function createLegacyCommentsPageOptions(params)
	{
		const { workflowId, siteDir, backgroundColor, title } = params;

		return {
			backgroundColor,
			url: `${siteDir}mobile/bp/comments.php?workflowId=${encodeURIComponent(workflowId)}`,
			backdrop: {
				mediumPositionPercent: 84,
				onlyMediumPosition: true,
				forceDismissOnSwipeDown: true,
				swipeAllowed: true,
				swipeContentAllowed: true,
				horizontalSwipeAllowed: false,
				navigationBarColor: backgroundColor,
				enableNavigationBarBorder: false,
			},
			titleParams: {
				text: title,
			},
			enableNavigationBarBorder: false,
			loading: {
				type: 'comments',
			},
			modal: true,
			cache: true,
		};
	}

	/**
	 * A process nobody has written about carries no chat yet, so the absence of one does not send a person
	 * to the page of the accumulated comments: the chat appears at the turn to the discussion.
	 *
	 * A screen that was never answered about the discussion opens nothing at all: with the feature on, the
	 * page of the accumulated comments is read-only, and sending a person there on a guess leaves them with
	 * a history they cannot answer in and no way to the chat.
	 *
	 * @param {{ isWorkflowChatEnabled: ?boolean }} props
	 * @return {string}
	 */
	function resolveOpeningTarget(props = {})
	{
		if (!isWorkflowChatKnown(props))
		{
			return OpeningTarget.none;
		}

		return props.isWorkflowChatEnabled === true ? OpeningTarget.chat : OpeningTarget.legacyPage;
	}

	/**
	 * @param {object} event
	 * @param {string} workflowId
	 * @return {?{ all: number, new: number }}
	 */
	function readPullComment(event, workflowId)
	{
		const { command, params } = event ?? {};
		if (command !== 'comment' || params?.workflowId !== workflowId)
		{
			return null;
		}

		return {
			all: params.counter?.all,
			new: params.counter?.new,
		};
	}

	module.exports = {
		OpeningTarget,
		readWorkflowChatPayload,
		unknownWorkflowChatPayload,
		isWorkflowChatKnown,
		resolveOpeningTarget,
		readPullComment,
		shouldShowLegacyCommentsEntry,
		createLegacyCommentsPageOptions,
	};
});

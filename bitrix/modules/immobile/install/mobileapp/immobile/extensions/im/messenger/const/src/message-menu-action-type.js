/**
 * @module im/messenger/const/message-menu-action-type
 */
jn.define('im/messenger/const/message-menu-action-type', (require, exports, module) => {
	const MessageMenuActionType = Object.freeze({
		reaction: 'reaction',
		reply: 'reply',
		copy: 'copy',
		copyLink: 'copy-link',
		mark: 'mark',
		pin: 'pin',
		unpin: 'unpin',
		personalPin: 'personal-pin',
		personalUnpin: 'personal-unpin',
		forward: 'forward',
		profile: 'profile',
		edit: 'edit',
		delete: 'delete',
		downloadToDisk: 'download-to-disk',
		downloadToDevice: 'download-to-device',
		create: 'create',
		createTask: 'createTask',
		createAiTask: 'createAiTask',
		createEvent: 'createEvent',
		feedback: 'feedback',
		subscribe: 'subscribe',
		unsubscribe: 'unsubscribe',
		multiselect: 'multiselect',
		resend: 'resend',
		finishVote: 'finish-vote',
		revote: 'revote',
		openVoteResult: 'open-vote-result',
		goToMessage: 'go-to-message',
		// the same gesture as goToMessage, but the destination is the root message of a thread in the
		// parent chat: it is resolved apart, so the sidebar and the media menu keep their own target
		goToRootMessage: 'go-to-root-message',
		askCopilot: 'ask-copilot',
		readInfo: 'read-info',
		readInfoUser: 'read-info-user',
		more: 'more',
	});

	module.exports = { MessageMenuActionType };
});

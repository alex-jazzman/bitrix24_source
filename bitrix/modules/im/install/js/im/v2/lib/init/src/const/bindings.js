import { GetParameter, ThreadLinkFlag } from 'im.v2.const';

export const BindingsCondition = {
	openLinesHistory: new RegExp(
		`\\?${GetParameter.openHistory}=([^&]+)`,
		'i',
	),
	openLines: new RegExp(
		`\\?${GetParameter.openLines}=([^&]+)`,
		'i',
	),
	openCopilotChat: new RegExp(
		`\\?${GetParameter.openCopilotChat}=([^&]+)`,
		'i',
	),
	openChannel: new RegExp(
		`\\?${GetParameter.openChannel}=([^&]+)`,
		'i',
	),
	openCollab: new RegExp(
		`\\?${GetParameter.openCollab}=([^&]+)`,
		'i',
	),
	openSharedLink: new RegExp(
		`\\?${GetParameter.openSharedLink}=([^&]+)`,
		'i',
	),
	// LINK-01. Stands before the task and chat conditions: the first match wins, and both of them catch
	// this very address without seeing the flag. The parent chat that carries the thread is named by
	// IM_DIALOG, or by IM_TASK when the parent is the chat of a task.
	//
	// The three parameters are asked for by presence and not in a fixed order: LINK-01 is a cross-platform
	// contract, and an address that comes from outside the portal - a letter, a tracker, a hand-edited
	// address, a tracking parameter put in front - carries them in whatever order its author wrote. The
	// values are read by name anyway (Router.openThreadLink), the way the loaded page reads them
	// (Router.isThreadLink). Each lookahead starts right after the `?`, and a parameter of the query
	// string is either the first one or preceded by `&`, so a value can never be taken for a parameter.
	openThread: new RegExp(
		`\\?(?=(?:.*&)?(?:${GetParameter.openChat}|${GetParameter.openTaskComments})=[^&]+)`
		+ `(?=(?:.*&)?${GetParameter.openMessage}=[^&]+)`
		+ `(?=(?:.*&)?${GetParameter.openThread}=${ThreadLinkFlag}\\b)`,
		'i',
	),
	openTaskComments: new RegExp(
		`\\?${GetParameter.openTaskComments}=([^&]+)(&${GetParameter.openMessage}=([^&]+))?`,
		'i',
	),
	openBotContext: new RegExp(
		`\\?${GetParameter.openChat}=([^&]+)(&${GetParameter.botContext}=([^&]+))`,
		'i',
	),
	openChat: new RegExp(
		`\\?${GetParameter.openChat}=([^&]+)(&${GetParameter.openMessage}=([^&]+))?`,
		'i',
	),

	openOriginRoot: new RegExp(`${location.origin}/online/$`),
	openRoot: /^\/online\/$/,
	openExtranetRoot: /^\/extranet\/online\/$/,

	openCollabLayout: new RegExp(`/online/\\?${GetParameter.openCollab}(?=&|$)`, 'i'),
	openCopilotChatLayout: new RegExp(`/online/\\?${GetParameter.openCopilotChat}(?=&|$)`, 'i'),
	openChannelLayout: new RegExp(`/online/\\?${GetParameter.openChannel}(?=&|$)`, 'i'),
};

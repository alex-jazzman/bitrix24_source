import { Loc, Text, Type } from 'main.core';
import { LiveAnnouncer } from 'ui.a11y';

import { Core } from 'im.v2.application.core';
import { ErrorCode } from 'im.v2.const';
import { FolderManager } from 'im.v2.lib.folder';
import { type RunActionError } from 'im.v2.lib.rest';
import { type ImModelChat, type ImModelFolder } from 'im.v2.model';

import { showNotification } from '../utils/notification';

// Scope values of the refusal, as named by PinService::PIN_LIMIT_SCOPE_*
const PinLimitScope = {
	folder: 'folder',
	project: 'project',
};

const PIN_LIMIT_TEST_ID = 'im-recent-pin-limit-error';

const LimitPhraseByScope = {
	[PinLimitScope.folder]: 'IM_NOTIFIER_RECENT_PIN_LIMIT_FOLDER_ERROR',
	[PinLimitScope.project]: 'IM_NOTIFIER_RECENT_PIN_LIMIT_PROJECT_ERROR',
};

type PinLimitScopeData = {
	scope?: string,
	folderId?: number,
	parentChatId?: number,
	limit?: number,
};

const getFolderName = (scopeData: PinLimitScopeData): ?string => {
	if (!Type.isNumber(scopeData.folderId))
	{
		return null;
	}

	const folder: ?ImModelFolder = Core.getStore().getters['recent/folders/getById'](scopeData.folderId);

	return Type.isStringFilled(folder?.title) ? folder.title : null;
};

// The project is named by its own chat, and the error carries its chatId - not the dialogId the
// chats collection is keyed by.
const getProjectName = (scopeData: PinLimitScopeData): ?string => {
	if (!Type.isNumber(scopeData.parentChatId))
	{
		return null;
	}

	const chat: ?ImModelChat = Core.getStore().getters['chats/getByChatId'](scopeData.parentChatId);

	return Type.isStringFilled(chat?.name) ? chat.name : null;
};

const getScopeName = (scopeData: PinLimitScopeData): ?string => {
	if (scopeData.scope === PinLimitScope.folder)
	{
		return getFolderName(scopeData);
	}

	if (scopeData.scope === PinLimitScope.project)
	{
		return getProjectName(scopeData);
	}

	return null;
};

// The message names the scope the server counted in, and the client resolves that name itself: the
// error carries ids only. Two states share the general phrase - an error with no scope at all (the
// folders feature is off, or the chat sits in no project, and the limit is the overall one of the
// messenger) and a scope whose name the store cannot name yet. The number stays true in both, while
// an empty pair of quotes would say nothing.
const getPinLimitText = (error: RunActionError): string => {
	const scopeData: PinLimitScopeData = Type.isPlainObject(error.customData) ? error.customData : {};
	const scopeName = getScopeName(scopeData);

	if (Type.isStringFilled(scopeName) && Type.isNumber(scopeData.limit))
	{
		return Loc.getMessage(LimitPhraseByScope[scopeData.scope], {
			'#NAME#': scopeName,
			'#LIMIT#': scopeData.limit,
		});
	}

	return Loc.getMessage('IM_NOTIFIER_RECENT_PIN_LIMIT_ERROR', {
		'#MAX_PINS#': Type.isNumber(scopeData.limit)
			? scopeData.limit
			: FolderManager.getMaxPinnedChats(),
	});
};

export const RecentNotifier = {
	handlePinError(error: RunActionError): void
	{
		if (error.code === ErrorCode.folder.pinsLimitExceeded)
		{
			const text = getPinLimitText(error);

			// the phrase can carry a name a user gave the scope: the balloon renders its content as
			// html and is fed the encoded text, the live region below reads plain text
			showNotification(Text.encode(text), { testId: PIN_LIMIT_TEST_ID });
			// the balloon is no live region, and the refusal is the only answer to the gesture
			LiveAnnouncer.announce(text, 'assertive');

			return;
		}

		const text = Loc.getMessage('IM_NOTIFIER_RECENT_PIN_DEFAULT_ERROR');

		showNotification(text);
		LiveAnnouncer.announce(text, 'assertive');
	},

	onUnpinError(): void
	{
		const text = Loc.getMessage('IM_NOTIFIER_RECENT_UNPIN_DEFAULT_ERROR');

		showNotification(text);
		LiveAnnouncer.announce(text, 'assertive');
	},
};

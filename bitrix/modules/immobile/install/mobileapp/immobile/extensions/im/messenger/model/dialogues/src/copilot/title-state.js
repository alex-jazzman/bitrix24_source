/**
 * @module im/messenger/model/dialogues/copilot/title-state
 */
jn.define('im/messenger/model/dialogues/copilot/title-state', (require, exports, module) => {
	let titleRevision = 0;
	const localTitles = new Map();
	const pageRevisions = new WeakMap();

	function getTitleRevision()
	{
		return titleRevision;
	}

	function recordLocalTitleMutation(dialogId)
	{
		localTitles.set(dialogId, { revision: ++titleRevision });
	}

	function recordPreliminaryTitle(dialogId)
	{
		recordLocalTitleMutation(dialogId);
	}

	function getLocalTitleRevision(dialogId)
	{
		return localTitles.get(dialogId)?.revision;
	}

	function bindPageTitleRevision(page, revision)
	{
		if (page && typeof page === 'object')
		{
			pageRevisions.set(page, revision);
		}
	}

	function getPageTitleRevision(page)
	{
		return page && typeof page === 'object' ? pageRevisions.get(page) : undefined;
	}

	function preserveTitlesChangedAfterRequest(modelData, store, requestRevision)
	{
		if (!Number.isInteger(requestRevision))
		{
			return [];
		}

		const changedTitles = [];

		for (const [dialogId, local] of localTitles)
		{
			const currentTitle = store.getters['dialoguesModel/getById'](dialogId)?.name;
			if (local.revision <= requestRevision || typeof currentTitle !== 'string')
			{
				continue;
			}

			const incomingDialogue = modelData.dialogues?.find((dialogue) => dialogue.dialogId === dialogId);
			if (!incomingDialogue)
			{
				continue;
			}
			const currentChat = store.getters['dialoguesModel/copilotModel/getByDialogId'](dialogId)
				?.chats?.find((chat) => chat.dialogId === dialogId);
			if (currentChat?.titleIsCustom === true && currentChat?.titleIsDefault === true)
			{
				changedTitles.push({
					dialogId, revision: local.revision, name: currentTitle,
					titleIsCustom: currentChat.titleIsCustom, titleIsDefault: currentChat.titleIsDefault,
				});
			}

			for (const dialogue of [
				...(modelData.dialogues ?? []), ...(modelData.nestedDialogues ?? []),
				...(modelData.dialoguesWithoutChat ?? []),
			])
			{
				if (dialogue.dialogId === dialogId)
				{
					dialogue.name = currentTitle;
				}
			}
			for (const recent of modelData.recent ?? [])
			{
				if (String(recent.id) === dialogId)
				{
					recent.name = currentTitle;
					if (recent.chat)
					{
						recent.chat.name = currentTitle;
					}
				}
			}
			const copilotItems = Array.isArray(modelData.copilot)
				? modelData.copilot : (modelData.copilot ? [modelData.copilot] : []);
			for (const copilot of copilotItems)
			{
				for (const chat of copilot.chats ?? [])
				{
					if (chat.dialogId === dialogId && currentChat)
					{
						chat.titleIsCustom = currentChat.titleIsCustom;
						chat.titleIsDefault = currentChat.titleIsDefault;
					}
				}
			}
		}

		return changedTitles;
	}
	function canApplyDefaultTitle(chat)
	{
		return chat?.titleIsCustom !== true || chat.titleIsDefault === true;
	}

	function mergeTitleState(current, incoming)
	{
		const merged = {
			titleIsCustom: false,
			titleIsDefault: false,
			...current,
			...incoming,
		};
		if (!canApplyDefaultTitle(current))
		{
			merged.titleIsCustom = true;
			merged.titleIsDefault = false;
		}

		return merged;
	}

	function mergeChats(existingChats = [], newChats = [])
	{
		const chats = new Map(existingChats.map((chat) => [chat.dialogId, chat]));
		newChats.forEach((chat) => {
			chats.set(chat.dialogId, mergeTitleState(chats.get(chat.dialogId), chat));
		});

		return [...chats.values()];
	}

	function restoreTitleFlags(current, previous)
	{
		return { ...current, titleIsCustom: previous.titleIsCustom, titleIsDefault: previous.titleIsDefault };
	}

	module.exports = {
		canApplyDefaultTitle, mergeTitleState, mergeChats, restoreTitleFlags,
		getTitleRevision, getLocalTitleRevision, recordLocalTitleMutation, recordPreliminaryTitle,
		bindPageTitleRevision, getPageTitleRevision,
		preserveTitlesChangedAfterRequest,
	};
});

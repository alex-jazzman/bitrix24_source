import { Loc } from 'main.core';
import { type TabOptions } from 'ui.entity-selector';
import { EntityTypes } from 'humanresources.company-structure.utils';
import CommunicationsStub from './communications-stub';
import { CompactSearchStub } from './compact-search-stub';
import './style.css';

export const getChatDialogEntity = function(): Object {
	return {
		id: 'im-chat-only',
		dynamicLoad: true,
		dynamicSearch: true,
		filters: [
			{
				id: 'im.chatOnlyDataFilter',
				options: {
					includeSubtitle: true,
				},
			},
		],
		tagOptions: {
			default: {
				textColor: '#11A9D9',
				bgColor: '#D3F4FF',
				avatar: '/bitrix/js/humanresources/company-structure/structure-components/src/images/selectors/bind-chat-chat-tag.svg',
			},
		},
		itemOptions: {
			default: {
				avatar: '/bitrix/js/humanresources/company-structure/structure-components/src/images/selectors/bind-chat-chat-item.svg',
				avatarOptions: {
					// im keeps small chat avatars unresized, so 'contain' would letterbox them inside the round frame
					bgSize: 'cover',
				},
			},
		},
		options: {
			searchChatTypes: ['O', 'C'],
		},
	};
};

export const getChannelDialogEntity = function(): Object {
	return {
		id: 'im-chat-only',
		filters: [
			{
				id: 'im.chatOnlyDataFilter',
				options: {
					includeSubtitle: true,
				},
			},
		],
		dynamicLoad: true,
		dynamicSearch: true,
		tagOptions: {
			default: {
				textColor: '#8DBB00',
				bgColor: '#EAF6C3',
				avatar: '/bitrix/js/humanresources/company-structure/structure-components/src/images/selectors/bind-chat-channel-tag.svg',
				avatarOptions: {
					borderRadius: '50%',
				},
			},
		},
		itemOptions: {
			default: {
				avatar: '/bitrix/js/humanresources/company-structure/structure-components/src/images/selectors/bind-chat-channel-item.svg',
				avatarOptions: {
					borderRadius: '6px',
				},
			},
		},
		options: {
			searchChatTypes: ['N', 'J'],
		},
	};
};

export const getCollabDialogEntity = function(project: boolean = false): Object {
	const subtitle = (
		project
			? Loc.getMessage('HUMANRESOURCES_STRUCTURE_COMPONENTS_PROJECT_SUPERTITLE')
			: Loc.getMessage('HUMANRESOURCES_STRUCTURE_COMPONENTS_COLLAB_SUPERTITLE')
	);

	return {
		id: 'project',
		dynamicLoad: true,
		dynamicSearch: true,
		options: {
			type: ['collab'],
			createProjectLink: false,
			checkCollabInviteOption: true,
		},
		itemOptions: {
			collab: {
				supertitle: null,
				subtitle,
				textColor: '#535c69',
			},
		},
		tagOptions: {
			default: {
				textColor: '#207976',
				bgColor: '#ade7e4',
				avatar: '/bitrix/js/socialnetwork/entity-selector/src/images/collab-project.svg',
			},
		},
	};
};

export const CommunicationsTypeDict: Record<string, string> = Object.freeze({
	chat: 'chat',
	channel: 'channel',
	collab: 'collab',
	project: 'project',
});

export const getCommunicationsRecentTabOptions = function(
	entityType: string,
	chatType: CommunicationsTypeDict.chat
		| CommunicationsTypeDict.channel
		| CommunicationsTypeDict.collab
		| CommunicationsTypeDict.project,
): TabOptions {
	let title = '';
	let subtitle = '';

	if (chatType === CommunicationsTypeDict.chat)
	{
		title = Loc.getMessage('HUMANRESOURCES_STRUCTURE_COMPONENTS_CHAT_STUB_TITLE');
		subtitle = entityType === EntityTypes.team
			? Loc.getMessage('HUMANRESOURCES_STRUCTURE_COMPONENTS_CHAT_TEAM_STUB_SUBTITLE')
			: Loc.getMessage('HUMANRESOURCES_STRUCTURE_COMPONENTS_CHAT_DEPARTMENT_STUB_SUBTITLE')
		;
	}
	else if (chatType === CommunicationsTypeDict.channel)
	{
		title = Loc.getMessage('HUMANRESOURCES_STRUCTURE_COMPONENTS_CHANNEL_STUB_TITLE');
		subtitle = entityType === EntityTypes.team
			? Loc.getMessage('HUMANRESOURCES_STRUCTURE_COMPONENTS_CHANNEL_TEAM_STUB_SUBTITLE')
			: Loc.getMessage('HUMANRESOURCES_STRUCTURE_COMPONENTS_CHANNEL_DEPARTMENT_STUB_SUBTITLE')
		;
	}
	else if (chatType === CommunicationsTypeDict.project)
	{
		title = Loc.getMessage('HUMANRESOURCES_STRUCTURE_COMPONENTS_PROJECT_STUB_TITLE');
		subtitle = entityType === EntityTypes.team
			? Loc.getMessage('HUMANRESOURCES_STRUCTURE_COMPONENTS_PROJECT_TEAM_STUB_SUBTITLE')
			: Loc.getMessage('HUMANRESOURCES_STRUCTURE_COMPONENTS_PROJECT_DEPARTMENT_STUB_SUBTITLE')
		;
	}
	else if (chatType === CommunicationsTypeDict.collab)
	{
		title = Loc.getMessage('HUMANRESOURCES_STRUCTURE_COMPONENTS_COLLAB_STUB_TITLE');
		subtitle = entityType === EntityTypes.team
			? Loc.getMessage('HUMANRESOURCES_STRUCTURE_COMPONENTS_COLLAB_TEAM_STUB_SUBTITLE')
			: Loc.getMessage('HUMANRESOURCES_STRUCTURE_COMPONENTS_COLLAB_DEPARTMENT_STUB_SUBTITLE')
		;
	}

	return {
		visible: false,
		stub: CommunicationsStub.prototype.constructor,
		stubOptions: {
			title,
			subtitle,
		},
	};
};

// the default search stub is sized for a full dialog and overflows a dropdown selector.
// Only the markup is replaced: the texts stay the ones SearchTab puts in stubOptions by
// default (UI_SELECTOR_SEARCH_STUB_*), so they arrive translated in every locale.
export const getCompactSearchTabOptions = function(): TabOptions {
	return {
		stub: CompactSearchStub,
	};
};

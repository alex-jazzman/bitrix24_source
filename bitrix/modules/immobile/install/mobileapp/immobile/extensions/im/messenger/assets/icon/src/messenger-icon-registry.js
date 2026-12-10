/**
 * @module im/messenger/assets/icon/src/messenger-icon-registry
 */
jn.define('im/messenger/assets/icon/src/messenger-icon-registry', (require, exports, module) => {
	const AppTheme = require('apptheme');

	const pathToFolder = `${currentDomain}/bitrix/mobileapp/immobile/extensions/im/messenger/assets/icon`;

	const IconType = Object.freeze({
		calendar: 'calendar',
		groupChat: 'groupChat',
		chatAttach: 'chatAttach',
		channel: 'channel',
		task: 'task',
		copilot: 'copilot',
		project: 'project',
		folder: 'folder',
		folderCreate: 'folderCreate',
		folderSettings: 'folderSettings',
		calendarEmptyState: 'calendarEmptyState',
		channelEmptyState: 'channelEmptyState',
		chatEmptyState: 'chatEmptyState',
		copilotEmptyState: 'copilotEmptyState',
		projectEmptyState: 'projectEmptyState',
		taskEmptyState: 'taskEmptyState',
		chatAttachEmptyState: 'chatAttachEmptyState',
		chatBotCommandsEmptyState: 'chatBotCommandsEmptyState',
		chatBotCommandsErrorState: 'chatBotCommandsErrorState',
	});

	const registry = Object.freeze({
		[IconType.calendar]: { name: 'calendar' },
		[IconType.groupChat]: { name: 'group-chat' },
		[IconType.chatAttach]: { name: 'chat-attach' },
		[IconType.channel]: { name: 'channel' },
		[IconType.task]: { name: 'task' },
		[IconType.copilot]: { name: 'copilot' },
		[IconType.project]: { name: 'project' },
		[IconType.folder]: { name: 'folder' },
		[IconType.folderCreate]: { name: 'folder-create' },
		[IconType.folderSettings]: { name: 'folder-settings' },
		[IconType.calendarEmptyState]: { name: 'calendar-empty-state', hasWebp: true },
		[IconType.channelEmptyState]: { name: 'channel-empty-state', hasWebp: true },
		[IconType.chatEmptyState]: { name: 'chat-empty-state', hasWebp: true },
		[IconType.copilotEmptyState]: { name: 'copilot-empty-state', hasWebp: true },
		[IconType.projectEmptyState]: { name: 'project-empty-state', hasWebp: true },
		[IconType.taskEmptyState]: { name: 'task-empty-state', hasWebp: true },
		[IconType.chatAttachEmptyState]: { name: 'chat-attach-empty-state' },
		[IconType.chatBotCommandsEmptyState]: { name: 'chat-bot-commands-empty-state' },
		[IconType.chatBotCommandsErrorState]: { name: 'chat-bot-commands-error-state' },
	});

	const getDescriptor = (type) => {
		const descriptor = registry[type];
		if (!descriptor)
		{
			throw new Error(`MessengerIcon: unknown icon type "${type}"`);
		}

		return descriptor;
	};

	const buildUri = (name, format, themeId = AppTheme.id) => (
		`${pathToFolder}/${format}/${themeId}/${name}.${format}`
	);

	const MessengerIconRegistry = Object.freeze({
		getFallbackUri(type, themeId = AppTheme.id)
		{
			return buildUri(getDescriptor(type).name, 'png', themeId);
		},

		getWebpUri(type, themeId = AppTheme.id)
		{
			const { name, hasWebp } = getDescriptor(type);

			return hasWebp ? buildUri(name, 'webp', themeId) : null;
		},

		getWebpUris(themeId = AppTheme.id)
		{
			return Object.values(IconType)
				.map((type) => this.getWebpUri(type, themeId))
				.filter(Boolean);
		},

		getPngOnlyUris(themeId = AppTheme.id)
		{
			return Object.values(IconType)
				.filter((type) => !this.getWebpUri(type, themeId))
				.map((type) => this.getFallbackUri(type, themeId));
		},

		resolveUri(type, isReady, themeId = AppTheme.id)
		{
			const webpUri = this.getWebpUri(type, themeId);

			return webpUri && isReady(webpUri)
				? webpUri
				: this.getFallbackUri(type, themeId)
			;
		},
	});

	module.exports = { IconType, MessengerIconRegistry };
});

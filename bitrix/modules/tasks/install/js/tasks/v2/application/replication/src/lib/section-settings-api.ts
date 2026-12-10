import { apiClient } from 'tasks.v2.lib.api-client';

export function createDefaultSectionSettings()
{
	return {
		groupBy: 'none',
		sortBy: 'deadline',
		sortDirection: 'asc',
		calendarSync: null,
		capabilities: {
			groupBy: {
				none: true,
				project: true,
			},
			sortBy: {
				my: false,
				activity: false,
				name: true,
				deadline: true,
				regularity: true,
				originator: true,
				assignee: true,
				priority: true,
				created: true,
				changed: false,
			},
			sortDirection: {
				asc: true,
				desc: true,
			},
			canImport: false,
			canExport: false,
			canSync: false,
		},
		importUrl: null,
	};
}

export function cloneSectionSettings(settings)
{
	if (Array.isArray(settings))
	{
		return settings.map((item) => cloneSectionSettings(item));
	}

	if (settings !== null && typeof settings === 'object')
	{
		return Object.fromEntries(
			Object.entries(settings).map(([key, value]) => [key, cloneSectionSettings(value)]),
		);
	}

	return settings;
}

export const sectionSettingsApi = {
	async saveSettings(settings)
	{
		const response = await apiClient.postComponent(
			'bitrix:tasks.replication',
			'saveSettings',
			{ settings },
		);

		return cloneSectionSettings(response?.settings ?? response);
	},
};

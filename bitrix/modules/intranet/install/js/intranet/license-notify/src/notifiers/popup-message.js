export type PopupMessageOptions = {
	isBlocked?: boolean,
	isExpired?: boolean,
};

export type PopupMessage = {
	titleCode: string,
	descriptionCode: string,
	withDate: boolean,
	dateSource: 'blockDate' | 'expireDate' | null,
};

export function getPopupMessage(options: PopupMessageOptions): PopupMessage
{
	if (options.isBlocked === true)
	{
		return {
			titleCode: 'INTRANET_NOTIFY_PANEL_LICENSE_NOTIFICATION_TITLE_BLOCKED',
			descriptionCode: 'INTRANET_NOTIFY_PANEL_LICENSE_NOTIFICATION_BLOCKED_DESCRIPTION_1',
			withDate: false,
			dateSource: null,
		};
	}

	if (options.isExpired)
	{
		return {
			titleCode: 'INTRANET_NOTIFY_PANEL_LICENSE_NOTIFICATION_TITLE_EXPIRED',
			descriptionCode: 'INTRANET_NOTIFY_PANEL_LICENSE_NOTIFICATION_EXPIRED_DESCRIPTION_1',
			withDate: true,
			dateSource: 'blockDate',
		};
	}

	return {
		titleCode: 'INTRANET_NOTIFY_PANEL_LICENSE_NOTIFICATION_TITLE',
		descriptionCode: 'INTRANET_NOTIFY_PANEL_LICENSE_NOTIFICATION_DESCRIPTION_1',
		withDate: true,
		dateSource: 'expireDate',
	};
}

export const AnalyticsEvent = Object.freeze({
	CopyLink: 'copy_invitation_link',
	InviteSubmit: 'invite_submit',
	DrawerOpen: 'drawer_open',
});

export type PopupAnalyticsContext = {
	section: string,
	subSection?: string,
};

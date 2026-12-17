/* eslint-disable */
type InviteEmailPopupOptions = {
	departmentControl: DepartmentControl;
	inviteType: InviteType;
	analytics: Analytics;
	transport: BX.Intranet.RestoreTransport;
	formatServerErrorMessage?: BX.Intranet.InvitationInputOptionType['formatServerErrorMessage'];
	initialContacts?: string[];
	onInviteSuccess?: (response: InviteResponse) => void;
};

type DepartmentControl = {
	getValues: () => number[];
	getGroupValues: () => number[];
};

type InviteType = BX.Intranet.InvitationInputTypeValue;

type Analytics = {
	getDataForAction: (type: string) => Record<string, string>;
};

type InviteResponse = {
	data: {
		invitedUserIds: number[];
		firedUserList?: BX.Intranet.FiredUser[];
		isRestoreUsersAccessAvailable?: boolean;
	};
};

declare namespace BX.Intranet {
	class InviteEmailPopup {
		constructor(options: InviteEmailPopupOptions);
		show(): void;
		onReadySaveInputHandler(): void;
		onUnreadySaveInputHandler(): void;
	}
}

/* eslint-disable */
type RestoreFiredUsersPopupOptionsType = {
	userList: FiredUser[];
	isRestoreUsersAccessAvailable: boolean;
	transport: RestoreTransport;
	departmentIds: number[];
	workgroupIds: number[];
	restoreFocusElement?: HTMLElement;
};

type FiredUser = {
	id: number;
	login: string;
	name: string;
	profileUrl: string;
	role?: string;
	position?: string;
	email?: string;
	phoneNumber?: string;
	photo?: string;
};

type RestoreTransport = {
	onError: (error: unknown) => void;
	send: (request: {
		action: string;
		data: {
			userIds: number[];
			departmentIds: number[];
			workgroupIds: number[];
		};
	}, onError: (error: unknown) => void, analyticsData: {
		showSuccessPopup: boolean;
	}) => Promise<{
		data: {
			restoredUserIds: number[];
		};
	}>;
};

declare namespace BX.Intranet {
	class RestoreFiredUsersPopup {
		constructor(options: RestoreFiredUsersPopupOptionsType);
		show(): void;
	}
}

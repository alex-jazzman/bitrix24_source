import type {
	InvitationPopupVariant,
	InvitationPopupOwner,
	OperationStatus,
} from './invitation-contract';

export type {
	InvitationPopupVariant,
	OperationStatus,
	InvitationOperationCompleteData,
	InvitationPopupOwner,
} from './invitation-contract';

export type PopupShell = {
	recenter: () => void,
	setContent: (content: HTMLElement) => void,
	showError: () => void,
};

export type InvitationPopupOptions = {
	variant: InvitationPopupVariant,
	source: string,
	departmentIds: number[],
	bindElement?: HTMLElement,
};

export type InvitationPopupApplicationContext = {
	popup: InvitationPopupOwner,
	options: InvitationPopupOptions,
	shell: PopupShell,
};
export type DeliveryChannel = 'email' | 'phone';

export type InvitationPayload = {
	EMAIL?: string,
	PHONE?: string,
	LAST_NAME?: string,
	NAME?: string,
};

export type DepartmentItem = {
	id: number,
	name: string,
	accessCode: string,
};

export type DepartmentSnapshot = {
	rootDepartment: DepartmentItem | null,
	companyRootDepartment: DepartmentItem | null,
	departmentList: DepartmentItem[],
};

export type ContactRow = {
	clientId: string,
	input: PopupInputContract,
	lastNameInput: PopupInputContract,
	nameInput: PopupInputContract,
	statusNode: HTMLElement,
	container: HTMLElement,
};

export type PopupInputContract = {
	render: () => HTMLElement,
	getValue: () => string,
	setError: (value: string) => void,
	setDesign: (value: string) => void,
	setValue: (value: string) => void,
	focus: () => void,
};

export type NormalizedDeliveryResult = {
	status: OperationStatus,
	invitedUserIds: number[],
	firedUserList: RestorableUser[],
	isRestoreUsersAccessAvailable: boolean,
};

export type RestorableUser = {
	id: number,
	login: string,
	name: string,
	profileUrl: string,
	role?: string,
	position?: string,
	email?: string,
	phoneNumber?: string,
	photo?: string,
};

export type RestoreFiredUsersRequest = {
	userIds: number[],
	departmentIds: number[],
	workgroupIds: number[],
};

export type InvitationSendOutcome = NormalizedDeliveryResult & {
	errors: InvitationError[],
};

export type InvitationError = {
	code?: string,
	message?: string,
	customData?: {
		emailList?: string[],
		phoneList?: string[],
		invitationIndex?: number,
	},
};

export type LinkCapability = {
	available: boolean,
	unavailabilityReason: string | null,
	registerEnabled: boolean,
	link: string | null,
};

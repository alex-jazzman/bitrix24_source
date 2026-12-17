import type {
	InvitationPopupVariant as PopupVariant,
	OperationStatus as PopupOperationStatus,
	InvitationPopupOwner,
	InvitationPopupVariantValues,
	OperationStatusValues,
} from 'intranet.invitation-popup.internal.application.content';

export type {
	InvitationOperationCompleteData,
	InvitationPopupOwner,
} from 'intranet.invitation-popup.internal.application.content';

export const InvitationPopupVariant = {
	Link: 'link',
	Contact: 'contact',
} as const satisfies InvitationPopupVariantValues;

export type InvitationPopupVariant = PopupVariant;

export const OperationStatus = {
	Success: 'success',
	NoChange: 'nochange',
	Rejected: 'rejected',
	Unknown: 'unknown',
} as const satisfies OperationStatusValues;

export type OperationStatus = PopupOperationStatus;

export const INVITATION_POPUP_VARIANTS: ReadonlySet<string> = new Set(Object.values(InvitationPopupVariant));

export type InvitationPopupOptions = {
	variant: InvitationPopupVariant,
	source: string,
	departmentIds?: number[],
	selector?: {
		id?: string,
		role?: string,
	},
	entity?: {
		type?: string,
		id?: string | number,
	},
	context?: Record<string, unknown>,
	legacyFallback?: () => void,
	bindElement?: HTMLElement,
};

export type SanitizedContext = {
	source: string,
	departmentIds: number[],
	selector?: {
		id?: string,
		role?: string,
	} | null,
	entity?: {
		type?: string,
		id?: string,
	} | null,
	openingId?: string,
};

export type SanitizedOptions = {
	variant: InvitationPopupVariant,
	source: string,
	departmentIds: number[],
	context: SanitizedContext,
	legacyFallback?: () => void,
	bindElement?: HTMLElement,
};

export type PopupShell = {
	close: () => void,
	focus: () => void,
	isConnected: () => boolean,
	recenter: () => void,
	setContent: (content: HTMLElement) => void,
	show: () => void,
	showError: () => void,
};

export type InvitationPopupApplicationOptions = {
	popup: InvitationPopupOwner,
	options: Pick<SanitizedOptions, 'variant' | 'source' | 'departmentIds' | 'bindElement'>,
	shell: PopupShell,
};

export type InvitationPopupApplicationInstance = {
	render: () => void,
	destroy: () => void,
};

export type InvitationPopupApplicationConstructor = new (
	options: InvitationPopupApplicationOptions,
) => InvitationPopupApplicationInstance;

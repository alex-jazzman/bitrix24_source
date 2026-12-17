/* eslint-disable */
type InvitationPopupApplicationContext = {
	popup: InvitationPopupOwner;
	options: InvitationPopupOptions;
	shell: PopupShell;
};

type InvitationPopupOwner = {
	openingId: string;
	close: (reason?: 'close' | 'slider') => void;
	isClosed: () => boolean;
	emitOperationComplete: (data: InvitationOperationCompleteData) => Promise<void>;
};

type InvitationOperationCompleteData = {
	openingId: string;
	operationId: string;
	variant: InvitationPopupVariant;
	source: string;
	status: OperationStatus;
	invitedUserIds: number[];
};

type InvitationPopupVariant = InvitationPopupVariantValues[keyof InvitationPopupVariantValues];

type InvitationPopupVariantValues = {
	Link: 'link';
	Contact: 'contact';
};

type OperationStatus = OperationStatusValues[keyof OperationStatusValues];

type OperationStatusValues = {
	Success: 'success';
	NoChange: 'nochange';
	Rejected: 'rejected';
	Unknown: 'unknown';
};

type InvitationPopupOptions = {
	variant: InvitationPopupVariant;
	source: string;
	departmentIds: number[];
	bindElement?: HTMLElement;
};

type PopupShell = {
	recenter: () => void;
	setContent: (content: HTMLElement) => void;
	showError: () => void;
};

declare namespace BX.Intranet.InvitationPopupInternal {
	class InvitationPopupApplication {
		constructor(options: InvitationPopupApplicationContext);
		render(): void;
		destroy(): void;
	}
}

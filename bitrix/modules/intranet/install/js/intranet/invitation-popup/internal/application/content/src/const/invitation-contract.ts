export type InvitationPopupVariantValues = {
	Link: 'link',
	Contact: 'contact',
};

export type InvitationPopupVariant = InvitationPopupVariantValues[keyof InvitationPopupVariantValues];

export type OperationStatusValues = {
	Success: 'success',
	NoChange: 'nochange',
	Rejected: 'rejected',
	Unknown: 'unknown',
};

export type OperationStatus = OperationStatusValues[keyof OperationStatusValues];

export type InvitationOperationCompleteData = {
	openingId: string,
	operationId: string,
	variant: InvitationPopupVariant,
	source: string,
	status: OperationStatus,
	invitedUserIds: number[],
};

export type InvitationPopupOwner = {
	openingId: string,
	close: (reason?: 'close' | 'slider') => void,
	isClosed: () => boolean,
	emitOperationComplete: (data: InvitationOperationCompleteData) => Promise<void>,
};

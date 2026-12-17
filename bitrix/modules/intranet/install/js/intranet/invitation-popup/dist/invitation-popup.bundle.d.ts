/* eslint-disable */
type InvitationPopupOptions = {
	variant: BX.Intranet.InvitationPopupVariant;
	source: string;
	departmentIds?: number[];
	selector?: {
		id?: string;
		role?: string;
	};
	entity?: {
		type?: string;
		id?: string | number;
	};
	context?: Record<string, unknown>;
	legacyFallback?: () => void;
	bindElement?: HTMLElement;
};

type InvitationPopupVariant = BX.Intranet.InvitationPopupInternal.InvitationPopupVariant;

type OperationStatus = BX.Intranet.InvitationPopupInternal.OperationStatus;

declare namespace BX.Intranet {
	class InvitationPopup extends BX.Event.EventEmitter {
		static Event: {
			OperationComplete: string;
			Close: string;
		};
		openingId: string;
		constructor(options: InvitationPopupOptions);
		show(): void;
		close(reason?: 'close' | 'slider'): void;
		isClosed(): boolean;
		focus(): void;
		deferCompletion(task: Promise<void>): void;
	}

	const InvitationPopupVariant: {
		readonly Link: "link";
		readonly Contact: "contact";
	};

	const OperationStatus: {
		readonly Success: "success";
		readonly NoChange: "nochange";
		readonly Rejected: "rejected";
		readonly Unknown: "unknown";
	};
}

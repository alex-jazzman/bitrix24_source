/* eslint-disable */
type GoToChatDialogData = {
	senderType: string;
	senderId: string;
	from: string;
	lineId: string;
	senders: Sender[];
	lines: {
		id: number;
		name: string;
	}[];
	connectorCode: string;
	marketUrl?: string;
};

type Sender = {
	id: string;
	name: string;
	canUse: boolean;
	fromList: {
		id: string | number;
		name: string;
		isDefault?: boolean;
	}[];
	isConfigurable?: boolean;
	isDemo?: boolean | null;
	isTemplatesBased?: boolean;
	manageUrl?: string | null;
};

declare namespace BX.Crm {
	function mountGoToChatSettings(root: HTMLElement, data: GoToChatDialogData, popup?: BX.Main.Popup | null): void;

	function unmountGoToChatSettings(root: HTMLElement): void;
}

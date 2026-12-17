/* eslint-disable */
type QuickCreateMailbox = {
	id: number;
	name: string;
};

type QuickCreateOptions = {
	mailboxId?: number;
	mailboxes?: QuickCreateMailbox[];
	onCreated?: (label: BX.Mail.Label.Core.LabelDto) => void;
	onAdvanced?: (draft: {
		name: string;
		color: string;
		mailboxId: number;
	}) => void;
};

declare namespace BX.Mail.Label {
	/**
	 * Creating a label without leaving the mail screen. The dialog asks for the same things the full
	 * form opens with — the name, the mailbox and the color — and leaves the automatic rules to it.
	 */
	class QuickCreate {
		constructor(options: QuickCreateOptions);
		show(): void;
		close(): void;
		destroy(): void;
	}
}

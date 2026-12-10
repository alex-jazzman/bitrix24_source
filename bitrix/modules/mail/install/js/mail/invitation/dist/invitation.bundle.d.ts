/* eslint-disable */
declare namespace BX.Mail {
	class Invitation {
		static open(mailboxId: string): void;
		open(mailboxId: string): void;
		mount(container: HTMLElement, mailboxId: string): void;
		dispose(): void;
	}
}

/* eslint-disable */
declare global {
	namespace BX.UI.Sidepanel.Content {
		type StubTypeValue = typeof StubType[keyof typeof StubType];

		type StubLinkTypeValue = typeof StubLinkType[keyof typeof StubLinkType];

		type StubLinkOptions = {
			text: string;
			value: string;
			type: StubLinkTypeValue | null;
		};

		type StubNotAvailableOptions = {
			title?: string | null;
			desc?: string | null;
			type?: StubTypeValue | '' | null;
			link?: StubLinkOptions | null;
		};

		const StubType: {
			readonly notAvailable: 'notAvailable';
			readonly noAccess: 'noAccess';
			readonly noConnection: 'noConnection';
		};

		const StubLinkType: {
			readonly helpdesk: 'helpdesk';
			readonly href: 'href';
		};

		class StubNotAvailable {
			constructor(options?: StubNotAvailableOptions);
			openSlider(): void;
			render(): HTMLElement;
			renderTo(container: HTMLElement): void;
		}
	}
}

export {};

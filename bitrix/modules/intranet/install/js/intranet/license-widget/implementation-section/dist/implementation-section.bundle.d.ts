/* eslint-disable */
declare global {
	namespace BX.Intranet.LicenseWidgetImplementationSection {
		class ImplementationSectionCard extends BX.Event.EventEmitter {
			constructor(options: Options);
			destroy(): void;
			getLayout(): HTMLElement;
			updateProgress(progress: Progress | null): void;
		}
	}
}

type Options = {
	progress?: Progress | null;
};

type Progress = {
	completed?: number;
	percent?: number;
};

export {};

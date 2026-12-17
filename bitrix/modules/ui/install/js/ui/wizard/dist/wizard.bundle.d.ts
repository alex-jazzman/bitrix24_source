/* eslint-disable */
declare global {
	namespace BX.Ui {
		type Metadata = {
			[key: string]: {
				get content(): HTMLElement | HTMLElement[];
				title: string;
				beforeCompletion?: () => boolean | null | undefined | Promise<boolean | null | undefined>;
				events?: {
					onBeforeRenderStep?: () => void;
				};
			};
		};

		type WizardOptions = {
			back?: {
				className?: string;
				titles?: {
					[K in keyof Metadata]: string;
				};
			};
			next?: {
				className?: string;
				titles?: {
					[K in keyof Metadata]: string;
				};
			};
			complete?: {
				className?: string;
				title?: string;
				onComplete?: () => void;
			};
			cancel?: {
				title?: string;
				className?: string;
				onCancel?: () => void;
			};
			swapButtons?: boolean;
		};

		class Wizard {
			constructor(metadata?: Metadata, options?: WizardOptions | null | undefined);
			getLayout(): HTMLElement;
			moveOnStep(step: number): void;
			toggleBtnLoadingState(buttonId: string, loading: boolean): void;
			toggleBtnActiveState(buttonId: string, shouldDisable: boolean): void;
		}
	}
}

export {};

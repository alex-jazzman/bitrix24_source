/* eslint-disable */
type RecipientState = {
	enabled: boolean;
	recipients: BX.Sign.V2.Selection[];
	includeExcluded: boolean;
	deliveryMethods: string[];
	preview: BX.Sign.V2.PreviewResponse | null;
	pending: boolean;
	error: unknown | null;
	generation: number;
};

type RecipientPreviewTransport = {
	preview: (input: BX.Sign.V2.PreviewRequest) => Promise<BX.Sign.V2.PreviewResponse>;
};

type RecipientStateModelOptions = {
	previewDebounceMs?: number;
	scheduler?: RecipientPreviewScheduler;
};

type RecipientPreviewScheduler = {
	schedule: (callback: () => void, delay: number) => unknown;
	cancel: (handle: unknown) => void;
};

type RecipientDocumentContext = {
	documentIds?: number[];
	templateIds?: number[];
};

type RecipientTag = {
	getId: () => number | string;
	getEntityId: () => string;
	getTitle: () => string;
	setTitle: (title: string) => void;
};

type RecipientTagSelector = {
	renderTo: (node: HTMLElement) => void;
	getTags: () => RecipientTag[];
	updateTags: () => void;
	removeTags: () => void;
	getOuterContainer: () => HTMLElement;
	getAddButtonLink: () => HTMLElement;
	getDialog: () => {
		destroy: () => void;
	} | null;
};

type RecipientSwitcher = {
	check: (checked: boolean, fireEvents?: boolean) => void;
	isChecked: () => boolean;
	getNode: () => HTMLElement;
	destroy: () => void;
};

type RecipientHint = {
	render: () => HTMLElement;
	destroy: () => void;
};

type RecipientHintOptions = {
	ariaLabel: string;
	content: string;
};

type HandOutRecipientsOptions = {
	previewTransport?: RecipientPreviewTransport;
	previewDebounceMs?: number;
	previewScheduler?: RecipientPreviewScheduler;
	tagSelectorFactory?: (options: BX.UI.EntitySelector.TagSelectorOptions) => RecipientTagSelector;
	switcherFactory?: (options: BX.UI.SwitcherOptions) => RecipientSwitcher;
	hintFactory?: (options: RecipientHintOptions) => RecipientHint;
};

declare namespace BX.Sign.V2.B2e {
	class RecipientStateModel {
		readonly state: RecipientState;
		constructor(previewTransport: RecipientPreviewTransport, options?: RecipientStateModelOptions);
		setContext(signers: BX.Sign.V2.Selection[], excludeRejected: boolean, documentContext: RecipientDocumentContext): Promise<void>;
		expand(): Promise<void>;
		collapse(): void;
		transferExcluded(): Promise<void>;
		removeExcluded(): Promise<void>;
		setRecipients(recipients: BX.Sign.V2.Selection[]): Promise<void>;
		getCompositionInput(): BX.Sign.V2.CompositionInput;
		refresh(): Promise<void>;
		dispose(): void;
	}

	class HandOutRecipients extends BX.Event.EventEmitter {
		constructor(options?: HandOutRecipientsOptions);
		getLayout(): HTMLElement;
		setContext(signers: BX.Sign.V2.Selection[], excludeRejected: boolean, documentContext: RecipientDocumentContext): Promise<void>;
		setExcludedHint(excludedCount: number): void;
		getSelection(): BX.Sign.V2.CompositionInput;
		getDeliveryMethods(): string[];
		refreshPreview(): Promise<void>;
		validate(): boolean;
		destroy(): void;
	}
}

import { Loc, Text } from 'main.core';
import { BitrixVue, type VueCreateAppResult } from 'ui.vue3';

import { type DocumentTypeOption } from '../const/types';
import { App } from './app';

const SLIDER_URL = 'bizproc:approval-rules';
const SLIDER_WIDTH = 700;
const CONTAINER_CLASS = 'ui-sidepanel-layout';

/** What the editor needs of the panel it is shown in: the panel closes itself when the set is saved. */
type Slider = {
	close: () => void,
};

type WindowWithSidePanel = {
	SidePanel: {
		Instance: {
			open: (url: string, options: Record<string, unknown>) => void,
		},
	},
};

export type ApprovalRulesOptions = {
	containerId: string,
	/** the document types the editor offers; the employee picks the one they write rules for */
	documentTypes?: DocumentTypeOption[],
	onClose?: (() => void) | null,
};

/**
 * The editor of the rules of automatic approval on the surface that opened it. The surface is the
 * slider: the rules are settings of the employee opened from the list of their processes, so the list
 * stays behind and no page of its own is needed.
 */
export class ApprovalRules
{
	#container: HTMLElement;
	#documentTypes: DocumentTypeOption[];
	#onClose: (() => void) | null;
	#application: VueCreateAppResult | null = null;

	/**
	 * @param options containerId names the node the editor is mounted into. A node that is not in the
	 *                document yet - the slider builds its content before showing it - is created here
	 *                and handed over by {@see getContainer}.
	 */
	constructor(options: ApprovalRulesOptions)
	{
		this.#container = document.getElementById(options.containerId)
			?? ApprovalRules.#createContainer(options.containerId)
		;
		this.#documentTypes = options.documentTypes ?? [];
		this.#onClose = options.onClose ?? null;
	}

	static #createContainer(containerId: string): HTMLElement
	{
		const container = document.createElement('div');
		container.id = containerId;
		container.className = CONTAINER_CLASS;

		return container;
	}

	mount(): void
	{
		if (this.#application !== null)
		{
			return;
		}

		this.#application = BitrixVue.createApp(App, {
			documentTypes: this.#documentTypes,
			onClose: this.#onClose,
		});
		this.#application.mount(this.#container);
	}

	/** The panel releases its content both on closing and on being replaced, so leaving twice is harmless. */
	unmount(): void
	{
		if (this.#application !== null)
		{
			this.#application.unmount();
			this.#application = null;
		}
	}

	getContainer(): HTMLElement
	{
		return this.#container;
	}

	/**
	 * The only entry the rest of the product needs: the editor of the own set of the current employee.
	 *
	 * @param documentTypes the types the surface that opens the editor offers to write rules for. They
	 *                      are signed by the server, and the editor signs none of its own.
	 */
	static open(documentTypes: DocumentTypeOption[] = []): void
	{
		let editor: ApprovalRules | null = null;

		(BX as unknown as WindowWithSidePanel).SidePanel.Instance.open(SLIDER_URL, {
			width: SLIDER_WIDTH,
			cacheable: false,
			// the panel (role=dialog) is named by the title; it renders no header of its own
			title: Loc.getMessage('BIZPROC_APPROVAL_RULES_TITLE') ?? '',
			contentCallback: (slider: Slider) => {
				editor = new ApprovalRules({
					containerId: `bizproc-approval-rules-${Text.getRandom(12)}`,
					documentTypes,
					onClose: () => slider.close(),
				});
				editor.mount();

				return editor.getContainer();
			},
			events: {
				// let the components leave (their dialogs and pickers release the DOM in beforeUnmount)
				onCloseComplete: () => {
					editor?.unmount();
					editor = null;
				},
			},
		});
	}
}

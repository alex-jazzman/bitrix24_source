import { Runtime, Type } from 'main.core';

import {
	CopilotAdapterMode,
	type ApplyTextMode,
	type CopilotAdapterModeValue,
	type CopilotAdapterOptions,
	type CopilotEvent,
	type CopilotExtension,
	type CopilotPorts,
	type CopilotRequestContext,
	type CopilotShell,
	type CopilotShowOptions,
	type SaveImageMode,
} from './type';

// Shared with the view-mode menu: both entry points are the same product surface, and analytics and
// the prompt set of the shell are keyed by these two.
export const MODULE_ID = 'note';

export const CONTEXT_ID = Object.freeze({
	[CopilotAdapterMode.EDIT]: 'note_document_editor',
	[CopilotAdapterMode.READONLY]: 'note_document_readonly',
});

// The shell reports the end of its initialization by event, and the requests it makes on the way have
// no bound of their own, so one that never answers would leave both entry points spinning. Longer than
// a download is given: those requests are sequential, and a slow connection is not a failure.
const INIT_TIMEOUT = 45000;

type Subscription = [string, (event: CopilotEvent) => void];

/**
 * Owns the lifecycle of a single ai.copilot dialog and nothing else: the document itself is
 * reached only through PORT-01. One adapter instance means one dialog, so the editor keeps
 * a single instance per application.
 *
 * @memberof BX.Note
 */
export class CopilotAdapter
{
	#category: string;
	#mode: CopilotAdapterModeValue;
	#withImage: boolean;
	#ports: CopilotPorts;
	#onClose: (() => void) | null;

	// Two facts, two fields. The shell is built once and kept: every open of it binds a listener on
	// the document that ai.copilot never unbinds (copilot.js:308), so a shell per open is a leak per
	// open on a page that is never reloaded. `#shown` is the other fact: an open that got as far as
	// asking for a dialog, which is what the close owed to the owner of the entry points follows from.
	#copilot: CopilotShell | null = null;
	#shown: boolean = false;
	#opening: Promise<void> | null = null;
	#closeRequested: boolean = false;
	#subscriptions: Subscription[] = [];
	#imageUrl: string | null = null;

	constructor(options: CopilotAdapterOptions)
	{
		this.#category = options.category;
		this.#mode = options.mode ?? CopilotAdapterMode.EDIT;
		this.#withImage = options.withImage === true;
		this.#ports = options.ports;
		this.#onClose = Type.isFunction(options.onClose) ? options.onClose : null;
	}

	/**
	 * Resolves once the dialog is on screen, so the caller can show a loader while it opens.
	 * A repeated call neither shows a second dialog nor starts a second load; a press that comes
	 * after a close reopens the shell that is already built rather than building another.
	 */
	open(showOptions: CopilotShowOptions = {}): Promise<void>
	{
		// Asked of the shell rather than remembered: `show()` returns having shown nothing when it puts
		// the agreement popup up first, and a remembered `true` would close both entry points for good.
		if (this.#copilot?.isShown() === true)
		{
			return Promise.resolve();
		}

		if (!this.#opening)
		{
			this.#closeRequested = false;
			this.#opening = this.#show(showOptions)
				.catch((error) => {
					// Every user facing message belongs to the shell, so a failure leaves
					// the editor exactly as it was and says nothing of its own.
					console.error('note.ai-copilot: failed to open the AI dialog', error);
				})
				.finally(() => {
					this.#opening = null;
					// A dialog that never reached the screen - it failed, or the close came while it was
					// still loading - will never emit HIDE. The close it owes its owner is reported here,
					// so nothing stays held open for a surface that does not exist. The question is about
					// the screen, not about the shell: the shell outlives every dialog it shows.
					if (!this.#shown)
					{
						this.#onClose?.();
					}
				})
			;
		}

		return this.#opening;
	}

	close(): void
	{
		this.#closeRequested = true;
		this.#copilot?.hide();
	}

	/**
	 * The end of the adapter, not of a dialog. The kept shell holds our subscriptions, and those
	 * close over the ports and through them over the whole editor; ai.copilot never lets go of a
	 * shell it has shown, so dropping the subscriptions here is what keeps a torn down editor from
	 * being held alive by it.
	 */
	destroy(): void
	{
		this.close();
		this.#unsubscribe();
		this.#copilot = null;
		this.#shown = false;
		this.#dropResult();
	}

	async #show(showOptions: CopilotShowOptions): Promise<void>
	{
		// Read once per press, and only here: the shell outlives any single selection, so what it is
		// asked about is what is selected now - both when it is built and when it is reopened.
		const request = this.#ports.collectContext();
		const copilot = this.#copilot ?? await this.#build(request);

		if (this.#closeRequested)
		{
			return;
		}

		copilot.setSelectedText(request.selectedText);
		copilot.setContext(request.context);

		this.#shown = true;
		// Asked for here and not at the press: the load above sits between the two, and in it a
		// neighbour editing the document moves the place the answer belongs to, and the reader scrolls
		// the page away from it.
		const bindElement = showOptions.resolveBindRect?.() ?? showOptions.bindElement ?? null;
		copilot.show({ bindElement, width: showOptions.width });
	}

	async #build(request: CopilotRequestContext): Promise<CopilotShell>
	{
		// loadExtension is declared as returning a list, while it resolves to the merged exports.
		const { Copilot, CopilotEvents } = await Runtime.loadExtension('ai.copilot') as unknown as CopilotExtension;

		const copilot = new Copilot({
			moduleId: MODULE_ID,
			contextId: CONTEXT_ID[this.#mode],
			contextParameters: {},
			category: this.#category,
			readonly: this.#mode === CopilotAdapterMode.READONLY,
			// Two independent inputs of the shell: the fragment to rework and its surroundings.
			selectedText: request.selectedText,
			context: request.context,
			useText: true,
			useImage: this.#withImage,
			autoHide: true,
			showResultInCopilot: true,
		});

		await this.#init(copilot, CopilotEvents);

		// Once, with the shell: a subscription per open would accumulate on the one shell that is kept,
		// which is the leak this whole arrangement exists to avoid.
		this.#subscribe(copilot, CopilotEvents);
		this.#copilot = copilot;

		return copilot;
	}

	#init(copilot: CopilotShell, events: { [key: string]: string }): Promise<void>
	{
		return new Promise((resolve, reject) => {
			const initListeners: Subscription[] = [];
			let timer = 0;
			const stopListening = () => {
				clearTimeout(timer);
				for (const [eventName, handler] of initListeners)
				{
					copilot.unsubscribe(eventName, handler);
				}
			};

			initListeners.push(
				[events.FINISH_INIT, () => {
					stopListening();
					resolve();
				}],
				[events.FAILED_INIT, () => {
					stopListening();
					reject(new Error('ai.copilot failed to initialize'));
				}],
			);

			for (const [eventName, handler] of initListeners)
			{
				copilot.subscribe(eventName, handler);
			}

			timer = setTimeout(() => {
				stopListening();
				reject(new Error(`ai.copilot did not finish initialization within ${INIT_TIMEOUT} ms`));
			}, INIT_TIMEOUT);

			copilot.init();
		});
	}

	#subscribe(copilot: CopilotShell, events: { [key: string]: string }): void
	{
		this.#subscriptions = [
			[events.TEXT_SAVE, (event: CopilotEvent) => this.#applyText(event, 'replace')],
			[events.TEXT_PLACE_BELOW, (event: CopilotEvent) => this.#applyText(event, 'below')],
			[events.TEXT_CANCEL, () => this.#dropResult()],
			[events.IMAGE_COMPLETION_RESULT, (event: CopilotEvent) => this.#rememberImage(event)],
			[events.IMAGE_SAVE, (event: CopilotEvent) => {
				this.#rememberImage(event);
				this.#saveImage('save');
			}],
			[events.IMAGE_PLACE_ABOVE, () => this.#saveImage('above')],
			[events.IMAGE_PLACE_UNDER, () => this.#saveImage('below')],
			[events.IMAGE_CANCEL, () => this.#dropResult()],
			[events.HIDE, () => this.#release()],
		];

		for (const [eventName, handler] of this.#subscriptions)
		{
			copilot.subscribe(eventName, handler);
		}
	}

	#applyText(event: CopilotEvent, mode: ApplyTextMode): void
	{
		const text = event?.getData()?.result;
		if (!Type.isStringFilled(text) || !this.#ports.applyText)
		{
			return;
		}

		this.#ports.applyText(text, mode);
	}

	/**
	 * Placement events carry no data, so the address of the generated image is held here
	 * from the event that did carry it.
	 */
	#rememberImage(event: CopilotEvent): void
	{
		const imageUrl = event?.getData()?.imageUrl;

		this.#imageUrl = Type.isStringFilled(imageUrl) ? imageUrl : null;
	}

	#saveImage(mode: SaveImageMode): void
	{
		if (!this.#imageUrl || !this.#ports.saveImage)
		{
			return;
		}

		this.#ports.saveImage(this.#imageUrl, mode).catch((error) => {
			console.error('note.ai-copilot: the editor failed to save the generated image', error);
		});
	}

	#dropResult(): void
	{
		this.#imageUrl = null;
	}

	/**
	 * The dialog is off the screen. The shell stays: it is reopened by the next press, and the
	 * subscriptions stay with it. Only what belonged to the dialog that just ended is dropped.
	 */
	#release(): void
	{
		if (!this.#shown)
		{
			return;
		}

		this.#shown = false;
		this.#dropResult();
		this.#onClose?.();
	}

	#unsubscribe(): void
	{
		for (const [eventName, handler] of this.#subscriptions)
		{
			this.#copilot?.unsubscribe(eventName, handler);
		}

		this.#subscriptions = [];
	}
}

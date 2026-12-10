import { Event, Loc, Tag, Text, Type } from 'main.core';
import { type BaseEvent } from 'main.core.events';
import { Dialog, type BaseFooter } from 'ui.entity-selector';
import {
	checkCompactChatCreationAvailability,
	openCompactChatCreation,
	CompactChatCreationAvailability,
	type CompactChatCreationDescriptor,
	type CompactChatCreationOptions,
	type CreateChatProvider,
	type CreatedChat,
} from 'disk.compact-chat-creation';

import {
	ACTION_PHRASE,
	ACTION_TEST_ID,
	CHAT_ENTITY_TYPE,
	RECENT_ENTITY,
	UNAVAILABLE_WARNING,
} from '../const/chat-selector-create-chat';

/**
 * Options of {@link attachChatCreation}. `allowCreateChat` is the opt-in of the consumer: only `true` attaches.
 * `createChat` is given to the compact dialog to create the chat instead of im.v2.Chat.add. `onCreatedChat` gets
 * the created chat before it is selected, so that the handler of Item:onSelect knows it is already taken care of.
 */
export type ChatSelectorCreateChatOptions = {
	allowCreateChat?: boolean,
	createChat?: CreateChatProvider,
	onCreatedChat?: (chat: CreatedChat) => void,
};

/**
 * The attachment of the action to one Dialog. `dispose()` is idempotent: it closes an open compact dialog,
 * removes the action and every subscription; the attachment is inert afterwards.
 */
export type ChatSelectorCreateChatAttachment = {
	dispose(): void,
};

// One visible showing of the Dialog: from the attachment to an open Dialog or onShow to onHide, onDestroy or dispose.
type Generation = {
	alive: boolean,
};

// One activation of the action: from the opening of the compact dialog to its single outcome.
type Activation = {
	generation: Generation,
	descriptor: CompactChatCreationDescriptor | null,
};

// The hold of the adapter on the selector while the compact dialog lives (see freeze of ui.entity-selector).
type Claim = {
	autoHide: boolean,
	hideByEsc: boolean,
	frozenByOther: boolean,
	sliders: Set<SidePanelSlider>,
	escPressed: boolean,
	releasePending: boolean,
};

type SidePanelSlider = {
	getFrameWindow(): Window | null,
	getContainer(): HTMLElement,
};

type EventEmitterLike = {
	subscribe(eventName: string, handler: (event: BaseEvent) => void): void,
	unsubscribe(eventName: string, handler: (event: BaseEvent) => void): void,
};

type WindowWithBX = Window & {
	BX?: { Event?: { EventEmitter?: EventEmitterLike } },
};

const SLIDER_OPEN = 'SidePanel.Slider:onOpen';
const SLIDER_CLOSE_COMPLETE = 'SidePanel.Slider:onCloseComplete';
const SLIDER_DESTROY = 'SidePanel.Slider:onDestroy';

class ChatSelectorCreateChat implements ChatSelectorCreateChatAttachment
{
	#dialog: Dialog;
	#createChat: CreateChatProvider | null;
	#onCreatedChat: ((chat: CreatedChat) => void) | null;
	#disposed: boolean = false;
	#generation: Generation | null = null;
	#activation: Activation | null = null;
	#claim: Claim | null = null;
	#button: HTMLButtonElement | null = null;
	#footer: BaseFooter | null = null;

	constructor(dialog: Dialog, options: ChatSelectorCreateChatOptions)
	{
		this.#dialog = dialog;
		this.#createChat = Type.isFunction(options.createChat) ? options.createChat : null;
		this.#onCreatedChat = Type.isFunction(options.onCreatedChat) ? options.onCreatedChat : null;
		dialog.subscribe('onShow', this.#handleShow);
		dialog.subscribe('onHide', this.#handleHide);
		dialog.subscribe('onDestroy', this.#handleDestroy);
		dialog.subscribe('Item:onBeforeSelect', this.#handleBeforeSelect);
		if (dialog.isOpen())
		{
			this.#startGeneration();
		}
	}

	dispose(): void
	{
		this.#release();
	}

	#release(): void
	{
		if (this.#disposed)
		{
			return;
		}

		this.#disposed = true;
		this.#endGeneration(true);
		if (this.#isDialogAlive())
		{
			this.#dialog.unsubscribe('onShow', this.#handleShow);
			this.#dialog.unsubscribe('onHide', this.#handleHide);
			this.#dialog.unsubscribe('onDestroy', this.#handleDestroy);
			this.#dialog.unsubscribe('Item:onBeforeSelect', this.#handleBeforeSelect);
		}

		if (this.#button)
		{
			Event.unbind(this.#button, 'click', this.#handleClick);
		}
	}

	#handleShow = (): void => {
		// The attachment to an open Dialog and the first onShow of the same showing are one generation.
		if (!this.#generation)
		{
			this.#startGeneration();
		}
	};

	#handleHide = (): void => {
		this.#endGeneration(false);
	};

	#handleDestroy = (): void => {
		this.#endGeneration(false);
		this.#release();
	};

	#handleBeforeSelect = (event: BaseEvent): void => {
		if (this.#claim)
		{
			event.preventDefault();
		}
	};

	#startGeneration(): void
	{
		if (this.#disposed)
		{
			return;
		}

		const generation: Generation = { alive: true };
		this.#generation = generation;
		this.#removeAction();

		checkCompactChatCreationAvailability()
			.then((availability) => {
				if (availability === CompactChatCreationAvailability.available && this.#isLive(generation))
				{
					this.#showAction();
				}
			})
			.catch(() => {});
	}

	// The end is fixed before anything is closed: callbacks that come out of close() find a dead generation.
	#endGeneration(keepForeignFreeze: boolean): void
	{
		const generation = this.#generation;
		if (!generation)
		{
			return;
		}

		generation.alive = false;
		this.#generation = null;
		const activation = this.#activation;
		this.#activation = null;
		if (activation?.descriptor)
		{
			this.#closeDescriptor(activation.descriptor);
		}

		this.#releaseClaim(keepForeignFreeze);
		this.#setBusy(false);
		this.#removeAction();
	}

	#isLive(generation: Generation): boolean
	{
		return generation.alive && this.#generation === generation && !this.#disposed && this.#isDialogAlive();
	}

	#isDialogAlive(): boolean
	{
		return Object.getPrototypeOf(this.#dialog) !== null && this.#dialog.destroyed !== true;
	}

	#handleClick = (): void => {
		const generation = this.#generation;
		if (!generation || !this.#isLive(generation) || this.#activation || !this.#footer)
		{
			return;
		}

		const activation: Activation = { generation, descriptor: null };
		this.#activation = activation;
		this.#setBusy(true);
		this.#takeClaim();

		const options: CompactChatCreationOptions = {
			onCreate: (chat: CreatedChat) => this.#handleCreate(activation, chat),
			onCancel: () => this.#handleCancel(activation),
		};
		if (this.#createChat)
		{
			options.createChat = this.#createChat;
		}

		const opening = new Promise<CompactChatCreationDescriptor>((resolve) => {
			resolve(openCompactChatCreation(options));
		});
		opening
			.then((descriptor) => {
				if (this.#activation === activation && this.#isLive(generation))
				{
					activation.descriptor = descriptor;
				}
				else if (!generation.alive)
				{
					this.#closeDescriptor(descriptor);
				}
			})
			.catch(() => this.#handleOpenFailure(activation));
	};

	// Takes the single outcome of the activation; false for an outcome of a finished activation or a dead generation.
	#finishActivation(activation: Activation): boolean
	{
		if (this.#activation !== activation || !this.#isLive(activation.generation))
		{
			return false;
		}

		this.#activation = null;
		this.#setBusy(false);

		return true;
	}

	#handleCreate(activation: Activation, chat: CreatedChat): void
	{
		if (!this.#finishActivation(activation))
		{
			return;
		}

		this.#releaseClaim(true);
		if (!this.#isValidChat(chat))
		{
			this.#removeAction();

			return;
		}

		this.#onCreatedChat?.({ dialogId: chat.dialogId, chatId: chat.chatId });
		const item = this.#dialog.getItem({ id: chat.dialogId, entityId: RECENT_ENTITY }) ?? this.#dialog.addItem({
			id: chat.dialogId,
			entityId: RECENT_ENTITY,
			entityType: CHAT_ENTITY_TYPE,
			customData: { id: chat.chatId },
		});
		if (item.isSelected())
		{
			item.deselect();
		}
		item.select();
	}

	#isValidChat(chat: CreatedChat): boolean
	{
		const chatId = chat?.chatId;

		return Number.isInteger(chatId) && chatId > 0 && chat.dialogId === `chat${chatId}`;
	}

	#handleCancel(activation: Activation): void
	{
		if (!this.#finishActivation(activation))
		{
			return;
		}

		this.#releaseClaim(true, true);
		if (this.#button?.isConnected)
		{
			this.#button.focus();
		}
		else
		{
			this.#dialog.focusSearch();
		}
	}

	#handleOpenFailure(activation: Activation): void
	{
		if (!this.#finishActivation(activation))
		{
			return;
		}

		this.#releaseClaim(true);
		this.#removeAction();
		this.#dialog.focusSearch();
		// eslint-disable-next-line no-console
		console.warn(UNAVAILABLE_WARNING);
	}

	#closeDescriptor(descriptor: CompactChatCreationDescriptor): void
	{
		try
		{
			descriptor.close().catch(() => {});
		}
		catch
		{
			// The end of the generation is already fixed; a failing close() does not break the cleanup.
		}
	}

	#takeClaim(): void
	{
		if (this.#claim)
		{
			// The release after the keyup of Esc is still pending: the claim is kept for the new activation.
			this.#claim.releasePending = false;

			return;
		}

		const dialog = this.#dialog;
		const frozenByOther = dialog.isFrozen();
		if (frozenByOther)
		{
			dialog.unfreeze();
		}

		this.#claim = {
			autoHide: dialog.isAutoHide(),
			hideByEsc: dialog.shouldHideByEsc(),
			frozenByOther,
			sliders: new Set(),
			escPressed: false,
			releasePending: false,
		};
		dialog.setAutoHide(false);
		dialog.setHideByEsc(false);
		// A foreign unfreeze() now returns the properties stored here: false.
		dialog.freeze();

		const emitter = this.#getTopEmitter();
		emitter?.subscribe(SLIDER_OPEN, this.#handleSliderOpen);
		emitter?.subscribe(SLIDER_CLOSE_COMPLETE, this.#handleSliderClose);
		emitter?.subscribe(SLIDER_DESTROY, this.#handleSliderClose);
		const document = this.#getDocument();
		Event.bind(document, 'keydown', this.#handleKeyDown, true);
		Event.bind(document, 'keyup', this.#handleKeyUp, true);
		Event.bind(document.defaultView ?? window, 'blur', this.#handleWindowBlur);
	}

	// An Esc pressed in the compact dialog closes it on keydown; the selector would close on the keyup of the
	// same Esc, so a release asked between them waits for the keyup.
	#releaseClaim(keepForeignFreeze: boolean, afterEsc: boolean = false): void
	{
		const claim = this.#claim;
		if (!claim)
		{
			return;
		}

		if (afterEsc && claim.escPressed && this.#generation)
		{
			claim.releasePending = true;

			return;
		}

		this.#claim = null;
		const emitter = this.#getTopEmitter();
		emitter?.unsubscribe(SLIDER_OPEN, this.#handleSliderOpen);
		emitter?.unsubscribe(SLIDER_CLOSE_COMPLETE, this.#handleSliderClose);
		emitter?.unsubscribe(SLIDER_DESTROY, this.#handleSliderClose);
		const document = this.#getDocument();
		Event.unbind(document, 'keydown', this.#handleKeyDown, true);
		Event.unbind(document, 'keyup', this.#handleKeyUp, true);
		Event.unbind(document.defaultView ?? window, 'blur', this.#handleWindowBlur);

		if (!this.#isDialogAlive())
		{
			return;
		}

		const dialog = this.#dialog;
		dialog.unfreeze();
		dialog.setAutoHide(claim.autoHide);
		dialog.setHideByEsc(claim.hideByEsc);
		const frozenByOther = claim.frozenByOther || claim.sliders.size > 0;
		if (keepForeignFreeze && frozenByOther)
		{
			dialog.freeze();
		}
	}

	#releasePendingClaim(claim: Claim): void
	{
		if (this.#claim === claim && claim.releasePending)
		{
			this.#releaseClaim(true);
		}
	}

	#handleKeyDown = (event: KeyboardEvent): void => {
		if (this.#claim && event.key === 'Escape')
		{
			this.#claim.escPressed = true;
		}
	};

	#handleKeyUp = (event: KeyboardEvent): void => {
		const claim = this.#claim;
		if (!claim || event.key !== 'Escape')
		{
			return;
		}

		claim.escPressed = false;
		if (claim.releasePending)
		{
			// After the keyup listeners of the popup have seen the selector still closed for Esc.
			setTimeout(() => this.#releasePendingClaim(claim), 0);
		}
	};

	#handleWindowBlur = (): void => {
		const claim = this.#claim;
		if (claim)
		{
			claim.escPressed = false;
			this.#releasePendingClaim(claim);
		}
	};

	#handleSliderOpen = (event: BaseEvent): void => {
		const slider = this.#getSlider(event);
		if (this.#claim && slider && !this.#isDialogInSlider(slider))
		{
			this.#claim.sliders.add(slider);
		}
	};

	// SliderIntegration of the selector unfreezes it in a setTimeout(0) after the last slider is closed;
	// the claim is repaired in a timer set after that one.
	#handleSliderClose = (event: BaseEvent): void => {
		const claim = this.#claim;
		if (!claim)
		{
			return;
		}

		const slider = this.#getSlider(event);
		if (slider)
		{
			claim.sliders.delete(slider);
		}

		const topWindow = this.#getTopWindow();
		queueMicrotask(() => {
			topWindow.setTimeout(() => this.#repairClaim(claim), 0);
		});
	};

	#repairClaim(claim: Claim): void
	{
		const generation = this.#generation;
		if (this.#claim !== claim || !generation || !this.#isLive(generation) || this.#dialog.isFrozen())
		{
			return;
		}

		// The freeze of the other owner is gone; the properties are still false.
		this.#claim.frozenByOther = false;
		this.#dialog.freeze();
	}

	#getSlider(event: BaseEvent): SidePanelSlider | null
	{
		const [sliderEvent] = (event?.getData?.() ?? []) as Array<{ getSlider?: () => SidePanelSlider }>;

		return sliderEvent?.getSlider?.() ?? null;
	}

	#isDialogInSlider(slider: SidePanelSlider): boolean
	{
		const container = this.#dialog.getContainer();
		const frameWindow = slider.getFrameWindow?.();
		if (frameWindow)
		{
			return frameWindow.document.contains(container);
		}

		return Boolean(slider.getContainer?.()?.contains(container));
	}

	#getTopWindow(): WindowWithBX
	{
		return (window.top ?? window) as WindowWithBX;
	}

	#getTopEmitter(): EventEmitterLike | null
	{
		return this.#getTopWindow().BX?.Event?.EventEmitter ?? null;
	}

	#getDocument(): Document
	{
		return this.#dialog.getContainer().ownerDocument;
	}

	#showAction(): void
	{
		const dialog = this.#dialog;
		if (!dialog.isOpen() || dialog.getFooter() !== null)
		{
			return;
		}

		this.#button ??= this.#renderButton();
		this.#footer = dialog.setFooter(this.#button);
	}

	#removeAction(): void
	{
		const footer = this.#footer;
		this.#footer = null;
		if (footer && this.#isDialogAlive() && this.#dialog.getFooter() === footer)
		{
			this.#dialog.setFooter(null);
		}
	}

	#renderButton(): HTMLButtonElement
	{
		const button = Tag.render`
			<button
				type="button"
				class="ui-selector-footer-link ui-selector-footer-link-add"
				data-testid="${ACTION_TEST_ID}"
			>${Text.encode(Loc.getMessage(ACTION_PHRASE) ?? '')}</button>
		` as HTMLButtonElement;
		Event.bind(button, 'click', this.#handleClick);

		return button;
	}

	#setBusy(busy: boolean): void
	{
		if (!this.#button)
		{
			return;
		}

		if (busy)
		{
			this.#button.setAttribute('aria-busy', 'true');
			this.#button.setAttribute('aria-disabled', 'true');
		}
		else
		{
			this.#button.removeAttribute('aria-busy');
			this.#button.removeAttribute('aria-disabled');
		}
	}
}

/**
 * Adds the action "Create a new chat" to a ready ui.entity-selector Dialog with the entity im-recent-v2:
 * `attachChatCreation(dialog, { allowCreateChat: true })`. On every showing it asks the compact chat creation of
 * disk whether the person may create a group chat and puts the action into a free footer only when it is available.
 * A created chat is selected as an ordinary Item: entityId `im-recent-v2`, entityType `im-chat`, id = dialogId,
 * customData.id = chatId; its title and avatar are not loaded. `onCreatedChat` of the consumer is called with the
 * chat right before that selection.
 *
 * Without the strict opt-in or for anything but a Dialog it returns null and changes nothing.
 */
export function attachChatCreation(
	dialog: Dialog,
	options?: ChatSelectorCreateChatOptions,
): ChatSelectorCreateChatAttachment | null
{
	if (options?.allowCreateChat !== true || !(dialog instanceof Dialog))
	{
		return null;
	}

	return new ChatSelectorCreateChat(dialog, options);
}

import { Dom, Loc, Tag, Text, Type } from 'main.core';
import { AccessibilitySettings, FocusTrap } from 'ui.a11y';
import { AirButtonStyle, Button, ButtonSize } from 'ui.buttons';
import { Center, type Manager } from 'ui.notification';
import { Dialog } from 'ui.system.dialog';
import { BitrixVue, type VueCreateAppResult } from 'ui.vue3';
import { locMixin } from 'ui.vue3.mixins.loc-mixin';
import { createPinia, type Pinia, setActivePinia } from 'ui.vue3.pinia';

import { Api } from 'sign.v2.api';

import { HandOutPopup } from './components/hand-out-popup';
import { DOCUMENT_ENTITY_ID, RECIPIENT_SIGNERS_LIST_ENTITY_ID } from './const';
import { type HandOutStore, useHandOutStore } from './store';

import './style.css';

/**
 * The volume is asked for after the field settles and not on every chip of the selector: choosing a set
 * adds its chip in one go, but a hand of people arrives one entity at a time, and behind every answer
 * the server expands each chosen department into the employees standing in it. The delay is the usual
 * one for an action that costs a server round trip rather than a local filter - long enough to let a
 * person finish picking, short enough to keep the counter feeling immediate.
 */
const VOLUME_DELAY = 400;

export type HandOutOptions = {
	signersListId?: number | null,
	templateIds?: number[] | null,
};

/**
 * The popup of the hand-out (TPL-02) - the single entry point of the feature for the grids that open it.
 *
 * The answer is the operation that was started, or nothing when the popup was closed without starting
 * one. A refusal of the start never reaches the caller: it is answered inside the popup, so the grid
 * that opened it has nothing to handle.
 */
export function openHandOutPopup(options: HandOutOptions = {}): Promise<number | null>
{
	return new HandOutDialog(options).open();
}

class HandOutDialog
{
	#options: HandOutOptions;
	#api: Api = new Api();
	#pinia: Pinia = createPinia();
	#app: VueCreateAppResult | null = null;
	#dialog: Dialog | null = null;
	#content: HTMLElement | null = null;
	#focusTrap: FocusTrap | null = null;
	#submitButton: Button | null = null;
	#submitHintId: string = `sign-b2e-hand-out-submit-hint-${Text.getRandom()}`;
	#unsubscribeStore: (() => void) | null = null;
	#resolve: ((operationId: number | null) => void) | null = null;
	#operationId: number | null = null;
	#volumeSignature: string = '';
	#volumeTimeout: ReturnType<typeof setTimeout> | null = null;
	#volumeInFlight: boolean = false;

	constructor(options: HandOutOptions)
	{
		this.#options = options;
	}

	open(): Promise<number | null>
	{
		return new Promise((resolve: (operationId: number | null) => void) => {
			this.#resolve = resolve;
			this.#prefill();
			this.#dialog = new Dialog({
				title: Loc.getMessage('SIGN_B2E_HAND_OUT_TITLE') ?? '',
				subtitle: Loc.getMessage('SIGN_B2E_HAND_OUT_DESCRIPTION') ?? '',
				content: this.#mountContent(),
				hasOverlay: true,
				leftButtons: [this.#createSubmitButton(), this.#createCancelButton()],
			});
			this.#dialog.subscribe('onAfterShow', () => this.#nameAndTrapDialog());
			this.#dialog.subscribe('onAfterHide', () => this.#destroy());
			this.#subscribeStore();
			this.#dialog.show();
		});
	}

	/**
	 * The side the popup was opened from. Only identifiers arrive here - the names of the chips are read
	 * by the selector of the field from its own source.
	 */
	#prefill(): void
	{
		const store = this.#getStore();
		const signersListId = this.#options.signersListId ?? 0;
		const templateIds = this.#options.templateIds ?? [];

		if (signersListId > 0)
		{
			store.setPreselectedRecipients([[RECIPIENT_SIGNERS_LIST_ENTITY_ID, signersListId]]);
		}

		store.setPreselectedDocuments(
			templateIds.map((templateId: number) => [DOCUMENT_ENTITY_ID, templateId]),
		);
	}

	#mountContent(): HTMLElement
	{
		const content: HTMLElement = Tag.render`<div class="sign-b2e-hand-out --ui-context-content-light"></div>`;
		this.#content = content;

		this.#app = BitrixVue.createApp(HandOutPopup, { submitHintId: this.#submitHintId });
		this.#app.use(this.#pinia);
		this.#app.mixin(locMixin);
		this.#app.mount(content);

		return content;
	}

	/**
	 * The dialog of the design system builds its window on main.popup, but passes it neither a name nor a
	 * focus trap and keeps the window to itself. The window is found through the content it was given, and
	 * only what a modal dialog cannot do without is put on it from here; the rest waits for the owner of
	 * the component.
	 */
	#nameAndTrapDialog(): void
	{
		const dialogWindow = this.#content?.closest<HTMLElement>('[role="dialog"]') ?? null;
		if (dialogWindow === null)
		{
			return;
		}

		Dom.attr(dialogWindow, 'aria-label', Loc.getMessage('SIGN_B2E_HAND_OUT_TITLE') ?? '');

		// where the portal allows it, main.popup traps the focus itself and a second trap would only repeat it
		if (AccessibilitySettings.useFocusTrapInDialogs())
		{
			return;
		}

		this.#focusTrap = new FocusTrap(dialogWindow, {
			initialFocus: 'first-tabbable',
			restoreFocus: true,
			// a selector of a field opens its own window outside this one, and isolation would shut it out
			isolateOutside: false,
		});
		this.#focusTrap.activate();
	}

	#createSubmitButton(): Button
	{
		this.#submitButton = createFooterButton({
			text: Loc.getMessage('SIGN_B2E_HAND_OUT_SUBMIT') ?? '',
			style: AirButtonStyle.FILLED,
			testid: 'sign-b2e-hand-out-submit',
			onPress: (): void => {
				void this.#run();
			},
		});
		this.#submitButton.setProps({ 'aria-describedby': this.#submitHintId });

		return this.#submitButton;
	}

	#createCancelButton(): Button
	{
		return createFooterButton({
			text: Loc.getMessage('SIGN_B2E_HAND_OUT_CANCEL') ?? '',
			style: AirButtonStyle.PLAIN,
			testid: 'sign-b2e-hand-out-cancel',
			onPress: (): void => this.#dialog?.hide(),
		});
	}

	/**
	 * The popup closes on the answer of the start and does not wait for the copies to be built: the queue
	 * builds them afterwards and tells the officer when they are ready (AC-010).
	 */
	async #run(): Promise<void>
	{
		const store = this.#getStore();
		if (!store.canRun)
		{
			return;
		}

		store.setErrorMessage(null);
		store.setRunning(true);

		try
		{
			const { operationId } = await this.#api.handOut.run(
				store.recipientEntities,
				store.templateIds,
				store.deliveryMethods,
			);
			this.#operationId = operationId;
			this.#dialog?.hide();
			notifyStarted();
		}
		catch (exception)
		{
			store.setRunning(false);
			store.setErrorMessage(readRefusalMessage(exception));
		}
	}

	#subscribeStore(): void
	{
		this.#unsubscribeStore = this.#getStore().$subscribe(() => this.#syncFromStore());
		this.#syncFromStore();
	}

	/**
	 * The buttons of the dialog live outside the application, so the state they show is taken off the same
	 * store the fields write into. The volume is refreshed from here for the same reason: the composition
	 * of both fields is known in one place only.
	 */
	#syncFromStore(): void
	{
		const store = this.#getStore();

		this.#showStartState(store);
		this.#scheduleVolumeRefresh(store);
	}

	/**
	 * The start takes as long as the server answers, and the button is the only place the wait is seen.
	 * Waiting and unavailable share one state slot of the button, so the two are set apart and not over
	 * each other.
	 */
	#showStartState(store: HandOutStore): void
	{
		if (store.running)
		{
			this.#submitButton?.setWaiting(true);

			return;
		}

		this.#submitButton?.setWaiting(false);
		this.#submitButton?.setDisabled(!store.canRun);
	}

	#scheduleVolumeRefresh(store: HandOutStore): void
	{
		const signature = JSON.stringify([
			store.recipientEntities,
			store.templateIds,
			store.deliveryMethods,
		]);
		if (signature === this.#volumeSignature)
		{
			return;
		}

		this.#volumeSignature = signature;
		this.#clearVolumeTimeout();

		if (
			store.recipientEntities.length === 0
			|| store.templateIds.length === 0
			|| store.deliveryMethods.length === 0
		)
		{
			store.dropVolume();

			return;
		}

		store.dropVolume();
		store.setVolumePending(true);
		this.#volumeTimeout = setTimeout(() => {
			this.#volumeTimeout = null;
			void this.#refreshVolume(signature);
		}, VOLUME_DELAY);
	}

	/**
	 * One request at a time. The composition of the fields changes several times while an answer
	 * travels, and the server expands every chosen department into its employees for each of them -
	 * a request already on its way is not stopped by dropping its answer, so a superseded composition
	 * is not asked about at all. Whatever the fields hold when the answer arrives is asked about then.
	 */
	async #refreshVolume(signature: string): Promise<void>
	{
		if (this.#volumeInFlight)
		{
			return;
		}

		const store = this.#getStore();
		this.#volumeInFlight = true;

		try
		{
			const volume = await this.#api.handOut.previewVolume(
				store.recipientEntities,
				store.templateIds,
				store.deliveryMethods,
			);
			if (signature === this.#volumeSignature)
			{
				store.setVolume(volume);
			}
		}
		catch
		{
			// the fields changed while the answer travelled - the composition it counted no longer exists
			if (signature === this.#volumeSignature)
			{
				store.dropVolume();
			}
		}
		finally
		{
			this.#volumeInFlight = false;
		}

		this.#refreshOutdatedVolume(signature);
	}

	/**
	 * The composition the answer was counted for is not the one on the screen any more, and the change
	 * that made it so found the request busy. A closed popup asks for nothing.
	 */
	#refreshOutdatedVolume(answeredSignature: string): void
	{
		if (this.#app === null || answeredSignature === this.#volumeSignature)
		{
			return;
		}

		const store = this.#getStore();
		if (
			store.recipientEntities.length === 0
			|| store.templateIds.length === 0
			|| store.deliveryMethods.length === 0
		)
		{
			return;
		}

		store.setVolumePending(true);
		void this.#refreshVolume(this.#volumeSignature);
	}

	#clearVolumeTimeout(): void
	{
		if (this.#volumeTimeout !== null)
		{
			clearTimeout(this.#volumeTimeout);
			this.#volumeTimeout = null;
		}
	}

	#destroy(): void
	{
		this.#clearVolumeTimeout();
		this.#unsubscribeStore?.();
		this.#unsubscribeStore = null;
		// the trap gives the focus back to whatever the popup was opened from
		this.#focusTrap?.destroy();
		this.#focusTrap = null;
		this.#app?.unmount();
		this.#app = null;
		this.#content = null;
		this.#submitButton = null;
		this.#resolve?.(this.#operationId);
		this.#resolve = null;
	}

	/**
	 * The state belongs to this popup alone: its own pinia is made active before every read outside the
	 * application, so a second open popup never answers for this one.
	 */
	#getStore(): HandOutStore
	{
		setActivePinia(this.#pinia);

		return useHandOutStore();
	}
}

type FooterButtonOptions = {
	text: string,
	style: string,
	testid: string,
	onPress: () => void,
};

function createFooterButton(options: FooterButtonOptions): Button
{
	return new Button({
		useAirDesign: true,
		size: ButtonSize.LARGE,
		// the options of a button ask for the icon of its collapsed state; a button of a footer never collapses
		collapsedIcon: '',
		text: options.text,
		style: options.style,
		dataset: { testid: options.testid },
		onclick: () => {
			options.onPress();

			return {};
		},
	});
}

/**
 * The start is answered before a single copy exists - the queue builds them afterwards - so the balloon
 * promises the sending and not the documents themselves (AC-010).
 *
 * The popup is opened over screens that live inside a slider, and a balloon of the window under it would
 * be covered by the slider: the top window is the one the portal shows all its balloons in, and this one
 * goes there too. A window without the extension of the notifications keeps its own.
 */
function notifyStarted(): void
{
	const topWindow = window.top as (Window & { BX?: { UI?: { Notification?: { Center?: Manager } } } }) | null;
	const center = topWindow?.BX?.UI?.Notification?.Center ?? Center;

	center.notify({ content: Loc.getMessage('SIGN_B2E_HAND_OUT_STARTED') ?? '' });
}

/**
 * The text of a refusal as the server wrote it. The transport has already shown it, and no text of our
 * own is put in its place: a refusal without a message stays without one.
 */
function readRefusalMessage(exception: unknown): string | null
{
	const errors = (exception as { errors?: Array<{ message?: string }> })?.errors ?? [];
	const message = errors.find((error: { message?: string }) => Type.isStringFilled(error?.message));

	return message?.message ?? null;
}

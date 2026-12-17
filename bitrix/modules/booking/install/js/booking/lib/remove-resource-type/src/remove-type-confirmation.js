import { Loc, Tag } from 'main.core';
import { CloseIconSize } from 'main.popup';
import { MessageBox, MessageBoxButtons } from 'ui.dialogs.messagebox';
import { BitrixVue } from 'ui.vue3';

import { RemoveTypeDialog } from './remove-type-dialog';

export type Confirmation = {
	confirmed: boolean,
	targetTypeId: number | null,
};

// What the server answered to the previous confirmation: the dialog redraws itself from it
// instead of closing and opening another one over the user (ERR-005, ERR-007).
export type ServerAnswer = {
	errorPhrase?: string,
	isTargetDeleted?: boolean,
};

export class RemoveTypeConfirmation
{
	constructor(resourceType: Object, adsTypes: Object[])
	{
		this.typeId = Number(resourceType.id);
		this.answer = null;
		this.request = null;
		this.unwatchConfirm = null;

		this.container = Tag.render`<div class="booking--remove-type-body"></div>`;
		this.application = BitrixVue.createApp(
			{
				name: 'RemoveTypeDialogBody',
				components: { RemoveTypeDialog },
				props: {
					confirmHandler: {
						type: Function,
						required: true,
					},
					cancelHandler: {
						type: Function,
						required: true,
					},
				},
				data: (): Object => ({ resourceType, adsTypes, errorPhrase: '' }),
				template: `
					<RemoveTypeDialog
						ref="dialog"
						:resourceType="resourceType"
						:adsTypes="adsTypes"
						:errorPhrase="errorPhrase"
						@confirm="confirmHandler"
						@cancel="cancelHandler"
					/>
				`,
			},
			{
				confirmHandler: (targetTypeId: number | null): void => this.#answerWith(true, targetTypeId),
				cancelHandler: (): void => this.#answerWith(false, null),
			},
		);
		this.body = this.application.mount(this.container);
		this.box = this.#createBox();

		// The confirmation button is out of reach until a type for the transfer is chosen. The
		// watcher is stopped when the body is taken apart: otherwise it keeps running over a
		// reference that is no longer there.
		this.unwatchConfirm = this.body.$watch(
			(): boolean => this.#canConfirm(),
			(): void => this.#syncConfirmButton(),
			{ immediate: true },
		);

		this.box.show();
	}

	ask(resourceType: Object, { errorPhrase = '', isTargetDeleted = false }: ServerAnswer = {}): Promise<Confirmation>
	{
		this.body.resourceType = resourceType;
		this.body.errorPhrase = errorPhrase;

		// The mark of the target belongs to the body of the dialog: it is put on anew after every
		// refusal, and the very next choice of a type takes it off.
		if (isTargetDeleted)
		{
			this.#dialog()?.markTargetDeleted();
		}

		// The server can answer with a counter of its own, and the body of the dialog is redrawn
		// from it: the transfer field comes or goes, and the title goes with it (ERR-005).
		void this.body.$nextTick((): void => this.#syncTitle());

		// The request the confirmation button waits for is over: its answer is the redraw itself.
		this.#settleRequest(false);

		// The box lets a rejected request out of the waiting state, and the body of the dialog can
		// have changed since: the button gets its state back after the redraw has settled.
		void this.body.$nextTick((): void => this.#syncConfirmButton());

		return new Promise((resolve: (confirmation: Confirmation) => void) => {
			this.answer = resolve;
		});
	}

	close(): void
	{
		// The confirmation button holds a promise of the box: resolving it is what takes the
		// waiting off the button and closes the dialog.
		if (this.request !== null)
		{
			this.#settleRequest(true);

			return;
		}

		this.box.close();
	}

	#createBox(): MessageBox
	{
		return MessageBox.create({
			title: this.#title(),
			message: this.container,
			yesCaption: Loc.getMessage('BRCW_TYPE_REMOVE_YES'),
			modal: true,
			buttons: MessageBoxButtons.YES_CANCEL,
			useAirDesign: true,
			popupOptions: {
				id: `booking-resource-type-remove-confirm-${this.typeId}`,
				closeByEsc: true,
				closeIcon: true,
				closeIconSize: CloseIconSize.LARGE,
				events: {
					onPopupClose: (): void => this.#destroy(),
				},
			},
			// The button waits for the removal instead of closing the dialog: a failure has to land
			// in front of the user, and only a success takes the dialog away.
			onYes: (): boolean | Promise<void> => {
				const dialog = this.#dialog();
				if (dialog === null || !dialog.canConfirm)
				{
					return false;
				}

				return new Promise((resolve: () => void, reject: () => void) => {
					this.request = { resolve, reject };
					dialog.confirm();
				});
			},
			onCancel: (): void => {
				this.box.close();
			},
		});
	}

	// The body lives as long as the dialog does, so every read of it goes through here: the
	// reference is already gone while the popup is being taken apart.
	#dialog(): Object | null
	{
		return this.body?.$refs?.dialog ?? null;
	}

	#canConfirm(): boolean
	{
		return this.#dialog()?.canConfirm === true;
	}

	#title(): string
	{
		return this.#dialog()?.needsTarget === true
			? Loc.getMessage('BRCW_TYPE_REMOVE_TARGET_TITLE')
			: Loc.getMessage('BRCW_TYPE_REMOVE_TITLE')
		;
	}

	#syncTitle(): void
	{
		this.box.setTitle(this.#title());
	}

	#syncConfirmButton(): void
	{
		this.box.getYesButton().setDisabled(!this.#canConfirm());
	}

	#answerWith(confirmed: boolean, targetTypeId: number | null): void
	{
		const answer = this.answer;
		this.answer = null;

		answer?.({ confirmed, targetTypeId });
	}

	#settleRequest(isDone: boolean): void
	{
		const request = this.request;
		this.request = null;

		if (isDone)
		{
			request?.resolve();

			return;
		}

		request?.reject();
	}

	#destroy(): void
	{
		this.#settleRequest(true);
		this.#answerWith(false, null);

		this.unwatchConfirm?.();
		this.unwatchConfirm = null;

		this.application.unmount();
	}
}

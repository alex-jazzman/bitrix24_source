import { Dom, Tag, Text } from 'main.core';
import {
	AirButtonStyle,
	Button,
	ButtonIcon,
	ButtonSize,
	type BaseButton,
} from 'ui.buttons';
import { MessageBox } from 'ui.dialogs.messagebox';

import { UsagesBlock, type UsagesData } from './usages-block';

export type DeleteConfirmationPopupOptions = {
	title: string;
	message: string;
	confirmButtonText: string;
	cancelButtonText: string;
	onConfirm: () => Promise<void>;
	usages?: () => Promise<UsagesData>;
	onUsagesFolderClick?: (folderId: number) => void;
};

export class DeleteConfirmationPopup
{
	/** Client-side bound so a hanging getUsages cannot keep confirm asleep forever. */
	static #USAGES_TIMEOUT_MS = 5000;

	#options: DeleteConfirmationPopupOptions;
	#messageBox: MessageBox | null = null;
	#confirmButton: Button | null = null;
	#content: HTMLElement | null = null;

	constructor(options: DeleteConfirmationPopupOptions)
	{
		this.#options = options;
	}

	static #noUsages: UsagesData = {
		folder: null,
		places: [],
		placesComplete: false,
		placesChecked: false,
	};

	show(): void
	{
		const load = this.#options.usages;

		// create() instead of show(): the instance is what gives access to the popup window, and
		// without it the content replaced after opening cannot ask for a new position.
		this.#messageBox = MessageBox.create({
			title: this.#options.title,
			message: this.#renderContent(load ? null : DeleteConfirmationPopup.#noUsages),
			modal: true,
			buttons: [
				this.#createConfirmButton(Boolean(load)),
				new Button({
					useAirDesign: true,
					style: AirButtonStyle.PLAIN,
					size: ButtonSize.LARGE,
					collapsedIcon: ButtonIcon.CANCEL,
					text: this.#options.cancelButtonText,
					dataset: {
						testid: 'sign-folder-delete-confirmation-cancel-button',
					},
					onclick: (baseButton: BaseButton) => {
						(baseButton as Button).getContext().close();

						return true;
					},
				}),
			],
		});

		this.#messageBox.show();

		if (load)
		{
			void this.#loadUsages(load);
		}
	}

	#createConfirmButton(waitsForUsages: boolean): Button
	{
		// the deletion is confirmed only when the popup tells what is going to be lost, so the button
		// is asleep while the check runs - and wakes up on any outcome of it, failure included
		const button = new Button({
			useAirDesign: true,
			style: AirButtonStyle.FILLED_ALERT,
			size: ButtonSize.LARGE,
			collapsedIcon: ButtonIcon.REMOVE,
			text: this.#options.confirmButtonText,
			dataset: {
				testid: 'sign-folder-delete-confirmation-confirm-button',
			},
			onclick: async (baseButton: BaseButton) => {
				const clicked = baseButton as Button;
				clicked.setWaiting(true);
				try
				{
					await this.#options.onConfirm();
					clicked.getContext().close();
				}
				catch
				{
					clicked.setWaiting(false);
				}
			},
		});
		if (waitsForUsages)
		{
			// the button falls asleep only after it is built: the disabled option of the constructor is
			// applied before Button resets its own state, so the state stays untracked and setDisabled(false)
			// has nothing to take the ui-btn-disabled class off by
			button.setDisabled(true);
		}
		this.#confirmButton = button;

		return button;
	}

	async #loadUsages(load: () => Promise<UsagesData>): Promise<void>
	{
		let timedOut = false;
		const timeoutId = setTimeout(() => {
			timedOut = true;
			// the informational check must not gate deletion: unlock confirm and show the failure note
			this.#applyUsagesResult(null);
		}, DeleteConfirmationPopup.#USAGES_TIMEOUT_MS);

		let data: UsagesData | null = null;
		try
		{
			data = await load();
		}
		catch
		{
			data = null;
		}
		finally
		{
			clearTimeout(timeoutId);
		}

		if (timedOut)
		{
			return;
		}

		this.#applyUsagesResult(data);
	}

	#applyUsagesResult(data: UsagesData | null): void
	{
		// a failed or timed-out check must not keep the template undeletable; placesAttempted marks
		// that the check ran so the failure note is not shown for deletes that never asked for usages
		this.#fillContent(
			data === null
				? { ...DeleteConfirmationPopup.#noUsages, placesAttempted: true }
				: { ...data, placesAttempted: true },
		);
		this.#confirmButton?.setDisabled(false);
		this.#adjustPopupPosition();
	}

	#adjustPopupPosition(): void
	{
		// the answer may arrive after the user has already closed the popup, and MessageBox destroys
		// its window on close - there is nothing left to reposition then
		const popupWindow = this.#messageBox?.getPopupWindow();
		if (popupWindow && !popupWindow.isDestroyed())
		{
			popupWindow.adjustPosition();
		}
	}

	#renderContent(data: UsagesData | null): HTMLElement
	{
		const content = Tag.render<HTMLDivElement>`
			<div
				class="sign-folder-delete-confirmation__message"
				data-test-id="sign-folder-delete-confirmation"
			></div>
		`;
		this.#content = content;
		if (data === null)
		{
			// the places search is the expensive part: the section itself carries the loader while
			// the request runs, so the confirm button stays asleep until the answer arrives
			this.#fillContent({
				...DeleteConfirmationPopup.#noUsages,
				placesPending: true,
			});
		}
		else
		{
			this.#fillContent(data);
		}

		return content;
	}

	#fillContent(data: UsagesData): void
	{
		if (this.#content === null)
		{
			return;
		}

		Dom.clean(this.#content);
		// container busy follows the places search, not the inner loader alone — fillContent used to
		// clear aria-busy synchronously while usages() was still pending
		Dom.attr(this.#content, 'aria-busy', data.placesPending ? 'true' : 'false');
		Dom.append(Tag.render`<span>${Text.encode(this.#options.message)}</span>`, this.#content);

		const usagesBlock = new UsagesBlock({
			data,
			onFolderClick: (folderId: number) => {
				this.#options.onUsagesFolderClick?.(folderId);
			},
		}).render();
		if (usagesBlock !== null)
		{
			Dom.append(usagesBlock, this.#content);
		}
	}
}

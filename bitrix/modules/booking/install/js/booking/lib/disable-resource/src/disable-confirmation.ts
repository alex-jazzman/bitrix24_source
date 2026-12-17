import { Dom, Loc, Text } from 'main.core';
import { CloseIconSize } from 'main.popup';
import { AirButtonStyle, Button, ButtonColor, ButtonSize } from 'ui.buttons';
import { MessageBox, MessageBoxButtons } from 'ui.dialogs.messagebox';

import { ReplacementResourceList } from './replacement-resource-list';

import './disable-confirmation.css';

export enum BookingsResolution {
	Transfer = 'transfer',
	Manual = 'manual',
	Delete = 'delete',
}

export type ResolutionResult = {
	resolution: BookingsResolution | null,
	replacementResourceId: number | null,
};

const resolutionBoxClass = 'booking-resource-disable-confirm-move';
const remainderBoxClass = 'booking-resource-disable-remainder';
const backButtonTestId = 'booking-resource-disable-replacement-back';

function getBoxContainer(box: MessageBox): HTMLElement | null
{
	return box.getPopupWindow?.()?.getPopupContainer?.() ?? null;
}

function markBox(box: MessageBox, testId: string, buttonTestIds: string[]): void
{
	Dom.attr(getBoxContainer(box), 'data-testid', testId);

	box.getButtons?.().forEach((button, index: number) => {
		const node = button.getContainer?.();

		if (node && buttonTestIds[index])
		{
			Dom.attr(node, 'data-testid', buttonTestIds[index]);
		}
	});
}

type ResolutionAnswer = {
	text: string,
	isMain: boolean,
	resolution: BookingsResolution | null,
	testId: string,
	opensReplacement?: boolean,
};

type ReplacementOptions = {
	resourceId: number,
	timeZone: string,
};

type ResolutionBoxOptions = {
	popupId: string,
	title: string,
	message: string,
	boxClass?: string,
	testId: string,
	answers: ResolutionAnswer[],
	defaultResolution?: BookingsResolution | null,
	// Set by the windows whose answer opens the choice of a replacement.
	replacement?: ReplacementOptions,
};

type BoxStep = {
	title: string,
	message: string | HTMLElement,
	buttons: Button[],
	buttonTestIds: string[],
	focus: () => void,
};

// `ui.dialogs.messagebox` builds at most two buttons of its own, so they are listed one by one here.
class ResolutionBox
{
	#options: ResolutionBoxOptions;
	#messageBox: MessageBox | null = null;
	#replacementList: ReplacementResourceList | null = null;
	#resolve: ((answer: ResolutionResult) => void) | null = null;
	#answer: ResolutionResult;
	#isOpen: boolean = false;

	static ask(options: ResolutionBoxOptions): Promise<ResolutionResult>
	{
		return new this(options).#ask();
	}

	constructor(options: ResolutionBoxOptions)
	{
		this.#options = options;
		this.#answer = {
			resolution: options.defaultResolution ?? null,
			replacementResourceId: null,
		};
	}

	#ask(): Promise<ResolutionResult>
	{
		this.#messageBox = MessageBox.create({
			title: this.#options.title,
			message: this.#options.message,
			buttons: MessageBoxButtons.NONE,
			popupOptions: {
				id: this.#options.popupId,
				closeByEsc: true,
				closeIcon: true,
				closeIconSize: CloseIconSize.LARGE,
				events: {
					// The popup emits its close event before `close()` returns, so the answer is recorded first.
					onPopupClose: this.#finish,
				},
			},
			useAirDesign: true,
		});

		this.#messageBox.show();

		// `popupOptions.className` would replace the classes the message box builds itself, air design among them.
		Dom.addClass(getBoxContainer(this.#messageBox), this.#options.boxClass as string);

		this.#showStep(this.#resolutionStep());
		this.#isOpen = true;

		return new Promise((resolve) => {
			this.#resolve = resolve;
		});
	}

	#showStep(step: BoxStep): void
	{
		this.#messageBox!.setTitle(step.title);
		this.#messageBox!.setMessage(step.message);
		this.#messageBox!.setButtons(step.buttons);

		markBox(this.#messageBox!, this.#options.testId, step.buttonTestIds);

		// The window keeps the label of its first title, so every swap has to put the current one on again.
		Dom.attr(getBoxContainer(this.#messageBox!), 'aria-label', step.title);

		if (this.#isOpen)
		{
			step.focus();
		}
	}

	#resolutionStep(): BoxStep
	{
		const buttons = this.#options.answers.map(
			(answer: ResolutionAnswer) => this.#createAnswerButton(answer),
		);

		return {
			title: this.#options.title,
			message: this.#options.message,
			buttons,
			buttonTestIds: this.#options.answers.map((answer: ResolutionAnswer) => answer.testId),
			focus: () => buttons[0]?.getContainer()?.focus(),
		};
	}

	#replacementStep(): BoxStep
	{
		const list = this.#getReplacementList();

		return {
			title: Loc.getMessage('BOOKING_RESOURCE_DISABLE_REPLACEMENT_TITLE') as string,
			message: list.render(),
			buttons: [this.#createBackButton()],
			buttonTestIds: [backButtonTestId],
			focus: () => list.focus(),
		};
	}

	#getReplacementList(): ReplacementResourceList
	{
		this.#replacementList ??= new ReplacementResourceList({
			resourceId: this.#options.replacement!.resourceId,
			timeZone: this.#options.replacement!.timeZone,
			onSelect: this.#onReplacementSelect,
		});

		return this.#replacementList;
	}

	#onReplacementSelect = (replacementResourceId: number): void => {
		this.#answer = { resolution: BookingsResolution.Transfer, replacementResourceId };
		this.#messageBox!.close();
	};

	#createAnswerButton(answer: ResolutionAnswer): Button
	{
		return this.#createButton(answer.text, answer.isMain, () => {
			if (answer.opensReplacement === true)
			{
				this.#showStep(this.#replacementStep());

				return;
			}

			this.#answer = { resolution: answer.resolution, replacementResourceId: null };
			this.#messageBox!.close();
		});
	}

	#createBackButton(): Button
	{
		return this.#createButton(
			Loc.getMessage('BOOKING_RESOURCE_DISABLE_REPLACEMENT_BACK') as string,
			false,
			() => this.#showStep(this.#resolutionStep()),
		);
	}

	#createButton(text: string, isMain: boolean, onclick: () => void): Button
	{
		return new Button({
			text,
			// @ts-expect-error ui.buttons types the handler as returning a value; this one answers nothing
			onclick,
			size: ButtonSize.MEDIUM,
			color: isMain ? ButtonColor.PRIMARY : ButtonColor.LIGHT_BORDER,
			style: isMain ? AirButtonStyle.FILLED : AirButtonStyle.OUTLINE,
			useAirDesign: true,
			wide: true,
		});
	}

	#finish = (): void => {
		const resolve = this.#resolve;
		if (resolve === null)
		{
			return;
		}

		this.#resolve = null;
		this.#replacementList?.destroy();
		this.#replacementList = null;

		resolve(this.#answer);
	};
}

export class DisableConfirmation
{
	static confirmMoveBookings(resourceId: number, message: string, timeZone: string): Promise<ResolutionResult>
	{
		return ResolutionBox.ask({
			popupId: `booking-resource-disable-confirm-move-${resourceId}`,
			title: Loc.getMessage('BOOKING_RESOURCE_DISABLE_CONFIRM_MOVE_TITLE') as string,
			message,
			boxClass: resolutionBoxClass,
			testId: 'booking-resource-disable-move-dialog',
			replacement: { resourceId, timeZone },
			answers: [
				{
					text: Loc.getMessage('BOOKING_RESOURCE_DISABLE_CONFIRM_MOVE_TRANSFER') as string,
					isMain: true,
					resolution: BookingsResolution.Transfer,
					opensReplacement: true,
					testId: 'booking-resource-disable-move-transfer',
				},
				{
					text: Loc.getMessage('BOOKING_RESOURCE_DISABLE_CONFIRM_MOVE_YES') as string,
					isMain: false,
					resolution: BookingsResolution.Manual,
					testId: 'booking-resource-disable-move-yes',
				},
				{
					text: Loc.getMessage('BOOKING_RESOURCE_DISABLE_CONFIRM_MOVE_NO') as string,
					isMain: false,
					resolution: BookingsResolution.Delete,
					testId: 'booking-resource-disable-move-no',
				},
			],
		});
	}

	static confirmRemainder(resourceId: number): Promise<ResolutionResult>
	{
		return ResolutionBox.ask({
			popupId: `booking-resource-disable-remainder-${resourceId}`,
			title: Loc.getMessage('BOOKING_RESOURCE_DISABLE_REMAINDER_TITLE') as string,
			message: Loc.getMessage('BOOKING_RESOURCE_DISABLE_REMAINDER_TEXT') as string,
			boxClass: remainderBoxClass,
			testId: 'booking-resource-disable-remainder-dialog',
			answers: [
				{
					text: Loc.getMessage('BOOKING_RESOURCE_DISABLE_REMAINDER_MANUAL') as string,
					isMain: true,
					resolution: BookingsResolution.Manual,
					testId: 'booking-resource-disable-remainder-manual',
				},
				{
					text: Loc.getMessage('BOOKING_RESOURCE_DISABLE_REMAINDER_DELETE') as string,
					isMain: false,
					resolution: BookingsResolution.Delete,
					testId: 'booking-resource-disable-remainder-delete',
				},
				{
					text: Loc.getMessage('BOOKING_RESOURCE_DISABLE_REMAINDER_CANCEL') as string,
					isMain: false,
					resolution: null,
					testId: 'booking-resource-disable-remainder-cancel',
				},
			],
		});
	}

	// A cross or Escape means the remainder by hand: closing without an answer would end the run in silence.
	static confirmBusyReplacement(
		resourceId: number,
		replacementName: string,
		timeZone: string,
	): Promise<ResolutionResult>
	{
		return ResolutionBox.ask({
			popupId: `booking-resource-disable-replacement-busy-${resourceId}`,
			title: Loc.getMessage('BOOKING_RESOURCE_DISABLE_REPLACEMENT_BUSY_TITLE') as string,
			message: Loc.getMessage('BOOKING_RESOURCE_DISABLE_REPLACEMENT_BUSY_TEXT', {
				'#RESOURCE#': Text.encode(replacementName),
			}) as string,
			testId: 'booking-resource-disable-replacement-busy-dialog',
			defaultResolution: BookingsResolution.Manual,
			replacement: { resourceId, timeZone },
			answers: [
				{
					text: Loc.getMessage('BOOKING_RESOURCE_DISABLE_REPLACEMENT_BUSY_ANOTHER') as string,
					isMain: true,
					resolution: BookingsResolution.Transfer,
					opensReplacement: true,
					testId: 'booking-resource-disable-replacement-busy-another',
				},
				{
					text: Loc.getMessage('BOOKING_RESOURCE_DISABLE_REPLACEMENT_BUSY_MANUAL') as string,
					isMain: false,
					resolution: BookingsResolution.Manual,
					testId: 'booking-resource-disable-replacement-busy-manual',
				},
			],
		});
	}

	static confirmAfterMoveBookings(resourceId: number, message: string): Promise<boolean>
	{
		return new Promise((resolve) => {
			let answer: boolean = false;

			const messageBox = MessageBox.create({
				title: Loc.getMessage('BOOKING_RESOURCE_DISABLE_CONFIRM_AFTER_MOVE_TITLE'),
				message,
				yesCaption: Loc.getMessage('BOOKING_RESOURCE_DISABLE_CONFIRM_AFTER_MOVE_YES'),
				noCaption: Loc.getMessage('BOOKING_RESOURCE_DISABLE_CONFIRM_AFTER_MOVE_NO'),
				buttons: MessageBoxButtons.YES_NO,
				popupOptions: {
					id: `booking-resource-disable-confirm-after-move-${resourceId}`,
					closeByEsc: true,
					closeIcon: true,
					closeIconSize: CloseIconSize.LARGE,
					events: {
						onPopupClose: () => resolve(answer),
					},
				},
				useAirDesign: true,
				onYes: (box: MessageBox) => {
					answer = true;
					box.close();
				},
				onNo: (box: MessageBox) => {
					box.close();
				},
			});

			messageBox.show();
			markBox(messageBox, 'booking-resource-disable-after-move-dialog', [
				'booking-resource-disable-after-move-yes',
				'booking-resource-disable-after-move-no',
			]);
		});
	}
}

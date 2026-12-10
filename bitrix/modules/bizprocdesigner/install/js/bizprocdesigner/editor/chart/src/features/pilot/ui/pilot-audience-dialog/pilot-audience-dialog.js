import { Dom, Loc, Tag, Type } from 'main.core';
import { type BaseEvent } from 'main.core.events';
import { PopupManager, type Popup } from 'main.popup';
import { FocusTrap } from 'ui.a11y';
import { AirButtonStyle, Button } from 'ui.buttons';
import { TagSelector, type Item, type ItemId, type ItemOptions } from 'ui.entity-selector';
import { Dialog } from 'ui.system.dialog';

import type { PilotAudienceEntry, PilotAudienceMember } from '../../api/pilot-api';
import {
	DEPARTMENT_ENTITY_ID,
	STRUCTURE_NODE_ENTITY_ID,
	TEAM_NODE_ENTITY_TYPE,
	USER_ENTITY_ID,
	getAccessCodeByItem,
	getItemIdByAccessCode,
} from '../../lib/access-code';

const DIALOG_WIDTH = 540;
const POPUP_SELECTOR = '.popup-window';
const OVERLAY_ID_PREFIX = 'popup-window-overlay-';

/**
 * What the publisher asked for in the window. The composition is chosen once and can be put to two
 * different uses, so the answer names the use instead of leaving the caller to guess it.
 */
export const PILOT_AUDIENCE_ACTIONS = Object.freeze({
	PUBLISH: 'publish',
	SAVE: 'save',
});

export type PilotAudienceAnswer = {
	action: string,
	audience: Array<string>,
};

export type PilotAudienceDialogOptions = {
	canSaveAudienceOnly?: boolean,
	// Where the focus goes back once the window is over. Named and not remembered, for the same reason
	// the window of the confirmations names it: the node may be re-created by a render while the window
	// stands open.
	focusOwner?: () => ?HTMLElement,
};

function toMember(entry: PilotAudienceEntry): PilotAudienceMember | null
{
	if (Type.isStringFilled(entry))
	{
		return { accessCode: entry };
	}

	return Type.isStringFilled(entry?.accessCode) ? entry : null;
}

/**
 * The choice of an audience, on its own: it asks who the version is for and answers with access codes
 * and with what the publisher asked to do with them, knowing nothing of how either is carried out.
 */
export class PilotAudienceDialog
{
	#audience: Set<string>;
	#selector: TagSelector;
	#publishButton: Button;
	#saveButton: Button | null;
	#dialog: Dialog;
	#content: HTMLElement | null = null;
	#focusOwner: (() => ?HTMLElement) | null = null;
	#focusTrap: FocusTrap | null = null;
	#resolve: ((answer: PilotAudienceAnswer | null) => void) | null = null;
	#isSelectorReleased: boolean = false;

	static open(
		audience: PilotAudienceEntry[] = [],
		options: PilotAudienceDialogOptions = {},
	): Promise<PilotAudienceAnswer | null>
	{
		return new this(audience, options).open();
	}

	constructor(audience: PilotAudienceEntry[] = [], options: PilotAudienceDialogOptions = {})
	{
		const members = (Type.isArray(audience) ? audience : [])
			.map((entry: PilotAudienceEntry) => toMember(entry))
			.filter((member: PilotAudienceMember | null) => member !== null)
		;

		// The codes, not the items of the selector, are the answer of the dialog: an element the
		// selector could not load stays in the audience instead of disappearing from it silently.
		this.#audience = new Set(members.map((member: PilotAudienceMember) => member.accessCode));
		this.#selector = this.#createSelector(members);
		this.#publishButton = this.#createAnswerButton({
			messageId: 'BIZPROCDESIGNER_EDITOR_PILOT_AUDIENCE_PUBLISH',
			style: AirButtonStyle.FILLED,
			testId: 'bizprocdesigner-pilot-audience-confirm',
			action: PILOT_AUDIENCE_ACTIONS.PUBLISH,
		});
		// There is a composition to save on its own only where a pilot is already running: without one
		// the window has nothing to change, so the action is left out of the markup instead of standing
		// there disabled with nothing to explain it.
		this.#saveButton = options.canSaveAudienceOnly === true
			? this.#createAnswerButton({
				messageId: 'BIZPROCDESIGNER_EDITOR_PILOT_AUDIENCE_SAVE',
				style: AirButtonStyle.OUTLINE,
				testId: 'bizprocdesigner-pilot-audience-save',
				action: PILOT_AUDIENCE_ACTIONS.SAVE,
			})
			: null
		;
		this.#focusOwner = options.focusOwner ?? null;
		this.#dialog = this.#createDialog();
	}

	// The dialog answers once and is not reopened, so the selector leaves together with the answer:
	// a confirmation, a refusal, the cross and Escape all end up here.
	open(): Promise<PilotAudienceAnswer | null>
	{
		return new Promise((resolve) => {
			this.#resolve = resolve;
			this.#dialog.show();
			// Both need the popup, and it exists only once the dialog has been shown: it is built by
			// the show and kept private by ui.system.dialog.
			this.#nameDialog();
			this.#holdFocus();
		}).finally(() => {
			this.#releaseFocus();
			this.#releaseSelector();
		});
	}

	getAudience(): string[]
	{
		return [...this.#audience];
	}

	getSelector(): TagSelector
	{
		return this.#selector;
	}

	isConfirmEnabled(): boolean
	{
		return !this.#publishButton.isDisabled();
	}

	hasSaveAction(): boolean
	{
		return this.#saveButton !== null;
	}

	isSaveEnabled(): boolean
	{
		return this.#saveButton !== null && !this.#saveButton.isDisabled();
	}

	#createSelector(members: PilotAudienceMember[]): TagSelector
	{
		const preselectedItems: ItemId[] = members
			.filter((member: PilotAudienceMember) => member.available !== false)
			.map((member: PilotAudienceMember) => getItemIdByAccessCode(member.accessCode))
			.filter((itemId: ItemId | null) => itemId !== null)
		;

		const unavailableItems: ItemOptions[] = members
			.filter((member: PilotAudienceMember) => member.available === false)
			.map((member: PilotAudienceMember) => this.#describeUnavailableMember(member))
			.filter((item: ItemOptions | null) => item !== null)
		;

		return new TagSelector({
			multiple: true,
			addButtonCaption: Loc.getMessage('BIZPROCDESIGNER_EDITOR_PILOT_AUDIENCE_SELECT'),
			addButtonCaptionMore: Loc.getMessage('BIZPROCDESIGNER_EDITOR_PILOT_AUDIENCE_ADD'),
			dialogOptions: {
				enableSearch: true,
				preselectedItems,
				// Already chosen and shown as they came, without asking the server: these are exactly
				// the elements it cannot resolve anymore.
				selectedItems: unavailableItems,
				entities: [
					{
						id: USER_ENTITY_ID,
						options: {
							intranetUsersOnly: true,
						},
					},
					{
						id: DEPARTMENT_ENTITY_ID,
						options: {
							selectMode: 'usersAndDepartments',
							// A department can be taken alone or together with everyone below it, and
							// the difference travels on as D{id} against DR{id}.
							allowFlatDepartments: true,
							allowSelectRootDepartment: true,
						},
					},
					// Teams live in the HR structure only and are not mirrored into the old one, so
					// they come from their own source; departments stay on the source above and on
					// their old codes. On a portal without the HR module the platform leaves this
					// entity out of the dialog on its own, entity by entity.
					{
						id: STRUCTURE_NODE_ENTITY_ID,
						options: {
							includedNodeEntityTypes: [TEAM_NODE_ENTITY_TYPE],
							// Teams are fetched flat only in this branch of the provider; otherwise it
							// asks for the first depth level of the tree and the tab comes back empty.
							useMultipleTabs: true,
							selectMode: 'usersAndDepartments',
							allowFlatDepartments: true,
							allowSelectRootDepartment: true,
							visual: {
								avatarMode: 'node',
								tagStyle: 'none',
							},
						},
					},
				],
				events: {
					'Item:onSelect': (event: BaseEvent) => this.#handleItemChange(event.getData().item, true),
					'Item:onDeselect': (event: BaseEvent) => this.#handleItemChange(event.getData().item, false),
				},
			},
		});
	}

	#describeUnavailableMember(member: PilotAudienceMember): ItemOptions | null
	{
		const itemId = getItemIdByAccessCode(member.accessCode);
		if (itemId === null)
		{
			return null;
		}

		const [entityId, id] = itemId;

		return {
			id,
			entityId,
			title: member.title ?? member.accessCode,
			subtitle: Loc.getMessage('BIZPROCDESIGNER_EDITOR_PILOT_AUDIENCE_UNAVAILABLE'),
		};
	}

	// The ways out of the window answer with the same composition and differ only in what is asked of
	// it, so they are one button with its own use written on it.
	#createAnswerButton(options: {
		messageId: string,
		style: string,
		testId: string,
		action: string,
	}): Button
	{
		const button = new Button({
			text: Loc.getMessage(options.messageId),
			useAirDesign: true,
			style: options.style,
			dataset: { testid: options.testId },
		});

		button.setDisabled(this.#audience.size === 0);
		button.bindEvent('click', () => {
			this.#finish({ action: options.action, audience: [...this.#audience] });
			this.#dialog.hide();
		});

		return button;
	}

	// The window leads to a publication, so its button goes first; saving the composition on its own is
	// an action of the same window but not the main one, and it follows.
	#answerButtons(): Button[]
	{
		return this.#saveButton === null ? [this.#publishButton] : [this.#publishButton, this.#saveButton];
	}

	#createDialog(): Dialog
	{
		const cancelButton = new Button({
			text: Loc.getMessage('BIZPROCDESIGNER_EDITOR_PILOT_AUDIENCE_CANCEL'),
			useAirDesign: true,
			style: AirButtonStyle.PLAIN,
			dataset: { testid: 'bizprocdesigner-pilot-audience-cancel' },
		});

		const dialog = new Dialog({
			title: Loc.getMessage('BIZPROCDESIGNER_EDITOR_PILOT_AUDIENCE_TITLE'),
			subtitle: Loc.getMessage('BIZPROCDESIGNER_EDITOR_PILOT_AUDIENCE_SUBTITLE'),
			content: this.#renderContent(),
			width: DIALOG_WIDTH,
			hasOverlay: true,
			// The selector opens its own popup over the dialog, and a click in it must not read as a
			// click outside: the choice is dropped only by an explicit refusal.
			closeByClickOutside: false,
			// The refusal leaves for the right edge of the window, behind everything the window is for.
			centerButtons: [...this.#answerButtons(), cancelButton],
			events: {
				// Escape and the close cross end the same way as the cancel button.
				onHide: () => this.#finish(null),
			},
		});

		cancelButton.bindEvent('click', () => dialog.hide());

		return dialog;
	}

	#renderContent(): HTMLElement
	{
		const content = Tag.render`<div data-testid="bizprocdesigner-pilot-audience-selector"></div>`;
		this.#selector.renderTo(content);
		this.#content = content;

		return content;
	}

	/**
	 * The name of the window for a screen reader. ui.system.dialog draws its header itself and tells the
	 * popup nothing of it, so the title is on the screen and the window is announced unnamed - the same
	 * gap the window of the confirmations closes, and closed here the same way.
	 */
	#nameDialog(): void
	{
		const container = this.#popupContainer();
		if (container === null)
		{
			return;
		}

		Dom.attr(container, 'aria-label', Loc.getMessage('BIZPROCDESIGNER_EDITOR_PILOT_AUDIENCE_TITLE'));
	}

	/**
	 * The keyboard stays inside the window while it stands, and the focus goes back to whatever opened it.
	 * The platform hands a popup a trap of its own only where the portal switched that on, so the trap is
	 * made here exactly as the window of the confirmations makes it: the background goes inert, the overlay
	 * is marked as belonging to this trap so it is not switched off with the background, and the target of
	 * the return is named instead of being whatever the browser left behind.
	 */
	#holdFocus(): void
	{
		const container = this.#popupContainer();
		if (container === null || this.#focusOwner === null)
		{
			return;
		}

		const platformTrap = this.#popup()?.getFocusTrap() ?? null;
		if (platformTrap !== null)
		{
			platformTrap.setRestoreFocus(this.#focusOwner);

			return;
		}

		this.#focusTrap = new FocusTrap(container, {
			initialFocus: ['[data-autofocus]', 'container'],
			isolateOutside: true,
			restoreFocus: this.#focusOwner,
		});

		const overlay = document.getElementById(`${OVERLAY_ID_PREFIX}${container.id}`);
		if (overlay !== null)
		{
			Dom.attr(overlay, 'data-focus-trap', this.#focusTrap.getId());
		}

		this.#focusTrap.activate();
	}

	#releaseFocus(): void
	{
		// Deactivating is what gives the focus back, so it happens on the way out and only once.
		this.#focusTrap?.destroy();
		this.#focusTrap = null;
	}

	#popupContainer(): ?HTMLElement
	{
		return this.#content?.closest(POPUP_SELECTOR) ?? null;
	}

	#popup(): ?Popup
	{
		const container = this.#popupContainer();

		return container === null ? null : (PopupManager.getPopupById(container.id) ?? null);
	}

	#handleItemChange(item: Item, chosen: boolean): void
	{
		const accessCode = getAccessCodeByItem(item);
		if (accessCode === null)
		{
			return;
		}

		if (chosen)
		{
			this.#audience.add(accessCode);
		}
		else
		{
			this.#audience.delete(accessCode);
		}

		// An empty audience is neither published nor saved: the server refuses it as well, and the
		// buttons say so before the round trip.
		this.#answerButtons().forEach((button: Button) => button.setDisabled(this.#audience.size === 0));
	}

	// Answers once: whichever of the ways out closes the dialog first owns the answer, and the hide
	// that follows a confirmation does not turn it into a refusal.
	#finish(answer: PilotAudienceAnswer | null): void
	{
		const resolve = this.#resolve;
		if (resolve === null)
		{
			return;
		}

		this.#resolve = null;
		resolve(answer);
	}

	// The dialog of the selector stays in a list of the platform that lives as long as the page, and only
	// `destroy()` takes it out of there together with its popup and its loaded elements.
	#releaseSelector(): void
	{
		if (this.#isSelectorReleased)
		{
			return;
		}

		this.#isSelectorReleased = true;
		// A destroyed instance loses its methods, so the guard above is what keeps a repeated call safe.
		this.#selector.getDialog()?.destroy();
	}
}

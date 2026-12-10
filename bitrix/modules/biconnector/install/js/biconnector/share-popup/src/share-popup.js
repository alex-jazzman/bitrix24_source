import { Tag, Dom, Event, Loc, Type, Text } from 'main.core';
import { EventEmitter } from 'main.core.events';
import { DateTimeFormat } from 'main.date';
import { Popup } from 'main.popup';
import { FocusTrap, FocusMonitor, FocusNavigator, InteractivityChecker, LiveAnnouncer } from 'ui.a11y';
import { Dialog } from 'ui.system.dialog';
import { Input, PasswordInput, InputSize, InputDesign } from 'ui.system.input';
import { Button, ButtonSize, ButtonState, AirButtonStyle } from 'ui.buttons';
import { DatePicker, DatePickerEvent } from 'ui.date-picker';
import { Center as NotificationCenter } from 'ui.notification';

import { ApacheSupersetAnalytics } from 'biconnector.apache-superset-analytics';
import { resolveErrorHtml } from 'biconnector.error-message';

import { subscribeToAdminDisable, type ShareAdminDisable } from './share-admin-disable-pull';
import './share-popup.css';

const ERROR_SHARE_FORBIDDEN = 'share_forbidden';
const ERROR_SHARE_DISABLED_BY_ADMIN = 'share_disabled_by_admin';

// Calendar of the expiry date: a popup of its own outside the dialog, it must stay usable under the dialog trap.
const DATE_PICKER_CLASS = 'biconnector-share-popup__date-picker';
const OUTSIDE_EXCEPTION_SELECTORS = [`.${DATE_PICKER_CLASS}`];

// Where the focus goes when the element that opened the dialog is gone or hidden by the time it closes.
const FALLBACK_FOCUS_CONTAINERS = ['#workarea-content', '#dashboard'];

export type ShareDisabledByAdmin = {
	id: number,
	name: string,
	dateTimestamp: ?number,
};

type CopyState = 'ready' | 'unavailable' | 'saving';

export type SharePopupOptions = {
	dashboardId: number,
	dashboardTitle?: string,
	onCopyLink?: Function,
	embeddedLoader?: Object,
	initialShareData?: ?Object,
	urlParams?: ?Object,
	type?: string,
	analyticsElement?: string,
};

export class SharePopup
{
	#dialog: Dialog;
	#announcer: ?LiveAnnouncer = null;
	#dashboardId: number;
	#isEnabled: boolean = false;
	#shareData: ?Object = null;
	#wasEverActivated: boolean = false;
	#isApplyingInitialData: boolean = false;

	#toggleInput: HTMLInputElement;
	#descriptionNode: HTMLElement;
	#formNode: HTMLElement;
	#hintNode: HTMLElement;
	#footerNode: HTMLElement;
	#adminStatusNode: HTMLElement;
	#adminStatusTextNode: HTMLElement;
	#enableButton: Button;
	#iconWrapper: HTMLElement;
	#iconNode: HTMLElement;

	#dateInput: Input;
	#dateInputNode: HTMLInputElement;
	#datePicker: DatePicker;
	#selectedDate: ?Date = null;
	#focusSelectedDayOnShow: boolean = false;
	#passwordInput: PasswordInput;
	#passwordInputNode: HTMLInputElement;
	#copyButton: Button;
	#copyState: CopyState = 'ready';
	#copyReasonIds: { [state: CopyState]: string } = {};
	#savedPassword: string = '';
	#initialDataApplied: boolean = false;

	#onCopyLink: ?Function;
	#embeddedLoader: ?Object;
	#urlParams: ?Object;
	#passwordDebounceTimer: ?number = null;
	#type: string = '';
	#analyticsElement: string = '';
	#dashboardTitle: string = '';
	#disabledByAdmin: ?ShareDisabledByAdmin = null;
	#isBanned: boolean = false;
	#unsubscribeAdminDisable: ?Function = null;

	#rootNode: HTMLElement;
	#titleNode: HTMLElement;
	#popupContainer: ?HTMLElement = null;
	#focusTrap: ?FocusTrap = null;
	#returnFocusTarget: ?HTMLElement = null;

	constructor(options: SharePopupOptions = {})
	{
		this.#dashboardId = options.dashboardId;
		this.#dashboardTitle = options.dashboardTitle ?? '';
		this.#onCopyLink = options.onCopyLink ?? null;
		this.#embeddedLoader = options.embeddedLoader ?? null;
		this.#urlParams = options.urlParams ?? null;
		this.#shareData = options.initialShareData ?? null;
		this.#disabledByAdmin = this.#shareData?.disabledByAdmin ?? null;
		this.#isBanned = this.#shareData?.isBanned === true;
		this.#type = options.type ?? '';
		this.#analyticsElement = options.analyticsElement ?? '';
	}

	#sendAnalytics(event: string, extraParams: Object = {}): void
	{
		ApacheSupersetAnalytics.sendAnalytics('share', event, {
			type: this.#type,
			c_element: 'sharing_pop_up',
			...extraParams,
		});
	}

	show(): void
	{
		this.#returnFocusTarget = this.#getFocusedElement();

		this.#sendAnalytics('open_sharing_pop_up', {
			c_element: this.#analyticsElement,
			status: 'success',
		});

		const content = this.#renderContent();

		if (!this.#initialDataApplied)
		{
			this.#initialDataApplied = true;
			this.#applyShareData();
		}

		this.#restoreState();

		const hasPlatformTrap = Popup.shouldUseFocusTrapByDefault();

		this.#dialog = new Dialog({
			content,
			width: 550,
			hasOverlay: true,
			hasCloseButton: false,
			closeByClickOutside: true,
			closeByEsc: true,
			hasVerticalPadding: false,
			hasHorizontalPadding: false,
			events: {
				onShow: () => this.#handleDialogShow(),
				onAfterShow: () => {
					// A modal window hides the rest of the page from a screen reader, so its live region lives inside it
					this.#announcer = new LiveAnnouncer({ container: content });
					if (!hasPlatformTrap)
					{
						this.#activateFocusTrap();
					}
				},
				onHide: () => {
					this.#savedPassword = this.#passwordInput.getValue();
					this.#dialog = null;
					this.#unsubscribeAdminDisable?.();
					this.#unsubscribeAdminDisable = null;
					this.#datePicker.hide();
					this.#focusTrap?.destroy();
					this.#focusTrap = null;
					this.#announcer?.destroy();
					this.#announcer = null;
				},
				onAfterHide: () => this.#returnFocus(),
			},
		});

		this.#dialog.show();
		this.#unsubscribeAdminDisable ??= subscribeToAdminDisable(
			this.#dashboardId,
			(disable) => this.#applyAdminDisable(disable),
		);
	}

	#getFocusedElement(): ?HTMLElement
	{
		const activeElement = document.activeElement;
		if (!Type.isElementNode(activeElement) || activeElement === document.body)
		{
			return null;
		}

		return activeElement;
	}

	#handleDialogShow(): void
	{
		this.#popupContainer = this.#rootNode.closest('[role="dialog"]');
		Dom.attr(this.#popupContainer, 'aria-labelledby', this.#titleNode.id);
	}

	#activateFocusTrap(): void
	{
		if (!this.#popupContainer)
		{
			return;
		}

		this.#focusTrap = new FocusTrap(this.#popupContainer, {
			initialFocus: ['[data-autofocus]', 'container'],
			isolateOutside: true,
			outsideExceptionSelectors: OUTSIDE_EXCEPTION_SELECTORS,
			restoreFocus: false,
		});

		// A click on the overlay closes the dialog, so the overlay is kept out of the isolation
		const overlay = document.getElementById(`popup-window-overlay-${this.#popupContainer.id}`);
		if (overlay)
		{
			Dom.attr(overlay, 'data-focus-trap', this.#focusTrap.getId());
		}

		this.#focusTrap.activate();
	}

	#returnFocus(): void
	{
		const container = this.#popupContainer;
		const target = this.#returnFocusTarget;
		this.#popupContainer = null;
		this.#returnFocusTarget = null;

		const activeElement = this.#getFocusedElement();
		const isFocusOutside = activeElement !== null
			&& activeElement !== document.documentElement
			&& !container?.contains(activeElement)
			&& InteractivityChecker.isVisible(activeElement)
		;
		if (isFocusOutside)
		{
			return;
		}

		const focusTarget = target && InteractivityChecker.isFocusable(target)
			? target
			: this.#getFallbackFocusTarget()
		;
		focusTarget?.focus({ preventScroll: true });
	}

	#getFallbackFocusTarget(): ?HTMLElement
	{
		for (const selector of FALLBACK_FOCUS_CONTAINERS)
		{
			const node = document.querySelector(selector);
			const first = node ? FocusNavigator.getFirst(node, { tabbableOnly: true }) : null;
			if (first)
			{
				return first;
			}
		}

		return FocusNavigator.getFirst(document.body, { tabbableOnly: true });
	}

	#applyShareData(): void
	{
		if (!this.#shareData)
		{
			return;
		}

		if (this.#isShareExpired())
		{
			this.#shareData = null;

			return;
		}

		this.#isApplyingInitialData = true;

		this.#isEnabled = this.#shareData.isActive === true;
		// A stored link keeps its password and date, so switching it on again is a plain activation
		this.#wasEverActivated = Type.isStringFilled(this.#shareData.password);

		if (this.#shareData.password)
		{
			this.#savedPassword = this.#shareData.password;
		}

		if (this.#shareData.dateExpireTimestamp)
		{
			this.#selectedDate = new Date(this.#shareData.dateExpireTimestamp * 1000);
		}

		this.#isApplyingInitialData = false;
	}

	#isShareExpired(): boolean
	{
		if (!this.#shareData?.dateExpireTimestamp)
		{
			return false;
		}

		return this.#shareData.dateExpireTimestamp * 1000 < Date.now();
	}

	#restoreState(): void
	{
		this.#isApplyingInitialData = true;

		this.#toggleInput.checked = this.#isEnabled;
		this.#updateState();

		if (this.#savedPassword)
		{
			this.#passwordInput.setValue(this.#savedPassword);
		}

		if (this.#selectedDate)
		{
			// The field keeps the text of the popup, the selection event recalculates the copy button
			this.#datePicker.selectDates([this.#selectedDate], { updateInputs: false });
			this.#dateInput.setValue(this.#formatDate(this.#selectedDate));
		}

		// The restored password comes without an input event
		this.#refreshCopyState();
		this.#isApplyingInitialData = false;
	}

	hide(): void
	{
		if (this.#dialog)
		{
			this.#dialog.hide();
		}
	}

	#renderContent(): HTMLElement
	{
		this.#descriptionNode = Tag.render`
			<div class="biconnector-share-popup__description">
				${Loc.getMessage('BICONNECTOR_SHARE_POPUP_DISABLED_DESC')}
			</div>
		`;

		this.#formNode = Tag.render`
			<div class="biconnector-share-popup__form biconnector-share-popup__form--hidden">
				${this.#renderDateField()}
				${this.#renderPasswordField()}
			</div>
		`;

		this.#hintNode = Tag.render`
			<div class="biconnector-share-popup__hint biconnector-share-popup__hint--hidden">
				${Loc.getMessage('BICONNECTOR_SHARE_POPUP_FILTER_HINT')}
			</div>
		`;

		this.#iconWrapper = Tag.render`
			<div
				class="biconnector-share-popup__icon-wrapper biconnector-share-popup__icon-wrapper--disabled"
				aria-hidden="true"
			>
				<div class="biconnector-share-popup__icon biconnector-share-popup__icon--disabled"></div>
			</div>
		`;
		this.#iconNode = this.#iconWrapper.querySelector('.biconnector-share-popup__icon');

		this.#copyButton = new Button({
			text: Loc.getMessage('BICONNECTOR_SHARE_POPUP_COPY_LINK'),
			size: ButtonSize.MEDIUM,
			style: AirButtonStyle.FILLED,
			useAirDesign: true,
			icon: 'o-link',
			onclick: this.#handleCopyLink.bind(this),
		});

		this.#footerNode = Tag.render`
			<div class="biconnector-share-popup__footer biconnector-share-popup__footer--hidden">
				${this.#copyButton.render()}
			</div>
		`;
		this.#renderCopyReasons();

		this.#rootNode = Tag.render`
			<div class="biconnector-share-popup" style="
				--share-popup-icon: url('${this.#getImagePath('link-icon.webp')}');
			">
				${this.#renderHeader()}
				<div class="biconnector-share-popup__card">
					<div class="biconnector-share-popup__toggle-section">
						${this.#renderToggleRow()}
						${this.#renderAdminStatus()}
					</div>
					<div class="biconnector-share-popup__body">
						<div class="biconnector-share-popup__content">
							${this.#descriptionNode}
							${this.#formNode}
						</div>
						${this.#iconWrapper}
					</div>
					${this.#hintNode}
				</div>
				${this.#footerNode}
			</div>
		`;

		return this.#rootNode;
	}

	#renderCopyReasons(): void
	{
		const icon = this.#copyButton.getContainer().querySelector('.ui-icon-set');
		if (icon)
		{
			Dom.attr(icon, 'aria-hidden', 'true');
		}

		const reasons = {
			unavailable: Loc.getMessage('BICONNECTOR_SHARE_POPUP_COPY_UNAVAILABLE_ARIA'),
			saving: Loc.getMessage('BICONNECTOR_SHARE_POPUP_COPY_SAVING_ARIA'),
		};
		this.#copyReasonIds = {};
		Object.entries(reasons).forEach(([state, text]) => {
			const reasonNode = document.createElement('visually-hidden');
			reasonNode.id = `biconnector-share-popup-copy-${state}-${Text.getRandom()}`;
			// Read only as the description of the button, not on its own in the reading mode
			reasonNode.hidden = true;
			reasonNode.textContent = text;
			Dom.append(reasonNode, this.#footerNode);
			this.#copyReasonIds[state] = reasonNode.id;
		});
	}

	/**
	 * Unavailable and saving keep the button in the Tab order and its look; the reason is read from its description.
	 */
	#setCopyState(state: CopyState): void
	{
		this.#copyState = state;

		const states = {
			ready: null,
			unavailable: ButtonState.DISABLED,
			saving: ButtonState.WAITING,
		};
		this.#copyButton.setState(states[state]);

		const reasonId = this.#copyReasonIds[state] ?? null;
		Dom.attr(this.#copyButton.getContainer(), {
			'aria-disabled': reasonId ? 'true' : null,
			'aria-describedby': reasonId,
		});
	}

	/**
	 * The link is copied once it has a date and a valid password; a save in progress is left to finish.
	 */
	#refreshCopyState(isSaveFinished: boolean = false): void
	{
		if (this.#copyState === 'saving' && !isSaveFinished)
		{
			// The popup opened again during the save draws a new button: it shows the save as well
			this.#setCopyState('saving');

			return;
		}

		const isFilled = this.#selectedDate !== null && this.#validatePassword() === null;
		this.#setCopyState(isFilled ? 'ready' : 'unavailable');
	}

	#lockCopyByDateError(): void
	{
		if (this.#copyState !== 'saving')
		{
			this.#setCopyState('unavailable');
		}
	}

	#renderHeader(): HTMLElement
	{
		const closeBtn = Tag.render`
			<button
				type="button"
				class="biconnector-share-popup__close"
				aria-label="${Loc.getMessage('BICONNECTOR_SHARE_POPUP_CLOSE_ARIA')}"
			>
				<span class="ui-icon-set --cross-l" aria-hidden="true"></span>
			</button>
		`;

		Event.bind(closeBtn, 'click', () => this.hide());

		this.#titleNode = Tag.render`
			<div class="biconnector-share-popup__title" id="biconnector-share-popup-title-${Text.getRandom()}"></div>
		`;
		this.#titleNode.textContent = Loc.getMessage('BICONNECTOR_SHARE_POPUP_TITLE')
			.replace('#NAME#', this.#dashboardTitle);

		return Tag.render`
			<div class="biconnector-share-popup__header">
				${this.#titleNode}
				${closeBtn}
			</div>
		`;
	}

	#renderToggleRow(): HTMLElement
	{
		this.#toggleInput = Tag.render`
			<input
				type="checkbox"
				role="switch"
				class="biconnector-share-popup__toggle-input"
				data-autofocus
				${this.#isEnabled ? 'checked' : ''}
			>
		`;

		const labelNode = Tag.render`
			<span
				class="biconnector-share-popup__toggle-label"
				id="biconnector-share-popup-toggle-label-${Text.getRandom()}"
			>
				${Loc.getMessage('BICONNECTOR_SHARE_POPUP_PUBLIC_LINK')}
			</span>
		`;
		Dom.attr(this.#toggleInput, 'aria-labelledby', labelNode.id);

		Event.bind(this.#toggleInput, 'click', this.#handleToggleClick.bind(this));
		Event.bind(this.#toggleInput, 'change', this.#handleToggleChange.bind(this));

		return Tag.render`
			<div class="biconnector-share-popup__toggle-row">
				<label class="biconnector-share-popup__toggle">
					${this.#toggleInput}
					<span class="biconnector-share-popup__toggle-slider"></span>
				</label>
				${labelNode}
			</div>
		`;
	}

	#renderAdminStatus(): HTMLElement
	{
		this.#adminStatusTextNode = Tag.render`
			<div
				class="biconnector-share-popup__admin-status-text"
				id="biconnector-share-popup-admin-status-${Text.getRandom()}"
			></div>
		`;

		this.#enableButton = new Button({
			text: Loc.getMessage('BICONNECTOR_SHARE_POPUP_ENABLE'),
			size: ButtonSize.SMALL,
			style: AirButtonStyle.OUTLINE,
			useAirDesign: true,
			className: 'biconnector-share-popup__admin-status-enable',
			onclick: () => this.#enableFromAdminStatus(),
		});

		this.#adminStatusNode = Tag.render`
			<div class="biconnector-share-popup__admin-status --hidden">
				${this.#adminStatusTextNode}
				${this.#enableButton.render()}
			</div>
		`;

		return this.#adminStatusNode;
	}

	#getAdminStatusText(): string
	{
		if (this.#isBanned)
		{
			return Loc.getMessage('BICONNECTOR_SHARE_POPUP_BANNED');
		}

		if (!this.#disabledByAdmin)
		{
			return '';
		}

		const { name, dateTimestamp } = this.#disabledByAdmin;
		if (!dateTimestamp)
		{
			return Loc.getMessage('BICONNECTOR_SHARE_POPUP_DISABLED_BY_ADMIN_NO_DATE', { '#NAME#': name });
		}

		return Loc.getMessage('BICONNECTOR_SHARE_POPUP_DISABLED_BY_ADMIN', {
			'#NAME#': name,
			'#DATE#': DateTimeFormat.format(DateTimeFormat.getFormat('LONG_DATE_FORMAT'), dateTimestamp),
		});
	}

	#enableFromAdminStatus(): void
	{
		this.#toggleInput.checked = true;
		this.#handleToggleChange();
	}

	#onShareEnabled(): void
	{
		this.#disabledByAdmin = null;
	}

	#applyAdminDisable({ isBanned, disabledByAdmin }: ShareAdminDisable): void
	{
		if (this.#passwordDebounceTimer)
		{
			clearTimeout(this.#passwordDebounceTimer);
			this.#passwordDebounceTimer = null;
		}

		const wasEnabled = this.#isEnabled;
		this.#isEnabled = false;
		this.#isBanned = this.#isBanned || isBanned;
		this.#disabledByAdmin = disabledByAdmin ?? this.#disabledByAdmin;

		if (this.#toggleInput)
		{
			this.#toggleInput.checked = false;
			this.#updateState();
		}

		// The link switched off without the user is said by the status the window shows, once: a repeat over
		// a switch already off is silent
		if (wasEnabled && this.#dialog)
		{
			this.#announceText(this.#getAdminStatusText());
		}

		if (wasEnabled)
		{
			EventEmitter.emit('BIConnector.SharePopup:onShareDeactivated', {
				dashboardId: this.#dashboardId,
			});
		}
	}

	/**
	 * A save that met a link switched off by an administrator or a ban shows it as the pull event would.
	 */
	#applyAdminRejection(response: Object): boolean
	{
		const errors = Type.isArray(response?.errors) ? response.errors : [];
		const disabledError = errors.find((error) => error?.code === ERROR_SHARE_DISABLED_BY_ADMIN);
		if (disabledError)
		{
			this.#applyAdminDisable({
				isBanned: false,
				disabledByAdmin: disabledError.customData?.disabledByAdmin ?? null,
			});

			return true;
		}

		if (errors.some((error) => error?.code === ERROR_SHARE_FORBIDDEN))
		{
			this.#applyAdminDisable({ isBanned: true, disabledByAdmin: null });

			return true;
		}

		return false;
	}

	#renderDateField(): HTMLElement
	{
		this.#datePicker?.destroy();

		this.#dateInput = new Input({
			label: Loc.getMessage('BICONNECTOR_SHARE_POPUP_DATE_LABEL'),
			placeholder: Loc.getMessage('BICONNECTOR_SHARE_POPUP_DATE_PLACEHOLDER'),
			size: InputSize.Md,
			design: InputDesign.Grey,
			icon: 'o-calendar-with-slots',
			readonly: true,
			onClick: this.#handleDateFieldClick.bind(this),
			onFocus: this.#handleDateFocus.bind(this),
		});

		const rendered = this.#dateInput.render();
		this.#dateInputNode = rendered.querySelector('.ui-system-input-value');
		// Before the calendar binds the field: it keeps the name source of the field out of its isolation
		this.#describeRequiredField(rendered, 'date', Loc.getMessage('BICONNECTOR_SHARE_POPUP_DATE_DESC_ARIA'));

		this.#datePicker = new DatePicker({
			selectionMode: 'single',
			enableTime: true,
			timePickerStyle: 'wheel',
			defaultTime: '23:59:00',
			inputField: this.#dateInputNode,
			targetNode: rendered.querySelector('.ui-system-input-container'),
			popupOptions: { className: DATE_PICKER_CLASS },
			events: {
				onShow: () => this.#handleCalendarShow(),
			},
		});

		this.#datePicker.subscribe(DatePickerEvent.SELECT, ({ data }) => {
			this.#handleDateSelect(data.date);
		});

		Event.bind(this.#dateInputNode, 'keydown', this.#handleDateKeyDown.bind(this));

		return Tag.render`
			<div class="biconnector-share-popup__field biconnector-share-popup__field--date">
				${rendered}
			</div>
		`;
	}

	#renderPasswordField(): HTMLElement
	{
		this.#passwordInput = new PasswordInput({
			label: Loc.getMessage('BICONNECTOR_SHARE_POPUP_PASSWORD_LABEL'),
			placeholder: Loc.getMessage('BICONNECTOR_SHARE_POPUP_PASSWORD_PLACEHOLDER'),
			size: InputSize.Md,
			design: InputDesign.Grey,
			copyable: true,
			onInput: () => {
				this.#handlePasswordInput();
			},
		});

		const rendered = this.#passwordInput.render();
		this.#passwordInputNode = rendered.querySelector('.ui-system-input-value');
		this.#describeRequiredField(rendered, 'password');

		const generateBtn = Tag.render`
			<button
				type="button"
				class="biconnector-share-popup__generate-btn"
				title="${Loc.getMessage('BICONNECTOR_SHARE_POPUP_GENERATE_PASSWORD')}"
				aria-label="${Loc.getMessage('BICONNECTOR_SHARE_POPUP_GENERATE_PASSWORD')}"
			>
				<span class="ui-icon-set --key" aria-hidden="true"></span>
			</button>
		`;

		Event.bind(generateBtn, 'click', () => this.#generatePassword());

		return Tag.render`
			<div class="biconnector-share-popup__field biconnector-share-popup__field--with-action">
				${rendered}
				${generateBtn}
			</div>
		`;
	}

	/**
	 * The field is named by its label and described by its hidden description, if any, and its error node; its icons
	 * are decoration for a reader: the action buttons of the field carry names of their own.
	 */
	#describeRequiredField(rendered: HTMLElement, name: string, description: string = ''): void
	{
		const inputNode = rendered.querySelector('.ui-system-input-value');
		const labelNode = rendered.querySelector('.ui-system-input-label:not(.--error)');
		const errorNode = rendered.querySelector('.ui-system-input-label.--error');
		const suffix = `${name}-${Text.getRandom()}`;

		// The mark is only seen: aria-required tells a reader the field is required, the name stays the label
		Dom.append(
			Tag.render`<span class="biconnector-share-popup__field-required-mark" aria-hidden="true">${' *'}</span>`,
			labelNode,
		);
		labelNode.id = `biconnector-share-popup-${suffix}-label`;
		errorNode.id = `biconnector-share-popup-${suffix}-error`;

		const describedBy = [errorNode.id];
		if (Type.isStringFilled(description))
		{
			const descriptionNode = document.createElement('visually-hidden');
			descriptionNode.id = `biconnector-share-popup-${suffix}-description`;
			// Read only as the description of the field, not on its own in the reading mode; the view stays the same
			descriptionNode.hidden = true;
			descriptionNode.textContent = description;
			Dom.append(descriptionNode, rendered);
			describedBy.unshift(descriptionNode.id);
		}

		Dom.attr(inputNode, {
			'aria-labelledby': labelNode.id,
			'aria-describedby': describedBy.join(' '),
			'aria-required': 'true',
		});

		this.#hideFieldIcons(rendered);
		// The show password button draws a new icon on each click
		rendered.querySelectorAll('.ui-system-input-action-btn').forEach((button) => {
			Event.bind(button, 'click', () => this.#hideFieldIcons(rendered));
		});
	}

	#hideFieldIcons(rendered: HTMLElement): void
	{
		rendered.querySelectorAll('.ui-system-input-container .ui-icon-set').forEach((icon) => {
			Dom.attr(icon, 'aria-hidden', 'true');
		});
	}

	/**
	 * A new or changed error text is announced once; the same text set again is not.
	 */
	#setFieldError(input: Input | PasswordInput, message: string): void
	{
		const previous = input.getError();
		input.setError(message);

		const inputNode = input === this.#passwordInput ? this.#passwordInputNode : this.#dateInputNode;
		Dom.attr(inputNode, 'aria-invalid', Type.isStringFilled(message) ? 'true' : null);

		// The state restored on opening is shown in the field but not announced
		if (Type.isStringFilled(message) && message !== previous && !this.#isApplyingInitialData)
		{
			this.#announceText(message);
		}
	}

	#generatePassword(): void
	{
		const length = 12;
		const charset = 'abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';
		const values = new Uint32Array(length);
		crypto.getRandomValues(values);

		let password = '';
		for (let i = 0; i < length; i++)
		{
			password += charset[values[i] % charset.length];
		}

		this.#passwordInput.setValue(password);
		this.#setFieldError(this.#passwordInput, '');
		this.#refreshCopyState();

		NotificationCenter.notify({
			content: Loc.getMessage('BICONNECTOR_SHARE_POPUP_PASSWORD_GENERATED'),
		});

		if (this.#isEnabled && this.#wasEverActivated)
		{
			this.#autoSaveChanges();
		}
		else
		{
			this.#tryInitialCreate();
		}
	}

	#isToggleLocked(): boolean
	{
		return this.#isBanned && !this.#isEnabled;
	}

	// A banned link stays in the Tab order, so the switch is locked by aria-disabled: the click is what the label,
	// the mouse and Space all go through, and cancelling it leaves the checkbox as it was without a change event.
	#handleToggleClick(event: MouseEvent): void
	{
		if (this.#isToggleLocked())
		{
			event.preventDefault();
		}
	}

	#handleToggleChange(): void
	{
		// Ignore change events during initial data application
		if (this.#isApplyingInitialData)
		{
			return;
		}

		const wasEnabled = this.#isEnabled;
		this.#isEnabled = this.#toggleInput.checked;
		this.#updateState();

		// The result of a switch is said once the server has answered: a refusal is said by its notification alone.
		// The first switching on asks the server nothing yet, it shows the fields the link is created from.
		if (!wasEnabled && this.#isEnabled && !this.#wasEverActivated)
		{
			this.#announce('BICONNECTOR_SHARE_POPUP_LINK_FIRST_ON_ARIA');
		}

		if (wasEnabled && !this.#isEnabled)
		{
			this.#deactivateShare();
		}
		else if (!wasEnabled && this.#isEnabled && this.#wasEverActivated)
		{
			// Re-enabling previously activated share - save immediately
			this.#activateShare();
		}
	}

	#announce(code: string): void
	{
		if (this.#dialog)
		{
			this.#announceText(Loc.getMessage(code));
		}
	}

	#announceText(text: string): void
	{
		if (this.#announcer)
		{
			this.#announcer.announce(text, 'polite');

			return;
		}

		LiveAnnouncer.announce(text, 'polite');
	}

	#activateShare(): void
	{
		// Re-activating with existing data - no validation needed
		const password = this.#passwordInput.getValue();
		const dateEnd = this.#selectedDate ? this.#formatDateForServer(this.#selectedDate) : '';

		BX.ajax.runAction('biconnector.dashboard.createShare', {
			data: {
				id: this.#dashboardId,
				password,
				dateEnd,
				externalFilterValuesJson: null,
				urlParameterValues: this.#urlParams,
			},
		})
			.then(() => {
				this.#onShareEnabled();
				this.#announce('BICONNECTOR_SHARE_POPUP_LINK_ON_ARIA');
				this.#sendAnalytics('activate_public_link', { status: 'success' });
				EventEmitter.emit('BIConnector.SharePopup:onShareActivated', {
					dashboardId: this.#dashboardId,
				});
			})
			.catch((response) => {
				this.#sendAnalytics('activate_public_link', { status: 'error' });

				// Before the rollback: the refusal is said by the status while the switch is still on
				if (this.#applyAdminRejection(response))
				{
					return;
				}

				// Rollback toggle on error
				this.#toggleInput.checked = false;
				this.#isEnabled = false;
				this.#updateState();

				NotificationCenter.notify({
					content: resolveErrorHtml(response, Loc.getMessage('BICONNECTOR_SHARE_POPUP_ERROR_ACTIVATE')),
				});
			});
	}

	#deactivateShare(): void
	{
		BX.ajax.runAction('biconnector.dashboard.deactivateShare', {
			data: {
				id: this.#dashboardId,
			},
		})
			.then(() => {
				this.#announce('BICONNECTOR_SHARE_POPUP_LINK_OFF_ARIA');
				this.#sendAnalytics('activate_public_link', { status: 'success' });
				EventEmitter.emit('BIConnector.SharePopup:onShareDeactivated', {
					dashboardId: this.#dashboardId,
				});
			})
			.catch((response) => {
				this.#sendAnalytics('activate_public_link', { status: 'error' });

				// Rollback toggle on error
				this.#toggleInput.checked = true;
				this.#isEnabled = true;
				this.#updateState();

				NotificationCenter.notify({
					content: resolveErrorHtml(response, Loc.getMessage('BICONNECTOR_SHARE_POPUP_ERROR_DEACTIVATE')),
				});
			});
	}

	#updateState(): void
	{
		const focusedBefore = this.#getFocusInDialog();
		if (!this.#isEnabled)
		{
			this.#datePicker.hide();
		}

		const showAdminStatus = !this.#isEnabled && (this.#disabledByAdmin !== null || this.#isBanned);
		Dom.toggleClass(this.#adminStatusNode, '--hidden', !showAdminStatus);
		this.#adminStatusTextNode.textContent = this.#getAdminStatusText();
		Dom.toggleClass(this.#enableButton.getContainer(), '--hidden', this.#isBanned);

		const isLocked = this.#isToggleLocked();
		Dom.attr(this.#toggleInput, {
			'aria-checked': this.#toggleInput.checked ? 'true' : 'false',
			'aria-disabled': isLocked ? 'true' : null,
			'aria-describedby': isLocked ? this.#adminStatusTextNode.id : null,
		});

		if (this.#isEnabled)
		{
			this.#descriptionNode.textContent = Loc.getMessage('BICONNECTOR_SHARE_POPUP_ENABLED_DESC')
				.replaceAll('[nbsp]', '\u00A0');
			Dom.removeClass(this.#formNode, 'biconnector-share-popup__form--hidden');
			Dom.removeClass(this.#hintNode, 'biconnector-share-popup__hint--hidden');
			Dom.removeClass(this.#footerNode, 'biconnector-share-popup__footer--hidden');

			Dom.removeClass(this.#iconWrapper, 'biconnector-share-popup__icon-wrapper--disabled');
			Dom.addClass(this.#iconWrapper, 'biconnector-share-popup__icon-wrapper--enabled');

			Dom.removeClass(this.#iconNode, 'biconnector-share-popup__icon--disabled');
			Dom.addClass(this.#iconNode, 'biconnector-share-popup__icon--enabled');

			this.#refreshCopyState();
		}
		else
		{
			this.#descriptionNode.textContent = Loc.getMessage('BICONNECTOR_SHARE_POPUP_DISABLED_DESC');
			Dom.addClass(this.#formNode, 'biconnector-share-popup__form--hidden');
			Dom.addClass(this.#hintNode, 'biconnector-share-popup__hint--hidden');
			Dom.addClass(this.#footerNode, 'biconnector-share-popup__footer--hidden');

			Dom.removeClass(this.#iconWrapper, 'biconnector-share-popup__icon-wrapper--enabled');
			Dom.addClass(this.#iconWrapper, 'biconnector-share-popup__icon-wrapper--disabled');

			Dom.removeClass(this.#iconNode, 'biconnector-share-popup__icon--enabled');
			Dom.addClass(this.#iconNode, 'biconnector-share-popup__icon--disabled');
		}

		if (focusedBefore)
		{
			this.#keepFocusInDialog();
		}
	}

	/**
	 * The focused element when it belongs to the popup: its content or the open calendar of the expiry date.
	 */
	#getFocusInDialog(): ?HTMLElement
	{
		const focused = this.#getFocusedElement();
		if (focused === null)
		{
			return null;
		}

		return this.#rootNode.contains(focused) || this.#isInOpenCalendar(focused) ? focused : null;
	}

	#isInOpenCalendar(element: HTMLElement): boolean
	{
		return this.#datePicker.isOpen() && this.#datePicker.getPopup().getPopupContainer().contains(element);
	}

	/**
	 * A state change hides or locks the focused element (the enable button, the form, the footer): the focus
	 * goes onto the switch, which is always in the Tab order.
	 */
	#keepFocusInDialog(): void
	{
		const focused = this.#getFocusedElement();
		if (focused !== null)
		{
			const isInCalendar = this.#isInOpenCalendar(focused);
			const isReachable = this.#rootNode.contains(focused) && InteractivityChecker.isTabbable(focused);
			if (isInCalendar || isReachable || focused === this.#toggleInput)
			{
				return;
			}
		}

		this.#toggleInput.focus({ preventScroll: true });
	}

	/**
	 * A click on the field, its box or its icon opens the calendar and leaves the focus in the field.
	 */
	#handleDateFieldClick(): void
	{
		if (!this.#datePicker.isOpen())
		{
			this.#datePicker.show();
		}

		this.#dateInputNode.focus({ preventScroll: true });
	}

	#handleDateKeyDown(event: KeyboardEvent): void
	{
		const isOpenKey = event.key === 'Enter' || event.key === 'ArrowDown';
		if (!isOpenKey || event.ctrlKey || event.metaKey || event.shiftKey)
		{
			return;
		}

		// Left to the browser, the key would go on to press the day the focus moves onto
		event.preventDefault();

		if (this.#datePicker.isOpen())
		{
			this.#focusCalendarDay();

			return;
		}

		this.#focusSelectedDayOnShow = true;
		this.#datePicker.show();
		this.#focusSelectedDayOnShow = false;
	}

	/**
	 * The calendar reads its date back from the text of the field, which is written in a format of the popup,
	 * so the accepted date is selected again, without events and without a rewrite of the field.
	 */
	#handleCalendarShow(): void
	{
		if (this.#selectedDate)
		{
			this.#datePicker.selectDate(this.#selectedDate, { emitEvents: false, updateInputs: false });
		}

		if (this.#focusSelectedDayOnShow)
		{
			this.#focusSelectedDayOnShow = false;
			this.#focusCalendarDay();
		}
	}

	#focusCalendarDay(): void
	{
		this.#datePicker.focus();
		this.#datePicker.setFocusDate(
			this.#selectedDate ?? this.#datePicker.getInitialFocusDate(),
			{ inputModality: 'keyboard' },
		);
	}

	/**
	 * The frame of the field marks the keyboard focus only: a click or the calendar closed by the mouse leaves none.
	 */
	#handleDateFocus(): void
	{
		if (FocusMonitor.Instance.getLastInputModality() !== 'keyboard')
		{
			this.#dateInput.setFocused(false);
		}
	}

	#handleDateSelect(date: Date): void
	{
		const now = new Date();
		const localNowUtc = Date.UTC(
			now.getFullYear(), now.getMonth(), now.getDate(),
			now.getHours(), now.getMinutes(), now.getSeconds(),
		);
		const startOfTodayUtc = Date.UTC(
			now.getFullYear(), now.getMonth(), now.getDate(),
		);

		this.#dateInput.setValue(this.#formatDate(date));

		if (date.getTime() < startOfTodayUtc)
		{
			this.#setFieldError(this.#dateInput, Loc.getMessage('BICONNECTOR_SHARE_POPUP_DATE_PAST'));
			this.#lockCopyByDateError();

			return;
		}

		if (date.getTime() < localNowUtc)
		{
			this.#setFieldError(this.#dateInput, Loc.getMessage('BICONNECTOR_SHARE_POPUP_TIME_PAST'));
			this.#lockCopyByDateError();

			return;
		}

		this.#selectedDate = date;
		this.#setFieldError(this.#dateInput, '');
		this.#refreshCopyState();

		if (this.#isEnabled && this.#wasEverActivated && !this.#isApplyingInitialData)
		{
			this.#autoSaveChanges();
		}
		else
		{
			this.#tryInitialCreate();
		}
	}

	#formatDate(date: Date): string
	{
		const lang = Loc.getMessage('LANGUAGE_ID') || 'en';

		return date.toLocaleString(lang, {
			day: 'numeric',
			month: 'long',
			year: 'numeric',
			hour: '2-digit',
			minute: '2-digit',
			timeZone: 'UTC',
		});
	}

	#formatDateForServer(date: Date): string
	{
		const year = date.getUTCFullYear();
		const month = String(date.getUTCMonth() + 1).padStart(2, '0');
		const day = String(date.getUTCDate()).padStart(2, '0');
		const hours = String(date.getUTCHours()).padStart(2, '0');
		const minutes = String(date.getUTCMinutes()).padStart(2, '0');
		const seconds = String(date.getUTCSeconds()).padStart(2, '0');

		return `${year}-${month}-${day} ${hours}:${minutes}:${seconds}`;
	}

	#validatePassword(): ?string
	{
		const password = this.#passwordInput.getValue();

		if (!password)
		{
			return Loc.getMessage('BICONNECTOR_SHARE_POPUP_PASSWORD_REQUIRED');
		}

		if (password.length < 8)
		{
			return Loc.getMessage('BICONNECTOR_SHARE_POPUP_PASSWORD_TOO_SHORT');
		}

		if (password.length > 32)
		{
			return Loc.getMessage('BICONNECTOR_SHARE_POPUP_PASSWORD_TOO_LONG');
		}

		return null;
	}

	#handlePasswordInput(): void
	{
		// Clear existing timer
		if (this.#passwordDebounceTimer)
		{
			clearTimeout(this.#passwordDebounceTimer);
		}

		const error = this.#validatePassword();
		this.#setFieldError(this.#passwordInput, error ?? '');
		this.#refreshCopyState();

		if (this.#isEnabled && this.#wasEverActivated && !this.#isApplyingInitialData && !error)
		{
			this.#passwordDebounceTimer = setTimeout(() => {
				this.#autoSaveChanges();
			}, 800);
		}
		else if (!error)
		{
			this.#passwordDebounceTimer = setTimeout(() => {
				this.#tryInitialCreate();
			}, 800);
		}
	}

	async #tryInitialCreate(): void
	{
		if (this.#wasEverActivated || !this.#isEnabled || this.#isApplyingInitialData)
		{
			return;
		}

		const password = this.#passwordInput.getValue();
		if (!password || this.#validatePassword() !== null || !this.#selectedDate)
		{
			return;
		}

		let externalFilterValues = null;
		if (this.#embeddedLoader && Type.isFunction(this.#embeddedLoader.getExternalFilterValues))
		{
			try
			{
				externalFilterValues = await this.#embeddedLoader.getExternalFilterValues();
			}
			catch (err)
			{
				console.warn('Failed to get external filter values:', err);
			}
		}

		BX.ajax.runAction('biconnector.dashboard.createShare', {
			data: {
				id: this.#dashboardId,
				password,
				dateEnd: this.#formatDateForServer(this.#selectedDate),
				externalFilterValuesJson: externalFilterValues ? JSON.stringify(externalFilterValues) : null,
				urlParameterValues: this.#urlParams,
			},
		})
			.then(() => {
				this.#wasEverActivated = true;
				this.#onShareEnabled();
				this.#announce('BICONNECTOR_SHARE_POPUP_LINK_ON_ARIA');

				this.#sendAnalytics('activate_public_link', { status: 'success' });
				EventEmitter.emit('BIConnector.SharePopup:onShareActivated', {
					dashboardId: this.#dashboardId,
				});
			})
			.catch((response) => {
				if (this.#applyAdminRejection(response))
				{
					return;
				}

				NotificationCenter.notify({
					content: resolveErrorHtml(response, Loc.getMessage('BICONNECTOR_SHARE_POPUP_ERROR_ACTIVATE')),
				});
			});
	}

	#autoSaveChanges(): void
	{
		const password = this.#passwordInput.getValue();
		const dateEnd = this.#selectedDate ? this.#formatDateForServer(this.#selectedDate) : '';

		if (!this.#isEnabled || !password || this.#validatePassword() !== null)
		{
			return;
		}

		BX.ajax.runAction('biconnector.dashboard.createShare', {
			data: {
				id: this.#dashboardId,
				password,
				dateEnd,
				externalFilterValuesJson: null,
				urlParameterValues: this.#urlParams,
				autoSave: 'Y',
			},
		})
			.then(() => {})
			.catch((response) => {
				if (this.#applyAdminRejection(response))
				{
					return;
				}

				NotificationCenter.notify({
					content: resolveErrorHtml(response, Loc.getMessage('BICONNECTOR_SHARE_POPUP_ERROR_SAVE')),
				});
			});
	}

	async #handleCopyLink(): void
	{
		// An unavailable or saving button stays clickable: neither the mouse nor Enter does anything with it
		if (this.#copyState !== 'ready')
		{
			return;
		}

		this.#setCopyState('saving');

		let externalFilterValues = null;
		if (this.#embeddedLoader && Type.isFunction(this.#embeddedLoader.getExternalFilterValues))
		{
			try
			{
				externalFilterValues = await this.#embeddedLoader.getExternalFilterValues();
			}
			catch (err)
			{
				console.warn('Failed to get external filter values:', err);
			}
		}

		const password = this.#passwordInput.getValue();
		BX.ajax.runAction('biconnector.dashboard.createShare', {
			data: {
				id: this.#dashboardId,
				password,
				dateEnd: this.#selectedDate ? this.#formatDateForServer(this.#selectedDate) : '',
				externalFilterValuesJson: externalFilterValues ? JSON.stringify(externalFilterValues) : null,
				urlParameterValues: this.#urlParams,
				// Copying a link already on is not a request to switch it on again.
				autoSave: this.#wasEverActivated ? 'Y' : 'N',
			},
		})
			.then((response) => {
				this.#refreshCopyState(true);

				// Mark as activated after first successful save
				this.#wasEverActivated = true;
				this.#onShareEnabled();

				const shareUrl = response.data.url;
				const messageValues = {
					'#REPORT_NAME#': this.#dashboardTitle,
					'#URL#': shareUrl,
					'#PASSWORD#': password,
				};
				const message = Loc.getMessage('BICONNECTOR_SHARE_POPUP_COPY_MESSAGE')
					.replaceAll(/#REPORT_NAME#|#URL#|#PASSWORD#/g, (placeholder) => messageValues[placeholder]);
				this.#copyToClipboard(message);

				this.#sendAnalytics('copy_link', { status: 'success' });

				this.#onCopyLink?.(shareUrl);

				EventEmitter.emit('BIConnector.SharePopup:onShareActivated', {
					dashboardId: this.#dashboardId,
				});
			})
			.catch((response) => {
				this.#refreshCopyState(true);

				this.#sendAnalytics('copy_link', { status: 'error' });

				if (this.#applyAdminRejection(response))
				{
					return;
				}

				NotificationCenter.notify({
					content: resolveErrorHtml(response, Loc.getMessage('BICONNECTOR_SHARE_POPUP_ERROR_ACTIVATE')),
				});
			});
	}

	#copyToClipboard(text: string): void
	{
		if (navigator.clipboard && window.isSecureContext)
		{
			navigator.clipboard.writeText(text)
				.then(() => this.#showCopySuccess())
				.catch(() => this.#copyToClipboardFallback(text));
		}
		else
		{
			this.#copyToClipboardFallback(text);
		}
	}

	#copyToClipboardFallback(text: string): void
	{
		const focusedBefore = this.#getFocusedElement();
		const textArea = document.createElement('textarea');
		textArea.value = text;
		textArea.style.position = 'fixed';
		textArea.style.left = '-9999px';
		document.body.appendChild(textArea);
		textArea.select();

		try
		{
			if (document.execCommand('copy'))
			{
				this.#showCopySuccess();

				return;
			}
		}
		catch
		{}
		finally
		{
			document.body.removeChild(textArea);
			// The selection of the text took the focus away: it goes back where it was, not onto the button
			if (focusedBefore?.isConnected)
			{
				focusedBefore.focus({ preventScroll: true });
			}
		}

		NotificationCenter.notify({
			content: Loc.getMessage('BICONNECTOR_SHARE_POPUP_ERROR'),
		});
	}

	#showCopySuccess(): void
	{
		NotificationCenter.notify({
			content: Loc.getMessage('BICONNECTOR_SHARE_POPUP_LINK_COPIED'),
		});
	}

	#getImagePath(filename: string): string
	{
		return `/bitrix/js/biconnector/share-popup/src/images/${filename}`;
	}
}

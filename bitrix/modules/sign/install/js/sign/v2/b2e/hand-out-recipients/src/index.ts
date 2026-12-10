import { Dom, Event, Loc, Text, Type } from 'main.core';
import { EventEmitter } from 'main.core.events';
import { PopupManager } from 'main.popup';
import { type TagSelectorOptions } from 'ui.entity-selector';
import { Hint } from 'ui.hint';
import { type SwitcherOptions } from 'ui.switcher';

import { type CompositionInput, type PreviewResponse, type Selection } from 'sign.v2.api';

import {
	RecipientStateModel,
	type RecipientDocumentContext,
	type RecipientPreviewTransport,
	type RecipientPreviewScheduler,
} from './state';

import './style.css';

export { RecipientStateModel };
export type {
	RecipientDocumentContext,
	RecipientPreviewTransport,
	RecipientPreviewScheduler,
	RecipientState,
	RecipientStateModelOptions,
} from './state';

const KNOWN_DELIVERY_METHODS = new Set(['chat', 'archive']);
let panelSequence = 0;

export type RecipientTag = {
	getId: () => number | string,
	getEntityId: () => string,
	getTitle: () => string,
	setTitle: (title: string) => void,
};

export type RecipientTagSelector = {
	renderTo: (node: HTMLElement) => void,
	getTags: () => RecipientTag[],
	updateTags: () => void,
	removeTags: () => void,
	getOuterContainer: () => HTMLElement,
	getAddButtonLink: () => HTMLElement,
	getDialog: () => { destroy: () => void } | null,
};

export type RecipientSwitcher = {
	check: (checked: boolean, fireEvents?: boolean) => void,
	isChecked: () => boolean,
	getNode: () => HTMLElement,
	destroy: () => void,
};

export type RecipientHint = {
	render: () => HTMLElement,
	destroy: () => void,
};

export type RecipientHintOptions = {
	ariaLabel: string,
	content: string,
};

export type HandOutRecipientsOptions = {
	previewTransport?: RecipientPreviewTransport,
	previewDebounceMs?: number,
	previewScheduler?: RecipientPreviewScheduler,
	tagSelectorFactory?: (options: TagSelectorOptions) => RecipientTagSelector,
	switcherFactory?: (options: SwitcherOptions) => RecipientSwitcher,
	hintFactory?: (options: RecipientHintOptions) => RecipientHint,
};

type Ui = {
	container: HTMLElement,
	option: HTMLElement,
	transfer: HTMLButtonElement,
	panel: HTMLElement,
	selectorHost: HTMLElement,
	preview: HTMLElement,
	delivery: HTMLElement,
	validation: HTMLElement,
};

function getMessage(key: string, replacements: Record<string, string> | null = null): string
{
	return Loc.getMessage(key, replacements) ?? '';
}

function createElement<K extends keyof HTMLElementTagNameMap>(
	tagName: K,
	className: string,
	testId?: string,
): HTMLElementTagNameMap[K]
{
	const element = document.createElement(tagName);
	element.className = className;
	if (testId)
	{
		element.dataset.testId = testId;
	}

	return element;
}

function selectionsAreEqual(left: Selection, right: Selection): boolean
{
	return left.entityType === right.entityType && left.entityId === right.entityId;
}

export class HandOutRecipients extends EventEmitter
{
	#model: RecipientStateModel;
	#selector: RecipientTagSelector;
	#switcher: RecipientSwitcher;
	#hintFactory: (options: RecipientHintOptions) => RecipientHint;
	#fieldHint!: RecipientHint;
	#ui: Ui;
	#excludeRejected: boolean = false;
	#disposed: boolean = false;
	#syncingSelector: boolean = false;
	#lastOpener: HTMLElement | null = null;
	#tagTitles: WeakMap<RecipientTag, string> = new WeakMap();
	#listeners: Array<() => void> = [];
	#excludedHint: number = 0;

	constructor(options: HandOutRecipientsOptions = {})
	{
		super();
		this.setEventNamespace('BX.Sign.V2.B2e.HandOutRecipients');

		const previewTransport = options.previewTransport ?? new BX.Sign.V2.Api().wizardRecipients;
		this.#model = new RecipientStateModel(previewTransport, {
			previewDebounceMs: options.previewDebounceMs,
			scheduler: options.previewScheduler,
		});
		this.#hintFactory = options.hintFactory ?? ((hintOptions) => {
			const hint = Hint.createInstance();
			const node = hint.createNode(hintOptions.content);
			const showOnFocus = (): void => hint.show(node, Text.encode(hintOptions.content), false);
			const hideOnBlur = (): void => hint.hide(node);

			node.setAttribute('aria-label', hintOptions.ariaLabel);
			node.setAttribute('role', 'button');
			node.tabIndex = 0;
			Event.bind(node, 'focus', showOnFocus);
			Event.bind(node, 'blur', hideOnBlur);

			return {
				render: () => node,
				destroy: () => {
					const popup = PopupManager.getPopupById(hint.id);

					Event.unbindAll(node);
					hint.hide(node);
					Dom.remove(node);
					setTimeout(() => popup?.destroy(), 0);
				},
			};
		});
		this.#ui = this.#createLayout();
		const switcherFactory = options.switcherFactory ?? ((switcherOptions) => {
			const SwitcherClass = BX.UI.Switcher as unknown as new(options: SwitcherOptions) => RecipientSwitcher;

			return new SwitcherClass(switcherOptions);
		});
		this.#switcher = switcherFactory({
			node: this.#ui.option,
			checked: false,
			size: 'extra-small',
			accessible: true,
			ariaLabel: getMessage('SIGN_B2E_HAND_OUT_RECIPIENTS_OPTION'),
			handlers: {
				toggled: (): void => {
					this.#lastOpener = this.#ui.option;
					if (this.#switcher.isChecked())
					{
						void this.#expand();
					}
					else
					{
						this.#collapse();
					}
				},
			},
		});

		const selectorFactory = options.tagSelectorFactory ?? ((selectorOptions) => {
			const TagSelectorClass = BX.UI.EntitySelector.TagSelector as unknown as new(
				options: TagSelectorOptions,
			) => RecipientTagSelector;

			return new TagSelectorClass(selectorOptions);
		});
		this.#selector = selectorFactory({
			addButtonCaption: getMessage('SIGN_B2E_HAND_OUT_RECIPIENTS_FIELD_ADD'),
			addButtonCaptionMore: getMessage('SIGN_B2E_HAND_OUT_RECIPIENTS_FIELD_ADD'),
			events: {
				onTagAdd: (): void => this.#handleSelectorChange(),
				onTagRemove: (): void => this.#handleSelectorChange(),
			},
			dialogOptions: {
				width: 425,
				height: 363,
				multiple: true,
				targetNode: this.#ui.selectorHost,
				context: 'sign_b2e_hand_out_recipients',
				tabs: [],
				entities: [
					{ id: 'user', options: { intranetUsersOnly: true } },
					{
						id: 'structure-node',
						options: {
							selectMode: 'usersAndDepartments',
							fillRecentTab: true,
							allowFlatDepartments: true,
						},
					},
					{ id: 'signers-list' },
				],
				dropdownMode: false,
				hideOnDeselect: false,
				popupOptions: {
					ariaLabel: getMessage('SIGN_B2E_HAND_OUT_RECIPIENTS_FIELD_LABEL'),
				},
			},
		});
		this.#selector.renderTo(this.#ui.selectorHost);
		this.#selector.getOuterContainer().dataset.testId = 'sign-hand-out-recipients-selector';
		this.#bindEvents();
		this.#render();
	}

	getLayout(): HTMLElement
	{
		return this.#ui.container;
	}

	async setContext(
		signers: Selection[],
		excludeRejected: boolean,
		documentContext: RecipientDocumentContext,
	): Promise<void>
	{
		if (this.#disposed)
		{
			return;
		}

		this.#excludeRejected = excludeRejected;
		if (!excludeRejected)
		{
			this.#excludedHint = 0;
		}
		await this.#runTransition(
			() => this.#model.setContext(signers, excludeRejected, documentContext),
			false,
		);
	}

	setExcludedHint(excludedCount: number): void
	{
		if (this.#disposed)
		{
			return;
		}

		this.#excludedHint = Number.isFinite(excludedCount)
			? Math.max(0, Math.trunc(excludedCount))
			: 0
		;
		if (!this.#model.state.enabled)
		{
			this.#render();
		}
	}

	getSelection(): CompositionInput
	{
		return this.#model.getCompositionInput();
	}

	getDeliveryMethods(): string[]
	{
		return [...this.#model.state.deliveryMethods];
	}

	async refreshPreview(): Promise<void>
	{
		await this.#runTransition(() => this.#model.refresh(), false);
	}

	validate(): boolean
	{
		const { state } = this.#model;
		const selection = this.#model.getCompositionInput();
		const isEmptyComposition = state.enabled
			&& selection.signers.length === 0
			&& selection.recipients.length === 0
		;
		const availableMethods = new Set(this.#getAvailableDeliveryMethods());
		const hasDeliveryMethod = state.deliveryMethods.some((method) => availableMethods.has(method));
		const hasEffectiveHandOut = (state.preview?.handOutCount ?? 0) > 0;
		const isValid = !state.enabled || (
			state.preview?.canContinue === true
			&& !state.pending
			&& state.error === null
			&& (!hasEffectiveHandOut || hasDeliveryMethod)
		);

		if (isValid)
		{
			Dom.removeClass(this.#ui.container, '--invalid');
		}
		else
		{
			Dom.addClass(this.#ui.container, '--invalid');
		}
		const selectorContainer = this.#selector.getOuterContainer();
		Dom.toggleClass(selectorContainer, '--invalid', !isValid);
		selectorContainer.setAttribute('aria-invalid', String(!isValid));
		this.#ui.validation.textContent = !isValid && !isEmptyComposition
			? getMessage('SIGN_B2E_HAND_OUT_RECIPIENTS_VALIDATION')
			: ''
		;

		return isValid;
	}

	destroy(): void
	{
		if (this.#disposed)
		{
			return;
		}

		this.#disposed = true;
		const disposeModel = this.#model.dispose;
		disposeModel.call(this.#model);
		this.#listeners.forEach((unbind) => unbind());
		this.#listeners = [];
		this.#switcher.destroy();
		this.#fieldHint.destroy();
		this.#selector.getDialog()?.destroy();
		this.unsubscribeAll();
		Dom.remove(this.#ui.container);
	}

	#createLayout(): Ui
	{
		panelSequence += 1;
		const panelId = `sign-hand-out-recipients-panel-${panelSequence}`;
		const container = createElement('section', 'sign-b2e-hand-out-recipients', 'sign-hand-out-recipients');
		const controls = createElement('div', 'sign-b2e-hand-out-recipients__controls');
		const optionLabel = createElement('div', 'sign-b2e-hand-out-recipients__option');
		const option = createElement('span', 'sign-b2e-hand-out-recipients__option-input', 'sign-hand-out-recipients-option');
		option.setAttribute('aria-controls', panelId);
		const optionText = createElement('span', 'sign-b2e-hand-out-recipients__option-text');
		optionText.textContent = getMessage('SIGN_B2E_HAND_OUT_RECIPIENTS_OPTION');
		optionLabel.append(option, optionText);

		const transfer = createElement('button', 'sign-b2e-hand-out-recipients__link', 'sign-hand-out-recipients-transfer');
		transfer.type = 'button';
		transfer.textContent = getMessage('SIGN_B2E_HAND_OUT_RECIPIENTS_TRANSFER');
		transfer.setAttribute('aria-controls', panelId);
		controls.append(optionLabel, transfer);

		const panel = createElement('div', 'sign-b2e-hand-out-recipients__panel', 'sign-hand-out-recipients-panel');
		panel.id = panelId;
		panel.hidden = true;
		const fieldLabel = createElement('div', 'sign-b2e-hand-out-recipients__label');
		const fieldLabelText = createElement('span', 'sign-b2e-hand-out-recipients__label-text');
		fieldLabelText.textContent = getMessage('SIGN_B2E_HAND_OUT_RECIPIENTS_FIELD_LABEL');
		const fieldHintText = getMessage('SIGN_B2E_HAND_OUT_RECIPIENTS_FIELD_HINT');
		this.#fieldHint = this.#hintFactory({
			ariaLabel: fieldHintText,
			content: fieldHintText,
		});
		const fieldHint = this.#fieldHint.render();
		fieldHint.dataset.testId = 'sign-hand-out-recipients-field-hint';
		fieldLabel.append(fieldLabelText, fieldHint);
		const selectorHost = createElement('div', 'sign-b2e-hand-out-recipients__selector');
		const preview = createElement('div', 'sign-b2e-hand-out-recipients__preview');
		preview.setAttribute('aria-live', 'polite');
		const delivery = createElement('fieldset', 'sign-b2e-hand-out-recipients__delivery');
		const validation = createElement('div', 'sign-b2e-hand-out-recipients__validation', 'sign-hand-out-recipients-validation');
		validation.setAttribute('aria-live', 'polite');
		panel.append(fieldLabel, selectorHost, preview, delivery, validation);
		container.append(controls, panel);

		return { container, option, transfer, panel, selectorHost, preview, delivery, validation };
	}

	#bindEvents(): void
	{
		this.#listen(this.#ui.transfer, 'click', () => {
			this.#lastOpener = this.#ui.transfer;
			void this.#runTransition(() => this.#model.transferExcluded(), true, true);
		});
	}

	#listen(node: HTMLElement, eventName: string, listener: EventListener): void
	{
		Event.bind(node, eventName, listener);
		this.#listeners.push(() => Event.unbind(node, eventName, listener));
	}

	async #expand(): Promise<void>
	{
		if (this.#model.state.enabled)
		{
			this.#selector.getAddButtonLink().focus();

			return;
		}

		this.#clearSelector();
		await this.#runTransition(() => this.#model.expand(), true, true);
	}

	#collapse(): void
	{
		if (this.#disposed)
		{
			return;
		}

		this.#clearSelector();
		this.#model.collapse();
		this.#render();
		this.#emitChange();
		this.#emitPreviewChanged();
		const focusTarget = this.#lastOpener !== null && !this.#lastOpener.hidden
			? this.#lastOpener
			: this.#ui.option
		;
		focusTarget.focus();
	}

	#clearSelector(): void
	{
		this.#syncingSelector = true;
		this.#selector.removeTags();
		this.#syncingSelector = false;
	}

	#handleSelectorChange(): void
	{
		if (this.#syncingSelector || this.#disposed)
		{
			return;
		}

		const recipients = this.#selector.getTags().map((tag) => ({
			entityType: tag.getEntityId(),
			entityId: tag.getId(),
		}));
		void this.#runTransition(() => this.#model.setRecipients(recipients), true);
	}

	async #runTransition(
		action: () => Promise<void>,
		emitChange: boolean,
		focusPanel: boolean = false,
	): Promise<void>
	{
		if (this.#disposed)
		{
			return;
		}

		const generation = this.#model.state.generation;
		const transition = action();
		const transitionGeneration = this.#model.state.generation;
		const changed = generation !== this.#model.state.generation;
		this.#render();
		if (emitChange && changed)
		{
			this.#emitChange();
		}

		if (changed)
		{
			this.#emitPreviewChanged();
		}

		if (focusPanel)
		{
			this.#ui.panel.scrollIntoView?.({ block: 'nearest' });
			this.#selector.getAddButtonLink().focus();
		}

		await transition;
		if (this.#disposed || transitionGeneration !== this.#model.state.generation)
		{
			return;
		}

		const deliveryChanged = this.#syncDeliveryMethods();
		this.#render();
		this.#emitPreviewChanged();
		if (deliveryChanged)
		{
			this.#emitChange();
		}
	}

	#emitChange(): void
	{
		this.emit('change', {
			selection: this.getSelection(),
			deliveryMethods: this.getDeliveryMethods(),
		});
	}

	#syncDeliveryMethods(): boolean
	{
		const availableMethods = this.#getAvailableDeliveryMethods();
		const available = new Set(availableMethods);
		const selectedMethods = this.#model.state.deliveryMethods.filter((method) => available.has(method));
		if (selectedMethods.length === 0 && availableMethods.length > 0)
		{
			selectedMethods.push(availableMethods[0]);
		}

		const changed = selectedMethods.length !== this.#model.state.deliveryMethods.length
			|| selectedMethods.some((method, index) => method !== this.#model.state.deliveryMethods[index])
		;
		this.#model.state.deliveryMethods = selectedMethods;

		return changed;
	}

	#getAvailableDeliveryMethods(): string[]
	{
		return (this.#model.state.preview?.deliveryMethods ?? []).filter((method) => KNOWN_DELIVERY_METHODS.has(method));
	}

	#emitPreviewChanged(): void
	{
		this.emit('previewChanged', {
			preview: this.#model.state.preview,
			pending: this.#model.state.pending,
			error: this.#model.state.error,
		});
	}

	#render(): void
	{
		const { state } = this.#model;
		if (state.enabled && state.preview !== null)
		{
			this.#excludedHint = state.preview.excludedCount;
		}
		const excludedCount = state.enabled
			? state.preview?.excludedCount ?? 0
			: this.#excludedHint
		;
		this.#switcher.check(state.enabled, false);
		this.#ui.option.setAttribute('aria-expanded', String(state.enabled));
		this.#ui.transfer.setAttribute('aria-expanded', String(state.enabled));
		this.#ui.transfer.textContent = getMessage('SIGN_B2E_HAND_OUT_RECIPIENTS_TRANSFER_COUNT', {
			'#COUNT#': String(excludedCount),
		});
		this.#ui.transfer.hidden = !this.#excludeRejected || state.includeExcluded || excludedCount === 0;
		this.#ui.panel.hidden = !state.enabled;
		this.#renderPreview();
		this.#renderDeliveryMethods();
	}

	#renderPreview(): void
	{
		Dom.clean(this.#ui.preview);
		this.#ui.preview.hidden = true;
		this.#updateSourceTagTitles(null);
		const { state } = this.#model;
		if (!state.enabled)
		{
			return;
		}

		if (state.pending)
		{
			this.#appendMessage('SIGN_B2E_HAND_OUT_RECIPIENTS_PENDING', 'sign-hand-out-recipients-pending');
		}
		else if (state.error !== null)
		{
			this.#appendMessage('SIGN_B2E_HAND_OUT_RECIPIENTS_ERROR', 'sign-hand-out-recipients-error', '--error');
		}
		else if (state.preview !== null)
		{
			this.#updateSourceTagTitles(state.preview);
			this.#renderExcludedChip(state.preview);
			const overlapMessage = this.#getOverlapMessage(state.preview);
			if (overlapMessage !== null)
			{
				const message = createElement(
					'div',
					'sign-b2e-hand-out-recipients__message',
					'sign-hand-out-recipients-overlap',
				);
				message.textContent = overlapMessage;
				this.#ui.preview.append(message);
			}

			if (state.preview.handOutCount === 0)
			{
				this.#appendMessage('SIGN_B2E_HAND_OUT_RECIPIENTS_EMPTY', 'sign-hand-out-recipients-empty');
			}
		}
		else if (
			this.#model.getCompositionInput().signers.length === 0
			&& state.recipients.length === 0
			&& !state.includeExcluded
		)
		{
			this.#appendMessage('SIGN_B2E_HAND_OUT_RECIPIENTS_EMPTY', 'sign-hand-out-recipients-empty');
		}

		this.#ui.preview.hidden = this.#ui.preview.childElementCount === 0;
	}

	#getOverlapMessage(preview: PreviewResponse): string | null
	{
		const { overlapCount, overlapNames } = preview;
		if (!Number.isInteger(overlapCount) || overlapCount <= 0)
		{
			return null;
		}

		const sampleSize = overlapCount === 2 ? 2 : 1;
		const hasValidNames = Array.isArray(overlapNames)
			&& overlapNames.length === sampleSize
			&& [...overlapNames].every((name) => Type.isString(name) && /\S/.test(name))
		;
		const replacements: Record<string, string> = { '#COUNT#': String(overlapCount) };
		let template = Loc.getMessagePlural('SIGN_B2E_HAND_OUT_RECIPIENTS_OVERLAP_COUNT', overlapCount) ?? '';
		if (hasValidNames)
		{
			replacements['#USER_NAME#'] = overlapNames[0];
			if (overlapCount === 1)
			{
				template = getMessage('SIGN_B2E_HAND_OUT_RECIPIENTS_OVERLAP_ONE');
			}
			else if (overlapCount === 2)
			{
				replacements['#SECOND_USER_NAME#'] = overlapNames[1];
				template = getMessage('SIGN_B2E_HAND_OUT_RECIPIENTS_OVERLAP_TWO');
			}
			else
			{
				const remainingCount = overlapCount - 1;
				replacements['#COUNT#'] = String(remainingCount);
				template = Loc.getMessagePlural('SIGN_B2E_HAND_OUT_RECIPIENTS_OVERLAP_MANY', remainingCount) ?? '';
			}
		}

		return template.replaceAll(/#(?:USER_NAME|SECOND_USER_NAME|COUNT)#/g, (placeholder) => replacements[placeholder]);
	}

	#updateSourceTagTitles(preview: PreviewResponse | null): void
	{
		const chips = preview?.chips ?? [];
		this.#selector.getTags().forEach((tag) => {
			if (!this.#tagTitles.has(tag))
			{
				this.#tagTitles.set(tag, tag.getTitle());
			}

			const title = this.#tagTitles.get(tag) ?? '';
			const chip = chips.find((candidate) => selectionsAreEqual(
				{ entityType: tag.getEntityId(), entityId: tag.getId() },
				candidate,
			));
			const sourceCount = chip === undefined
				? ''
				: getMessage('SIGN_B2E_HAND_OUT_RECIPIENTS_SOURCE_COUNT', {
					'#EFFECTIVE#': String(chip.effective),
					'#TOTAL#': String(chip.total),
				})
			;
			tag.setTitle(sourceCount === '' ? title : `${title} · ${sourceCount}`);
		});
		this.#selector.updateTags();
	}

	#renderExcludedChip(preview: PreviewResponse): void
	{
		if (!this.#model.state.includeExcluded || preview.excludedChip === null)
		{
			return;
		}

		const chip = createElement('span', 'sign-b2e-hand-out-recipients__excluded-chip', 'sign-hand-out-recipients-excluded-chip');
		const label = createElement('span', 'sign-b2e-hand-out-recipients__excluded-label');
		label.textContent = getMessage('SIGN_B2E_HAND_OUT_RECIPIENTS_EXCLUDED', {
			'#EFFECTIVE#': String(preview.excludedChip.effective),
			'#TOTAL#': String(preview.excludedChip.total),
		});
		const remove = createElement('button', 'sign-b2e-hand-out-recipients__excluded-remove', 'sign-hand-out-recipients-excluded-remove');
		remove.type = 'button';
		remove.textContent = '×';
		remove.setAttribute('aria-label', getMessage('SIGN_B2E_HAND_OUT_RECIPIENTS_EXCLUDED_REMOVE'));
		Event.bindOnce(remove, 'click', () => {
			void this.#runTransition(() => this.#model.removeExcluded(), true);
		});
		chip.append(label, remove);
		this.#ui.preview.append(chip);
	}

	#appendMessage(
		key: string,
		testId: string,
		modifier: string = '',
		replacements: Record<string, string> | null = null,
	): void
	{
		const message = createElement('div', `sign-b2e-hand-out-recipients__message ${modifier}`.trim(), testId);
		message.textContent = getMessage(key, replacements);
		this.#ui.preview.append(message);
	}

	#renderDeliveryMethods(): void
	{
		Dom.clean(this.#ui.delivery);
		const availableMethods = this.#getAvailableDeliveryMethods();
		if (
			!this.#model.state.enabled
			|| this.#model.state.preview === null
			|| this.#model.state.preview.handOutCount === 0
			|| availableMethods.length === 1
		)
		{
			this.#ui.delivery.hidden = true;

			return;
		}

		this.#ui.delivery.hidden = false;
		const legend = createElement('legend', 'sign-b2e-hand-out-recipients__delivery-label');
		legend.textContent = getMessage('SIGN_B2E_HAND_OUT_RECIPIENTS_DELIVERY_LABEL');
		this.#ui.delivery.append(legend);
		if (availableMethods.length === 0)
		{
			const empty = createElement('div', 'sign-b2e-hand-out-recipients__message --error', 'sign-hand-out-recipients-delivery-empty');
			empty.textContent = getMessage('SIGN_B2E_HAND_OUT_RECIPIENTS_DELIVERY_EMPTY');
			this.#ui.delivery.append(empty);

			return;
		}

		availableMethods.forEach((method) => {
			const label = createElement('label', 'sign-b2e-hand-out-recipients__delivery-option');
			const input = createElement('input', 'sign-b2e-hand-out-recipients__delivery-input', `sign-hand-out-recipients-delivery-${method}`);
			input.type = 'checkbox';
			input.checked = this.#model.state.deliveryMethods.includes(method);
			const text = createElement('span', 'sign-b2e-hand-out-recipients__delivery-text');
			text.textContent = getMessage(`SIGN_B2E_HAND_OUT_RECIPIENTS_DELIVERY_${method.toUpperCase()}`);
			Event.bind(input, 'change', () => {
				const selected = new Set(this.#model.state.deliveryMethods);
				if (input.checked)
				{
					selected.add(method);
				}
				else
				{
					selected.delete(method);
				}
				this.#model.state.deliveryMethods = [...selected]
					.filter((selectedMethod) => availableMethods.includes(selectedMethod))
				;
				this.#emitChange();
			});
			label.append(input, text);
			this.#ui.delivery.append(label);
		});
	}
}

/* eslint-disable */
this.BX = this.BX || {};
this.BX.Sign = this.BX.Sign || {};
this.BX.Sign.V2 = this.BX.Sign.V2 || {};
(function (exports, main_core, main_core_events, main_popup, ui_hint) {
	'use strict';

	const defaultScheduler = {
		schedule: (callback, delay) => setTimeout(callback, delay),
		cancel: handle => clearTimeout(handle)
	};
	function selectionsAreEqual$1(left, right) {
		return left.length === right.length && left.every((selection, index) => selection.entityType === right[index].entityType && selection.entityId === right[index].entityId);
	}
	function contextsAreEqual(left, right) {
		return numberArraysAreEqual(left.documentIds, right.documentIds) && numberArraysAreEqual(left.templateIds, right.templateIds);
	}
	function numberArraysAreEqual(left, right) {
		if (left === undefined || right === undefined) {
			return left === right;
		}
		return left.length === right.length && left.every((value, index) => value === right[index]);
	}
	function copySelections(selections) {
		return selections.map(selection => ({
			...selection
		}));
	}
	function copyDocumentContext(context) {
		return {
			documentIds: context.documentIds === undefined ? undefined : [...context.documentIds],
			templateIds: context.templateIds === undefined ? undefined : [...context.templateIds]
		};
	}
	class RecipientStateModel {
		state = {
			enabled: false,
			recipients: [],
			includeExcluded: false,
			deliveryMethods: [],
			preview: null,
			pending: false,
			error: null,
			generation: 0
		};
		#previewTransport;
		#signers = [];
		#excludeRejected = false;
		#documentContext = {};
		#disposed = false;
		#previewDebounceMs;
		#scheduler;
		#scheduledPreview = null;
		#resolveScheduledPreview = null;
		constructor(previewTransport, options = {}) {
			this.#previewTransport = previewTransport;
			this.#previewDebounceMs = options.previewDebounceMs ?? 100;
			this.#scheduler = options.scheduler ?? defaultScheduler;
		}
		setContext(signers, excludeRejected, documentContext) {
			const contextChanged = !selectionsAreEqual$1(this.#signers, signers) || this.#excludeRejected !== excludeRejected || !contextsAreEqual(this.#documentContext, documentContext);
			if (!contextChanged || this.#disposed) {
				return Promise.resolve();
			}
			this.#signers = copySelections(signers);
			this.#excludeRejected = excludeRejected;
			this.#documentContext = copyDocumentContext(documentContext);
			if (!excludeRejected) {
				this.state.includeExcluded = false;
			}
			return this.#refreshPreview(false);
		}
		expand() {
			if (this.#disposed || this.state.enabled) {
				return Promise.resolve();
			}
			this.state.enabled = true;
			this.state.recipients = [];
			this.state.includeExcluded = false;
			return this.#refreshPreview(true);
		}
		collapse() {
			if (this.#disposed) {
				return;
			}
			this.state.enabled = false;
			this.state.recipients = [];
			this.state.includeExcluded = false;
			this.state.deliveryMethods = [];
			this.#invalidatePreview();
		}
		transferExcluded() {
			if (this.#disposed || !this.#excludeRejected || this.state.enabled && this.state.includeExcluded) {
				return Promise.resolve();
			}
			if (!this.state.enabled) {
				this.state.enabled = true;
				this.state.recipients = [];
				this.state.deliveryMethods = [];
			}
			this.state.includeExcluded = true;
			return this.#refreshPreview(true);
		}
		removeExcluded() {
			if (this.#disposed || !this.state.includeExcluded) {
				return Promise.resolve();
			}
			this.state.includeExcluded = false;
			return this.#refreshPreview(true);
		}
		setRecipients(recipients) {
			if (this.#disposed || selectionsAreEqual$1(this.state.recipients, recipients)) {
				return Promise.resolve();
			}
			this.state.recipients = copySelections(recipients);
			return this.#refreshPreview(false);
		}
		getCompositionInput() {
			return {
				signers: copySelections(this.#signers),
				recipients: copySelections(this.state.recipients),
				excludeRejected: this.#excludeRejected,
				includeExcluded: this.state.includeExcluded,
				enabled: this.state.enabled
			};
		}
		refresh() {
			if (this.#disposed) {
				return Promise.resolve();
			}
			return this.#refreshPreview(true);
		}
		dispose() {
			if (this.#disposed) {
				return;
			}
			this.#disposed = true;
			this.#invalidatePreview();
		}
		#refreshPreview(immediately) {
			const generation = this.#invalidatePreview();
			if (!this.state.enabled || this.#disposed || !this.#hasPreviewSubjects()) {
				return Promise.resolve();
			}
			this.state.pending = true;
			if (immediately || this.#previewDebounceMs <= 0) {
				return this.#requestPreview(generation);
			}
			return new Promise(resolve => {
				this.#resolveScheduledPreview = resolve;
				this.#scheduledPreview = this.#scheduler.schedule(() => {
					this.#scheduledPreview = null;
					this.#resolveScheduledPreview = null;
					void this.#requestPreview(generation).then(resolve);
				}, this.#previewDebounceMs);
			});
		}
		#hasPreviewSubjects() {
			return this.#signers.length > 0 || this.state.recipients.length > 0;
		}
		async #requestPreview(generation) {
			if (!this.#isCurrent(generation)) {
				return;
			}
			const request = {
				...this.getCompositionInput(),
				...copyDocumentContext(this.#documentContext)
			};
			try {
				const preview = await this.#previewTransport.preview(request);
				if (!this.#isCurrent(generation)) {
					return;
				}
				this.state.preview = preview;
				this.state.pending = false;
			} catch (error) {
				if (!this.#isCurrent(generation)) {
					return;
				}
				this.state.error = error;
				this.state.pending = false;
			}
		}
		#invalidatePreview() {
			this.#cancelScheduledPreview();
			this.state.generation += 1;
			this.state.preview = null;
			this.state.pending = false;
			this.state.error = null;
			return this.state.generation;
		}
		#cancelScheduledPreview() {
			if (this.#scheduledPreview !== null) {
				this.#scheduler.cancel(this.#scheduledPreview);
				this.#scheduledPreview = null;
			}
			this.#resolveScheduledPreview?.();
			this.#resolveScheduledPreview = null;
		}
		#isCurrent(generation) {
			return !this.#disposed && generation === this.state.generation;
		}
	}

	const KNOWN_DELIVERY_METHODS = new Set(['chat', 'archive']);
	let panelSequence = 0;
	function getMessage(key, replacements = null) {
		return main_core.Loc.getMessage(key, replacements) ?? '';
	}
	function createElement(tagName, className, testId) {
		const element = document.createElement(tagName);
		element.className = className;
		if (testId) {
			element.dataset.testId = testId;
		}
		return element;
	}
	function selectionsAreEqual(left, right) {
		return left.entityType === right.entityType && left.entityId === right.entityId;
	}
	class HandOutRecipients extends main_core_events.EventEmitter {
		#model;
		#selector;
		#switcher;
		#hintFactory;
		#fieldHint;
		#ui;
		#excludeRejected = false;
		#disposed = false;
		#syncingSelector = false;
		#lastOpener = null;
		#tagTitles = new WeakMap();
		#listeners = [];
		#excludedHint = 0;
		constructor(options = {}) {
			super();
			this.setEventNamespace('BX.Sign.V2.B2e.HandOutRecipients');
			const previewTransport = options.previewTransport ?? new BX.Sign.V2.Api().wizardRecipients;
			this.#model = new RecipientStateModel(previewTransport, {
				previewDebounceMs: options.previewDebounceMs,
				scheduler: options.previewScheduler
			});
			this.#hintFactory = options.hintFactory ?? (hintOptions => {
				const hint = ui_hint.Hint.createInstance();
				const node = hint.createNode(hintOptions.content);
				const showOnFocus = () => hint.show(node, main_core.Text.encode(hintOptions.content), false);
				const hideOnBlur = () => hint.hide(node);
				node.setAttribute('aria-label', hintOptions.ariaLabel);
				node.setAttribute('role', 'button');
				node.tabIndex = 0;
				main_core.Event.bind(node, 'focus', showOnFocus);
				main_core.Event.bind(node, 'blur', hideOnBlur);
				return {
					render: () => node,
					destroy: () => {
						const popup = main_popup.PopupManager.getPopupById(hint.id);
						main_core.Event.unbindAll(node);
						hint.hide(node);
						main_core.Dom.remove(node);
						setTimeout(() => popup?.destroy(), 0);
					}
				};
			});
			this.#ui = this.#createLayout();
			const switcherFactory = options.switcherFactory ?? (switcherOptions => {
				const SwitcherClass = BX.UI.Switcher;
				return new SwitcherClass(switcherOptions);
			});
			this.#switcher = switcherFactory({
				node: this.#ui.option,
				checked: false,
				size: 'extra-small',
				accessible: true,
				ariaLabel: getMessage('SIGN_B2E_HAND_OUT_RECIPIENTS_OPTION'),
				handlers: {
					toggled: () => {
						this.#lastOpener = this.#ui.option;
						if (this.#switcher.isChecked()) {
							void this.#expand();
						} else {
							this.#collapse();
						}
					}
				}
			});
			const selectorFactory = options.tagSelectorFactory ?? (selectorOptions => {
				const TagSelectorClass = BX.UI.EntitySelector.TagSelector;
				return new TagSelectorClass(selectorOptions);
			});
			this.#selector = selectorFactory({
				addButtonCaption: getMessage('SIGN_B2E_HAND_OUT_RECIPIENTS_FIELD_ADD'),
				addButtonCaptionMore: getMessage('SIGN_B2E_HAND_OUT_RECIPIENTS_FIELD_ADD'),
				events: {
					onTagAdd: () => this.#handleSelectorChange(),
					onTagRemove: () => this.#handleSelectorChange()
				},
				dialogOptions: {
					width: 425,
					height: 363,
					multiple: true,
					targetNode: this.#ui.selectorHost,
					context: 'sign_b2e_hand_out_recipients',
					tabs: [],
					entities: [{
						id: 'user',
						options: {
							intranetUsersOnly: true
						}
					}, {
						id: 'structure-node',
						options: {
							selectMode: 'usersAndDepartments',
							fillRecentTab: true,
							allowFlatDepartments: true
						}
					}, {
						id: 'signers-list'
					}],
					dropdownMode: false,
					hideOnDeselect: false,
					popupOptions: {
						ariaLabel: getMessage('SIGN_B2E_HAND_OUT_RECIPIENTS_FIELD_LABEL')
					}
				}
			});
			this.#selector.renderTo(this.#ui.selectorHost);
			this.#selector.getOuterContainer().dataset.testId = 'sign-hand-out-recipients-selector';
			this.#bindEvents();
			this.#render();
		}
		getLayout() {
			return this.#ui.container;
		}
		async setContext(signers, excludeRejected, documentContext) {
			if (this.#disposed) {
				return;
			}
			this.#excludeRejected = excludeRejected;
			if (!excludeRejected) {
				this.#excludedHint = 0;
			}
			await this.#runTransition(() => this.#model.setContext(signers, excludeRejected, documentContext), false);
		}
		setExcludedHint(excludedCount) {
			if (this.#disposed) {
				return;
			}
			this.#excludedHint = Number.isFinite(excludedCount) ? Math.max(0, Math.trunc(excludedCount)) : 0;
			if (!this.#model.state.enabled) {
				this.#render();
			}
		}
		getSelection() {
			return this.#model.getCompositionInput();
		}
		getDeliveryMethods() {
			return [...this.#model.state.deliveryMethods];
		}
		async refreshPreview() {
			await this.#runTransition(() => this.#model.refresh(), false);
		}
		validate() {
			const {
				state
			} = this.#model;
			const selection = this.#model.getCompositionInput();
			const isEmptyComposition = state.enabled && selection.signers.length === 0 && selection.recipients.length === 0;
			const availableMethods = new Set(this.#getAvailableDeliveryMethods());
			const hasDeliveryMethod = state.deliveryMethods.some(method => availableMethods.has(method));
			const hasEffectiveHandOut = (state.preview?.handOutCount ?? 0) > 0;
			const isValid = !state.enabled || state.preview?.canContinue === true && !state.pending && state.error === null && (!hasEffectiveHandOut || hasDeliveryMethod);
			if (isValid) {
				main_core.Dom.removeClass(this.#ui.container, '--invalid');
			} else {
				main_core.Dom.addClass(this.#ui.container, '--invalid');
			}
			const selectorContainer = this.#selector.getOuterContainer();
			main_core.Dom.toggleClass(selectorContainer, '--invalid', !isValid);
			selectorContainer.setAttribute('aria-invalid', String(!isValid));
			this.#ui.validation.textContent = !isValid && !isEmptyComposition ? getMessage('SIGN_B2E_HAND_OUT_RECIPIENTS_VALIDATION') : '';
			return isValid;
		}
		destroy() {
			if (this.#disposed) {
				return;
			}
			this.#disposed = true;
			const disposeModel = this.#model.dispose;
			disposeModel.call(this.#model);
			this.#listeners.forEach(unbind => unbind());
			this.#listeners = [];
			this.#switcher.destroy();
			this.#fieldHint.destroy();
			this.#selector.getDialog()?.destroy();
			this.unsubscribeAll();
			main_core.Dom.remove(this.#ui.container);
		}
		#createLayout() {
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
				content: fieldHintText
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
			return {
				container,
				option,
				transfer,
				panel,
				selectorHost,
				preview,
				delivery,
				validation
			};
		}
		#bindEvents() {
			this.#listen(this.#ui.transfer, 'click', () => {
				this.#lastOpener = this.#ui.transfer;
				void this.#runTransition(() => this.#model.transferExcluded(), true, true);
			});
		}
		#listen(node, eventName, listener) {
			main_core.Event.bind(node, eventName, listener);
			this.#listeners.push(() => main_core.Event.unbind(node, eventName, listener));
		}
		async #expand() {
			if (this.#model.state.enabled) {
				this.#selector.getAddButtonLink().focus();
				return;
			}
			this.#clearSelector();
			await this.#runTransition(() => this.#model.expand(), true, true);
		}
		#collapse() {
			if (this.#disposed) {
				return;
			}
			this.#clearSelector();
			this.#model.collapse();
			this.#render();
			this.#emitChange();
			this.#emitPreviewChanged();
			const focusTarget = this.#lastOpener !== null && !this.#lastOpener.hidden ? this.#lastOpener : this.#ui.option;
			focusTarget.focus();
		}
		#clearSelector() {
			this.#syncingSelector = true;
			this.#selector.removeTags();
			this.#syncingSelector = false;
		}
		#handleSelectorChange() {
			if (this.#syncingSelector || this.#disposed) {
				return;
			}
			const recipients = this.#selector.getTags().map(tag => ({
				entityType: tag.getEntityId(),
				entityId: tag.getId()
			}));
			void this.#runTransition(() => this.#model.setRecipients(recipients), true);
		}
		async #runTransition(action, emitChange, focusPanel = false) {
			if (this.#disposed) {
				return;
			}
			const generation = this.#model.state.generation;
			const transition = action();
			const transitionGeneration = this.#model.state.generation;
			const changed = generation !== this.#model.state.generation;
			this.#render();
			if (emitChange && changed) {
				this.#emitChange();
			}
			if (changed) {
				this.#emitPreviewChanged();
			}
			if (focusPanel) {
				this.#ui.panel.scrollIntoView?.({
					block: 'nearest'
				});
				this.#selector.getAddButtonLink().focus();
			}
			await transition;
			if (this.#disposed || transitionGeneration !== this.#model.state.generation) {
				return;
			}
			const deliveryChanged = this.#syncDeliveryMethods();
			this.#render();
			this.#emitPreviewChanged();
			if (deliveryChanged) {
				this.#emitChange();
			}
		}
		#emitChange() {
			this.emit('change', {
				selection: this.getSelection(),
				deliveryMethods: this.getDeliveryMethods()
			});
		}
		#syncDeliveryMethods() {
			const availableMethods = this.#getAvailableDeliveryMethods();
			const available = new Set(availableMethods);
			const selectedMethods = this.#model.state.deliveryMethods.filter(method => available.has(method));
			if (selectedMethods.length === 0 && availableMethods.length > 0) {
				selectedMethods.push(availableMethods[0]);
			}
			const changed = selectedMethods.length !== this.#model.state.deliveryMethods.length || selectedMethods.some((method, index) => method !== this.#model.state.deliveryMethods[index]);
			this.#model.state.deliveryMethods = selectedMethods;
			return changed;
		}
		#getAvailableDeliveryMethods() {
			return (this.#model.state.preview?.deliveryMethods ?? []).filter(method => KNOWN_DELIVERY_METHODS.has(method));
		}
		#emitPreviewChanged() {
			this.emit('previewChanged', {
				preview: this.#model.state.preview,
				pending: this.#model.state.pending,
				error: this.#model.state.error
			});
		}
		#render() {
			const {
				state
			} = this.#model;
			if (state.enabled && state.preview !== null) {
				this.#excludedHint = state.preview.excludedCount;
			}
			const excludedCount = state.enabled ? state.preview?.excludedCount ?? 0 : this.#excludedHint;
			this.#switcher.check(state.enabled, false);
			this.#ui.option.setAttribute('aria-expanded', String(state.enabled));
			this.#ui.transfer.setAttribute('aria-expanded', String(state.enabled));
			this.#ui.transfer.textContent = getMessage('SIGN_B2E_HAND_OUT_RECIPIENTS_TRANSFER_COUNT', {
				'#COUNT#': String(excludedCount)
			});
			this.#ui.transfer.hidden = !this.#excludeRejected || state.includeExcluded || excludedCount === 0;
			this.#ui.panel.hidden = !state.enabled;
			this.#renderPreview();
			this.#renderDeliveryMethods();
		}
		#renderPreview() {
			main_core.Dom.clean(this.#ui.preview);
			this.#ui.preview.hidden = true;
			this.#updateSourceTagTitles(null);
			const {
				state
			} = this.#model;
			if (!state.enabled) {
				return;
			}
			if (state.pending) {
				this.#appendMessage('SIGN_B2E_HAND_OUT_RECIPIENTS_PENDING', 'sign-hand-out-recipients-pending');
			} else if (state.error !== null) {
				this.#appendMessage('SIGN_B2E_HAND_OUT_RECIPIENTS_ERROR', 'sign-hand-out-recipients-error', '--error');
			} else if (state.preview !== null) {
				this.#updateSourceTagTitles(state.preview);
				this.#renderExcludedChip(state.preview);
				const overlapMessage = this.#getOverlapMessage(state.preview);
				if (overlapMessage !== null) {
					const message = createElement('div', 'sign-b2e-hand-out-recipients__message', 'sign-hand-out-recipients-overlap');
					message.textContent = overlapMessage;
					this.#ui.preview.append(message);
				}
				if (state.preview.handOutCount === 0) {
					this.#appendMessage('SIGN_B2E_HAND_OUT_RECIPIENTS_EMPTY', 'sign-hand-out-recipients-empty');
				}
			} else if (this.#model.getCompositionInput().signers.length === 0 && state.recipients.length === 0 && !state.includeExcluded) {
				this.#appendMessage('SIGN_B2E_HAND_OUT_RECIPIENTS_EMPTY', 'sign-hand-out-recipients-empty');
			}
			this.#ui.preview.hidden = this.#ui.preview.childElementCount === 0;
		}
		#getOverlapMessage(preview) {
			const {
				overlapCount,
				overlapNames
			} = preview;
			if (!Number.isInteger(overlapCount) || overlapCount <= 0) {
				return null;
			}
			const sampleSize = overlapCount === 2 ? 2 : 1;
			const hasValidNames = Array.isArray(overlapNames) && overlapNames.length === sampleSize && [...overlapNames].every(name => main_core.Type.isString(name) && /\S/.test(name));
			const replacements = {
				'#COUNT#': String(overlapCount)
			};
			let template = main_core.Loc.getMessagePlural('SIGN_B2E_HAND_OUT_RECIPIENTS_OVERLAP_COUNT', overlapCount) ?? '';
			if (hasValidNames) {
				replacements['#USER_NAME#'] = overlapNames[0];
				if (overlapCount === 1) {
					template = getMessage('SIGN_B2E_HAND_OUT_RECIPIENTS_OVERLAP_ONE');
				} else if (overlapCount === 2) {
					replacements['#SECOND_USER_NAME#'] = overlapNames[1];
					template = getMessage('SIGN_B2E_HAND_OUT_RECIPIENTS_OVERLAP_TWO');
				} else {
					const remainingCount = overlapCount - 1;
					replacements['#COUNT#'] = String(remainingCount);
					template = main_core.Loc.getMessagePlural('SIGN_B2E_HAND_OUT_RECIPIENTS_OVERLAP_MANY', remainingCount) ?? '';
				}
			}
			return template.replaceAll(/#(?:USER_NAME|SECOND_USER_NAME|COUNT)#/g, placeholder => replacements[placeholder]);
		}
		#updateSourceTagTitles(preview) {
			const chips = preview?.chips ?? [];
			this.#selector.getTags().forEach(tag => {
				if (!this.#tagTitles.has(tag)) {
					this.#tagTitles.set(tag, tag.getTitle());
				}
				const title = this.#tagTitles.get(tag) ?? '';
				const chip = chips.find(candidate => selectionsAreEqual({
					entityType: tag.getEntityId(),
					entityId: tag.getId()
				}, candidate));
				const sourceCount = chip === undefined ? '' : getMessage('SIGN_B2E_HAND_OUT_RECIPIENTS_SOURCE_COUNT', {
					'#EFFECTIVE#': String(chip.effective),
					'#TOTAL#': String(chip.total)
				});
				tag.setTitle(sourceCount === '' ? title : `${title} · ${sourceCount}`);
			});
			this.#selector.updateTags();
		}
		#renderExcludedChip(preview) {
			if (!this.#model.state.includeExcluded || preview.excludedChip === null) {
				return;
			}
			const chip = createElement('span', 'sign-b2e-hand-out-recipients__excluded-chip', 'sign-hand-out-recipients-excluded-chip');
			const label = createElement('span', 'sign-b2e-hand-out-recipients__excluded-label');
			label.textContent = getMessage('SIGN_B2E_HAND_OUT_RECIPIENTS_EXCLUDED', {
				'#EFFECTIVE#': String(preview.excludedChip.effective),
				'#TOTAL#': String(preview.excludedChip.total)
			});
			const remove = createElement('button', 'sign-b2e-hand-out-recipients__excluded-remove', 'sign-hand-out-recipients-excluded-remove');
			remove.type = 'button';
			remove.textContent = '×';
			remove.setAttribute('aria-label', getMessage('SIGN_B2E_HAND_OUT_RECIPIENTS_EXCLUDED_REMOVE'));
			main_core.Event.bindOnce(remove, 'click', () => {
				void this.#runTransition(() => this.#model.removeExcluded(), true);
			});
			chip.append(label, remove);
			this.#ui.preview.append(chip);
		}
		#appendMessage(key, testId, modifier = '', replacements = null) {
			const message = createElement('div', `sign-b2e-hand-out-recipients__message ${modifier}`.trim(), testId);
			message.textContent = getMessage(key, replacements);
			this.#ui.preview.append(message);
		}
		#renderDeliveryMethods() {
			main_core.Dom.clean(this.#ui.delivery);
			const availableMethods = this.#getAvailableDeliveryMethods();
			if (!this.#model.state.enabled || this.#model.state.preview === null || this.#model.state.preview.handOutCount === 0 || availableMethods.length === 1) {
				this.#ui.delivery.hidden = true;
				return;
			}
			this.#ui.delivery.hidden = false;
			const legend = createElement('legend', 'sign-b2e-hand-out-recipients__delivery-label');
			legend.textContent = getMessage('SIGN_B2E_HAND_OUT_RECIPIENTS_DELIVERY_LABEL');
			this.#ui.delivery.append(legend);
			if (availableMethods.length === 0) {
				const empty = createElement('div', 'sign-b2e-hand-out-recipients__message --error', 'sign-hand-out-recipients-delivery-empty');
				empty.textContent = getMessage('SIGN_B2E_HAND_OUT_RECIPIENTS_DELIVERY_EMPTY');
				this.#ui.delivery.append(empty);
				return;
			}
			availableMethods.forEach(method => {
				const label = createElement('label', 'sign-b2e-hand-out-recipients__delivery-option');
				const input = createElement('input', 'sign-b2e-hand-out-recipients__delivery-input', `sign-hand-out-recipients-delivery-${method}`);
				input.type = 'checkbox';
				input.checked = this.#model.state.deliveryMethods.includes(method);
				const text = createElement('span', 'sign-b2e-hand-out-recipients__delivery-text');
				text.textContent = getMessage(`SIGN_B2E_HAND_OUT_RECIPIENTS_DELIVERY_${method.toUpperCase()}`);
				main_core.Event.bind(input, 'change', () => {
					const selected = new Set(this.#model.state.deliveryMethods);
					if (input.checked) {
						selected.add(method);
					} else {
						selected.delete(method);
					}
					this.#model.state.deliveryMethods = [...selected].filter(selectedMethod => availableMethods.includes(selectedMethod));
					this.#emitChange();
				});
				label.append(input, text);
				this.#ui.delivery.append(label);
			});
		}
	}

	exports.HandOutRecipients = HandOutRecipients;
	exports.RecipientStateModel = RecipientStateModel;

})(this.BX.Sign.V2.B2e = this.BX.Sign.V2.B2e || {}, BX, BX.Event, BX.Main, BX.UI);
//# sourceMappingURL=hand-out-recipients.bundle.js.map

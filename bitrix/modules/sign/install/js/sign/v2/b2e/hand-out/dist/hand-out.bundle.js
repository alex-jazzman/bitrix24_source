/* eslint-disable */
this.BX = this.BX || {};
this.BX.Sign = this.BX.Sign || {};
this.BX.Sign.V2 = this.BX.Sign.V2 || {};
(function (exports, main_core, ui_a11y, ui_buttons, ui_notification, ui_system_dialog, ui_vue3, ui_vue3_mixins_locMixin, ui_vue3_pinia, sign_v2_api, ui_system_alert, ui_system_alert_vue, ui_system_typography_vue, ui_system_checkbox, ui_system_checkbox_vue, ui_entitySelector, ui_system_chip_vue, ui_vue3_components_button) {
	'use strict';

	const useHandOutStore = ui_vue3_pinia.defineStore('signB2eHandOut', {
		state: () => ({
			preselectedRecipients: [],
			preselectedDocuments: [],
			recipients: [],
			documents: [],
			chatDelivery: true,
			archiveDelivery: false,
			recipientCount: 0,
			documentCount: 0,
			hasVolume: false,
			volumePending: false,
			warnings: [],
			running: false,
			errorMessage: null
		}),
		getters: {
			recipientEntities: state => state.recipients.map(recipient => ({
				entityType: recipient.entityType,
				entityId: recipient.entityId
			})),
			templateIds: state => {
				const templateIds = new Set();
				state.documents.forEach(document => {
					document.templateIds.forEach(templateId => templateIds.add(templateId));
				});
				return [...templateIds];
			},
			deliveryMethods: state => {
				const deliveryMethods = [];
				if (state.chatDelivery) {
					deliveryMethods.push('chat');
				}
				if (state.archiveDelivery) {
					deliveryMethods.push('archive');
				}
				return deliveryMethods;
			},
			canRun: state => state.recipients.length > 0 && state.documents.length > 0 && (state.chatDelivery || state.archiveDelivery) && !state.running
		},
		actions: {
			setPreselectedRecipients(preselectedRecipients) {
				this.preselectedRecipients = preselectedRecipients;
			},
			setPreselectedDocuments(preselectedDocuments) {
				this.preselectedDocuments = preselectedDocuments;
			},
			setRecipients(recipients) {
				this.recipients = recipients;
				this.dropVolume();
			},
			setDocuments(documents) {
				this.documents = documents;
				this.dropVolume();
			},
			dropVolume() {
				this.recipientCount = 0;
				this.documentCount = 0;
				this.hasVolume = false;
				this.volumePending = false;
				this.warnings = [];
			},
			setVolumePending(volumePending) {
				this.volumePending = volumePending;
			},
			setVolume(volume) {
				this.recipientCount = volume.recipientCount;
				this.documentCount = volume.documentCount;
				this.warnings = volume.warnings;
				this.hasVolume = true;
				this.volumePending = false;
			},
			setRunning(running) {
				this.running = running;
			},
			setErrorMessage(errorMessage) {
				this.errorMessage = errorMessage;
			}
		}
	});

	const DeliveryField = ui_vue3.defineComponent({
		name: 'SignB2eHandOutDeliveryField',
		components: {
			Checkbox: ui_system_checkbox_vue.Checkbox,
			TextSm: ui_system_typography_vue.TextSm
		},
		setup() {
			return {
				CheckboxSize: ui_system_checkbox.CheckboxSize
			};
		},
		data() {
			return {
				chatInputId: `sign-b2e-hand-out-delivery-chat-${main_core.Text.getRandom()}`,
				archiveInputId: `sign-b2e-hand-out-delivery-archive-${main_core.Text.getRandom()}`,
				labelId: `sign-b2e-hand-out-delivery-label-${main_core.Text.getRandom()}`
			};
		},
		computed: {
			...ui_vue3_pinia.mapWritableState(useHandOutStore, ['chatDelivery', 'archiveDelivery'])
		},
		template: `
		<div
			class="sign-b2e-hand-out-field"
			role="group"
			:aria-labelledby="labelId"
			data-testid="sign-b2e-hand-out-delivery"
		>
			<TextSm tag="div" :id="labelId" class="sign-b2e-hand-out-field__label">
				{{ loc('SIGN_B2E_HAND_OUT_DELIVERY_LABEL') }}
			</TextSm>
			<div class="sign-b2e-hand-out-delivery__option">
				<Checkbox
					v-model="chatDelivery"
					:id="chatInputId"
					:size="CheckboxSize.Md"
					data-testid="sign-b2e-hand-out-delivery-chat"
				/>
				<TextSm tag="label" :for="chatInputId" class="sign-b2e-hand-out-delivery__label">
					{{ loc('SIGN_B2E_HAND_OUT_DELIVERY_CHAT') }}
				</TextSm>
			</div>
			<div class="sign-b2e-hand-out-delivery__option">
				<Checkbox
					v-model="archiveDelivery"
					:id="archiveInputId"
					:size="CheckboxSize.Md"
					data-testid="sign-b2e-hand-out-delivery-archive"
				/>
				<TextSm tag="label" :for="archiveInputId" class="sign-b2e-hand-out-delivery__label">
					{{ loc('SIGN_B2E_HAND_OUT_DELIVERY_ARCHIVE') }}
				</TextSm>
			</div>
		</div>
	`
	});

	const DOCUMENT_ENTITY_ID = 'sign-template';
	const DOCUMENT_SET_ENTITY_TYPE = 'folder';
	const RECIPIENT_SIGNERS_LIST_ENTITY_ID = 'signers-list';
	const RECIPIENT_ENTITIES = [{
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
		id: RECIPIENT_SIGNERS_LIST_ENTITY_ID
	}];

	const SELECTOR_WIDTH = 425;
	const SELECTOR_HEIGHT = 363;
	const SELECT_PHRASE = 'SIGN_B2E_HAND_OUT_FIELD_SELECT';
	const ADD_PHRASE = 'SIGN_B2E_HAND_OUT_FIELD_ADD';
	const SelectorField = ui_vue3.defineComponent({
		name: 'SignB2eHandOutSelectorField',
		components: {
			Chip: ui_system_chip_vue.Chip,
			TextSm: ui_system_typography_vue.TextSm,
			UiButton: ui_vue3_components_button.Button
		},
		props: {
			testId: {
				type: String,
				required: true
			},
			selectorContext: {
				type: String,
				required: true
			},
			entities: {
				type: Array,
				required: true
			},
			preselected: {
				type: Array,
				required: true
			},
			chips: {
				type: Array,
				required: true
			},
			labelPhrase: {
				type: String,
				required: true
			},
			selectorAriaPhrase: {
				type: String,
				required: true
			},
			selectAriaPhrase: {
				type: String,
				required: true
			},
			addAriaPhrase: {
				type: String,
				required: true
			}
		},
		emits: ['change'],
		setup() {
			return {
				AirButtonStyle: ui_vue3_components_button.AirButtonStyle,
				ButtonSize: ui_vue3_components_button.ButtonSize,
				ChipDesign: ui_system_chip_vue.ChipDesign,
				ChipSize: ui_system_chip_vue.ChipSize
			};
		},
		data() {
			return {
				selector: null,
				labelId: `${this.testId}-label-${main_core.Text.getRandom()}`
			};
		},
		computed: {
			addButtonText() {
				return main_core.Loc.getMessage(this.chips.length === 0 ? SELECT_PHRASE : ADD_PHRASE) ?? '';
			},
			addButtonAriaLabel() {
				return main_core.Loc.getMessage(this.chips.length === 0 ? this.selectAriaPhrase : this.addAriaPhrase) ?? '';
			}
		},
		watch: {
			addButtonAriaLabel() {
				this.applyAddButtonLabel();
			},
			async chips() {
				await this.$nextTick();
				this.selector?.adjustPosition();
			}
		},
		async mounted() {
			this.selector = ui_vue3.markRaw(new ui_entitySelector.Dialog({
				targetNode: this.$refs.field,
				context: this.selectorContext,
				entities: this.entities,
				preselectedItems: this.preselected,
				ariaLabel: main_core.Loc.getMessage(this.selectorAriaPhrase) ?? '',
				width: SELECTOR_WIDTH,
				height: SELECTOR_HEIGHT,
				multiple: true,
				enableSearch: true,
				hideOnDeselect: true,
				events: {
					onLoad: () => this.emitSelection(),
					'Item:onSelect': () => this.emitSelection(),
					'Item:onDeselect': () => this.emitSelection()
				}
			}));
			await this.$nextTick();
			this.applyAddButtonLabel();
		},
		beforeUnmount() {
			this.selector?.destroy();
			this.selector = null;
		},
		methods: {
			handleAdd() {
				this.selector?.show();
			},
			handleRemove(chip) {
				this.selector?.getItem(chip.itemId)?.deselect();
				this.getAddButtonNode()?.focus();
			},
			emitSelection() {
				this.$emit('change', this.selector?.getSelectedItems() ?? []);
			},
			getAddButtonNode() {
				return this.$refs.anchor?.querySelector('button') ?? null;
			},
			applyAddButtonLabel() {
				const button = this.getAddButtonNode();
				if (button !== null) {
					main_core.Dom.attr(button, 'aria-label', this.addButtonAriaLabel);
				}
			}
		},
		template: `
		<div
			class="sign-b2e-hand-out-field"
			role="group"
			:aria-labelledby="labelId"
			:data-testid="testId"
		>
			<TextSm tag="div" :id="labelId" class="sign-b2e-hand-out-field__label">
				{{ loc(labelPhrase) }}
			</TextSm>
			<div ref="field" class="sign-b2e-hand-out-field__body">
				<Chip
					v-for="chip in chips"
					:key="chip.key"
					:text="chip.text"
					:design="ChipDesign.Outline"
					:size="ChipSize.Md"
					with-clear
					trimmable
					tabindex="-1"
					@clear="handleRemove(chip)"
				/>
				<div ref="anchor" class="sign-b2e-hand-out-field__action">
					<UiButton
						:text="addButtonText"
						:size="ButtonSize.SMALL"
						:style="AirButtonStyle.PLAIN_ACCENT"
						:dataset="{ testid: testId + '-add' }"
						@click="handleAdd"
					/>
				</div>
			</div>
		</div>
	`
	});

	const TEST_ID$1 = 'sign-b2e-hand-out-documents';
	const SELECTOR_CONTEXT$1 = 'sign_b2e_hand_out_documents';
	const ENTITIES = [{
		id: DOCUMENT_ENTITY_ID
	}];
	const DocumentsField = ui_vue3.defineComponent({
		name: 'SignB2eHandOutDocumentsField',
		components: {
			SelectorField
		},
		setup() {
			return {
				TEST_ID: TEST_ID$1,
				SELECTOR_CONTEXT: SELECTOR_CONTEXT$1,
				ENTITIES
			};
		},
		computed: {
			...ui_vue3_pinia.mapState(useHandOutStore, ['documents', 'preselectedDocuments']),
			chips() {
				return this.documents.map(document => ({
					key: String(document.id),
					text: getChipText(document),
					itemId: [DOCUMENT_ENTITY_ID, document.id]
				}));
			}
		},
		methods: {
			...ui_vue3_pinia.mapActions(useHandOutStore, ['setDocuments']),
			handleChange(items) {
				this.setDocuments(items.map(item => toDocumentEntry(item)));
			}
		},
		template: `
		<SelectorField
			:test-id="TEST_ID"
			:selector-context="SELECTOR_CONTEXT"
			:entities="ENTITIES"
			:preselected="preselectedDocuments"
			:chips="chips"
			label-phrase="SIGN_B2E_HAND_OUT_DOCUMENTS_LABEL"
			selector-aria-phrase="SIGN_B2E_HAND_OUT_DOCUMENTS_SELECTOR_ARIA"
			select-aria-phrase="SIGN_B2E_HAND_OUT_DOCUMENTS_SELECT_ARIA"
			add-aria-phrase="SIGN_B2E_HAND_OUT_DOCUMENTS_ADD_ARIA"
			@change="handleChange"
		/>
	`
	});
	function getChipText(document) {
		if (!document.isSet) {
			return document.title;
		}
		return main_core.Loc.getMessage('SIGN_B2E_HAND_OUT_DOCUMENT_SET', {
			'#TITLE#': document.title,
			'#COUNT#': String(document.templateCount)
		}) ?? document.title;
	}
	function toDocumentEntry(item) {
		const customData = item.getCustomData();
		const templateIds = customData.get('templateIds') ?? [];
		return {
			id: item.getId(),
			title: item.getTitle(),
			templateIds,
			templateCount: customData.get('templateCount') ?? templateIds.length,
			isSet: item.getEntityType() === DOCUMENT_SET_ENTITY_TYPE
		};
	}

	const TEST_ID = 'sign-b2e-hand-out-recipients';
	const SELECTOR_CONTEXT = 'sign_b2e_hand_out_recipients';
	const RecipientsField = ui_vue3.defineComponent({
		name: 'SignB2eHandOutRecipientsField',
		components: {
			SelectorField
		},
		setup() {
			return {
				TEST_ID,
				SELECTOR_CONTEXT,
				RECIPIENT_ENTITIES
			};
		},
		computed: {
			...ui_vue3_pinia.mapState(useHandOutStore, ['recipients', 'preselectedRecipients']),
			chips() {
				return this.recipients.map(recipient => ({
					key: `${recipient.entityType}:${recipient.entityId}`,
					text: recipient.title,
					itemId: [recipient.entityType, recipient.entityId]
				}));
			}
		},
		methods: {
			...ui_vue3_pinia.mapActions(useHandOutStore, ['setRecipients']),
			handleChange(items) {
				this.setRecipients(items.map(item => ({
					entityType: item.getEntityId(),
					entityId: item.getId(),
					title: item.getTitle()
				})));
			}
		},
		template: `
		<SelectorField
			:test-id="TEST_ID"
			:selector-context="SELECTOR_CONTEXT"
			:entities="RECIPIENT_ENTITIES"
			:preselected="preselectedRecipients"
			:chips="chips"
			label-phrase="SIGN_B2E_HAND_OUT_RECIPIENTS_LABEL"
			selector-aria-phrase="SIGN_B2E_HAND_OUT_RECIPIENTS_SELECTOR_ARIA"
			select-aria-phrase="SIGN_B2E_HAND_OUT_RECIPIENTS_SELECT_ARIA"
			add-aria-phrase="SIGN_B2E_HAND_OUT_RECIPIENTS_ADD_ARIA"
			@change="handleChange"
		/>
	`
	});

	const HandOutPopup = ui_vue3.defineComponent({
		name: 'SignB2eHandOutPopup',
		components: {
			Alert: ui_system_alert_vue.Alert,
			DeliveryField,
			DocumentsField,
			RecipientsField,
			TextSm: ui_system_typography_vue.TextSm
		},
		props: {
			submitHintId: {
				type: String,
				required: true
			}
		},
		setup() {
			return {
				AlertDesign: ui_system_alert.AlertDesign
			};
		},
		computed: {
			...ui_vue3_pinia.mapState(useHandOutStore, ['recipients', 'documents', 'chatDelivery', 'archiveDelivery', 'recipientCount', 'documentCount', 'hasVolume', 'volumePending', 'warnings', 'running', 'canRun', 'errorMessage']),
			volumeText() {
				return main_core.Loc.getMessage('SIGN_B2E_HAND_OUT_VOLUME', {
					'#DOCUMENTS#': countOf('SIGN_B2E_HAND_OUT_VOLUME_DOCUMENTS', this.documentCount),
					'#RECIPIENTS#': countOf('SIGN_B2E_HAND_OUT_VOLUME_RECIPIENTS', this.recipientCount)
				}) ?? '';
			},
			pendingText() {
				return main_core.Loc.getMessage('SIGN_B2E_HAND_OUT_VOLUME_PENDING') ?? '';
			},
			submitHintText() {
				if (this.canRun || this.running) {
					return '';
				}
				const conditions = [];
				if (this.recipients.length === 0) {
					conditions.push(main_core.Loc.getMessage('SIGN_B2E_HAND_OUT_SUBMIT_HINT_RECIPIENTS') ?? '');
				}
				if (this.documents.length === 0) {
					conditions.push(main_core.Loc.getMessage('SIGN_B2E_HAND_OUT_SUBMIT_HINT_DOCUMENTS') ?? '');
				}
				if (!this.chatDelivery && !this.archiveDelivery) {
					conditions.push(main_core.Loc.getMessage('SIGN_B2E_HAND_OUT_SUBMIT_HINT_DELIVERY') ?? '');
				}
				return main_core.Loc.getMessage('SIGN_B2E_HAND_OUT_SUBMIT_HINT', {
					'#CONDITIONS#': conditions.join(', ')
				}) ?? '';
			}
		},
		watch: {
			volumePending(volumePending) {
				if (volumePending) {
					ui_a11y.LiveAnnouncer.announce(this.pendingText);
				}
			},
			hasVolume(hasVolume) {
				if (!hasVolume) {
					return;
				}
				ui_a11y.LiveAnnouncer.announce(this.volumeText);
				this.warnings.forEach(warning => ui_a11y.LiveAnnouncer.announce(warning.message));
			},
			running(running) {
				if (running) {
					ui_a11y.LiveAnnouncer.announce(main_core.Loc.getMessage('SIGN_B2E_HAND_OUT_RUNNING') ?? '');
				}
			},
			errorMessage(errorMessage) {
				if (errorMessage !== null) {
					ui_a11y.LiveAnnouncer.announce(errorMessage, 'assertive');
				}
			}
		},
		template: `
		<div class="sign-b2e-hand-out__form" data-testid="sign-b2e-hand-out">
			<RecipientsField/>
			<DocumentsField/>
			<DeliveryField/>
			<TextSm
				v-if="volumePending"
				class="sign-b2e-hand-out__volume"
				data-testid="sign-b2e-hand-out-volume-pending"
			>{{ pendingText }}</TextSm>
			<TextSm
				v-else-if="hasVolume"
				class="sign-b2e-hand-out__volume"
				data-testid="sign-b2e-hand-out-volume"
			>{{ volumeText }}</TextSm>
			<Alert
				v-for="warning in warnings"
				:key="warning.code"
				:design="AlertDesign.tintedWarning"
				data-testid="sign-b2e-hand-out-warning"
			>{{ warning.message }}</Alert>
			<Alert
				v-if="errorMessage"
				:design="AlertDesign.tintedAlert"
				data-testid="sign-b2e-hand-out-error"
			>{{ errorMessage }}</Alert>
			<TextSm
				tag="span"
				:id="submitHintId"
				class="sign-b2e-hand-out__hint"
				data-testid="sign-b2e-hand-out-submit-hint"
			>{{ submitHintText }}</TextSm>
		</div>
	`
	});
	function countOf(messageId, count) {
		return main_core.Loc.getMessagePlural(messageId, count, {
			'#COUNT#': String(count)
		}) ?? '';
	}

	const VOLUME_DELAY = 400;
	function openHandOutPopup(options = {}) {
		return new HandOutDialog(options).open();
	}
	class HandOutDialog {
		#options;
		#api = new sign_v2_api.Api();
		#pinia = ui_vue3_pinia.createPinia();
		#app = null;
		#dialog = null;
		#content = null;
		#focusTrap = null;
		#submitButton = null;
		#submitHintId = `sign-b2e-hand-out-submit-hint-${main_core.Text.getRandom()}`;
		#unsubscribeStore = null;
		#resolve = null;
		#operationId = null;
		#volumeSignature = '';
		#volumeTimeout = null;
		#volumeInFlight = false;
		constructor(options) {
			this.#options = options;
		}
		open() {
			return new Promise(resolve => {
				this.#resolve = resolve;
				this.#prefill();
				this.#dialog = new ui_system_dialog.Dialog({
					title: main_core.Loc.getMessage('SIGN_B2E_HAND_OUT_TITLE') ?? '',
					subtitle: main_core.Loc.getMessage('SIGN_B2E_HAND_OUT_DESCRIPTION') ?? '',
					content: this.#mountContent(),
					hasOverlay: true,
					leftButtons: [this.#createSubmitButton(), this.#createCancelButton()]
				});
				this.#dialog.subscribe('onAfterShow', () => this.#nameAndTrapDialog());
				this.#dialog.subscribe('onAfterHide', () => this.#destroy());
				this.#subscribeStore();
				this.#dialog.show();
			});
		}
		#prefill() {
			const store = this.#getStore();
			const signersListId = this.#options.signersListId ?? 0;
			const templateIds = this.#options.templateIds ?? [];
			if (signersListId > 0) {
				store.setPreselectedRecipients([[RECIPIENT_SIGNERS_LIST_ENTITY_ID, signersListId]]);
			}
			store.setPreselectedDocuments(templateIds.map(templateId => [DOCUMENT_ENTITY_ID, templateId]));
		}
		#mountContent() {
			const content = main_core.Tag.render`<div class="sign-b2e-hand-out --ui-context-content-light"></div>`;
			this.#content = content;
			this.#app = ui_vue3.BitrixVue.createApp(HandOutPopup, {
				submitHintId: this.#submitHintId
			});
			this.#app.use(this.#pinia);
			this.#app.mixin(ui_vue3_mixins_locMixin.locMixin);
			this.#app.mount(content);
			return content;
		}
		#nameAndTrapDialog() {
			const dialogWindow = this.#content?.closest('[role="dialog"]') ?? null;
			if (dialogWindow === null) {
				return;
			}
			main_core.Dom.attr(dialogWindow, 'aria-label', main_core.Loc.getMessage('SIGN_B2E_HAND_OUT_TITLE') ?? '');
			if (ui_a11y.AccessibilitySettings.useFocusTrapInDialogs()) {
				return;
			}
			this.#focusTrap = new ui_a11y.FocusTrap(dialogWindow, {
				initialFocus: 'first-tabbable',
				restoreFocus: true,
				isolateOutside: false
			});
			this.#focusTrap.activate();
		}
		#createSubmitButton() {
			this.#submitButton = createFooterButton({
				text: main_core.Loc.getMessage('SIGN_B2E_HAND_OUT_SUBMIT') ?? '',
				style: ui_buttons.AirButtonStyle.FILLED,
				testid: 'sign-b2e-hand-out-submit',
				onPress: () => {
					void this.#run();
				}
			});
			this.#submitButton.setProps({
				'aria-describedby': this.#submitHintId
			});
			return this.#submitButton;
		}
		#createCancelButton() {
			return createFooterButton({
				text: main_core.Loc.getMessage('SIGN_B2E_HAND_OUT_CANCEL') ?? '',
				style: ui_buttons.AirButtonStyle.PLAIN,
				testid: 'sign-b2e-hand-out-cancel',
				onPress: () => this.#dialog?.hide()
			});
		}
		async #run() {
			const store = this.#getStore();
			if (!store.canRun) {
				return;
			}
			store.setErrorMessage(null);
			store.setRunning(true);
			try {
				const {
					operationId
				} = await this.#api.handOut.run(store.recipientEntities, store.templateIds, store.deliveryMethods);
				this.#operationId = operationId;
				this.#dialog?.hide();
				notifyStarted();
			} catch (exception) {
				store.setRunning(false);
				store.setErrorMessage(readRefusalMessage(exception));
			}
		}
		#subscribeStore() {
			this.#unsubscribeStore = this.#getStore().$subscribe(() => this.#syncFromStore());
			this.#syncFromStore();
		}
		#syncFromStore() {
			const store = this.#getStore();
			this.#showStartState(store);
			this.#scheduleVolumeRefresh(store);
		}
		#showStartState(store) {
			if (store.running) {
				this.#submitButton?.setWaiting(true);
				return;
			}
			this.#submitButton?.setWaiting(false);
			this.#submitButton?.setDisabled(!store.canRun);
		}
		#scheduleVolumeRefresh(store) {
			const signature = JSON.stringify([store.recipientEntities, store.templateIds, store.deliveryMethods]);
			if (signature === this.#volumeSignature) {
				return;
			}
			this.#volumeSignature = signature;
			this.#clearVolumeTimeout();
			if (store.recipientEntities.length === 0 || store.templateIds.length === 0 || store.deliveryMethods.length === 0) {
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
		async #refreshVolume(signature) {
			if (this.#volumeInFlight) {
				return;
			}
			const store = this.#getStore();
			this.#volumeInFlight = true;
			try {
				const volume = await this.#api.handOut.previewVolume(store.recipientEntities, store.templateIds, store.deliveryMethods);
				if (signature === this.#volumeSignature) {
					store.setVolume(volume);
				}
			} catch {
				if (signature === this.#volumeSignature) {
					store.dropVolume();
				}
			} finally {
				this.#volumeInFlight = false;
			}
			this.#refreshOutdatedVolume(signature);
		}
		#refreshOutdatedVolume(answeredSignature) {
			if (this.#app === null || answeredSignature === this.#volumeSignature) {
				return;
			}
			const store = this.#getStore();
			if (store.recipientEntities.length === 0 || store.templateIds.length === 0 || store.deliveryMethods.length === 0) {
				return;
			}
			store.setVolumePending(true);
			void this.#refreshVolume(this.#volumeSignature);
		}
		#clearVolumeTimeout() {
			if (this.#volumeTimeout !== null) {
				clearTimeout(this.#volumeTimeout);
				this.#volumeTimeout = null;
			}
		}
		#destroy() {
			this.#clearVolumeTimeout();
			this.#unsubscribeStore?.();
			this.#unsubscribeStore = null;
			this.#focusTrap?.destroy();
			this.#focusTrap = null;
			this.#app?.unmount();
			this.#app = null;
			this.#content = null;
			this.#submitButton = null;
			this.#resolve?.(this.#operationId);
			this.#resolve = null;
		}
		#getStore() {
			ui_vue3_pinia.setActivePinia(this.#pinia);
			return useHandOutStore();
		}
	}
	function createFooterButton(options) {
		return new ui_buttons.Button({
			useAirDesign: true,
			size: ui_buttons.ButtonSize.LARGE,
			collapsedIcon: '',
			text: options.text,
			style: options.style,
			dataset: {
				testid: options.testid
			},
			onclick: () => {
				options.onPress();
				return {};
			}
		});
	}
	function notifyStarted() {
		const topWindow = window.top;
		const center = topWindow?.BX?.UI?.Notification?.Center ?? ui_notification.Center;
		center.notify({
			content: main_core.Loc.getMessage('SIGN_B2E_HAND_OUT_STARTED') ?? ''
		});
	}
	function readRefusalMessage(exception) {
		const errors = exception?.errors ?? [];
		const message = errors.find(error => main_core.Type.isStringFilled(error?.message));
		return message?.message ?? null;
	}

	exports.openHandOutPopup = openHandOutPopup;

})(this.BX.Sign.V2.B2e = this.BX.Sign.V2.B2e || {}, BX, BX.UI.Accessibility, BX.UI, BX.UI.Notification, BX.UI.System, BX.Vue3, BX.Vue3.Mixins, BX.Vue3.Pinia, BX.Sign.V2, BX.UI.System.Alert, BX.UI.System.Alert.Vue, BX.UI.System.Typography.Vue, BX.UI.System.Checkbox, BX.UI.System.Checkbox.Vue, BX.UI.EntitySelector, BX.UI.System.Chip.Vue, BX.Vue3.Components);
//# sourceMappingURL=hand-out.bundle.js.map

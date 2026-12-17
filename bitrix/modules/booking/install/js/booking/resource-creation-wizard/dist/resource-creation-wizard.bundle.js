/* eslint-disable */
this.BX = this.BX || {};
(function (exports, main_core, ui_vue3, booking_core, booking_const, booking_component_mixin_locMixin, booking_model_resourceCreationWizard, booking_lib_sidePanelInstance, ui_vue3_vuex, booking_feature_resourceCreationWizard, main_loader, booking_component_button, ui_notificationManager, crm_messagesender, booking_feature_resources, booking_feature_resourceType, booking_lib_analytics, booking_component_helpDeskLoc, ui_iconSet_api_vue, ui_iconSet_actions, ui_forms, ui_iconSet_main, ui_layoutForm, booking_lib_duration, ui_iconSet_api_core, ui_uploader_core, ui_vue3_components_richLoc, ui_notification, booking_component_uiErrorMessage, ui_entitySelector, booking_lib_removeResourceType, ui_iconSet_crm, booking_component_switcher, booking_feature_dealCategory, booking_component_reminder, booking_lib_limit, booking_feature_catalogServiceSku, ui_buttons, ui_vue3_directives_hint, booking_lib_timezone, main_date, main_popup, booking_component_popup, booking_lib_ahaMoments, ui_vue3_components_menu, ui_iconSet_outline, ui_hint, booking_component_cyclePopup, booking_component_uiAlerts, booking_component_uiResourceWizardItem, ui_vue3_components_button, booking_feature_aiAgentLauncher) {
	'use strict';

	const UiLoader = {
		name: 'UiLoader',
		props: {
			show: Boolean
		},
		created() {
			this.loader = new main_loader.Loader();
		},
		mounted() {
			void this.loader.show(this.$refs.loader);
		},
		template: `
		<div ref="loader"></div>
	`
	};

	const ResourceCreationWizardLayout = {
		name: 'ResourceCreationWizardLayout',
		props: {
			step: {
				type: Number,
				required: true
			},
			title: {
				type: String,
				default: ''
			},
			loading: Boolean
		},
		watch: {
			step() {
				this.$refs.wrapper?.scrollTo(0, 0);
			}
		},
		components: {
			UiLoader
		},
		template: `
		<div class="resource-creation-wizard-layout">
			<div ref="wrapper" class="resource-creation-wizard__wrapper">
				<div class="resource-creation-wizard__header">
					<slot name="header">
						<h4 class="resource-creation-wizard__header-title">
							{{ title }}
						</h4>
					</slot>
				</div>
				<div v-show="!loading" class="resource-creation-wizard__content">
					<slot/>
				</div>
				<UiLoader v-if="loading"/>
			</div>
			<slot name="footer"/>
		</div>
	`
	};

	const ResourceCreationWizardHeader = {
		name: 'ResourceCreationWizardHeader',
		computed: {
			...ui_vue3_vuex.mapGetters('resource-creation-wizard', ['isCopyMode']),
			title() {
				if (this.isCopyMode) {
					return this.loc('BRCW_TITLE_COPY');
				}
				return this.$store.state['resource-creation-wizard'].resourceName;
			}
		},
		template: `
		<span
			class="resource-creation-wizard__header-title"
			data-testid="booking-resource-wizard-header-title"
		>
			{{ title }}
		</span>
	`
	};

	const NextButton = {
		name: 'NextButton',
		components: {
			UiButton: booking_component_button.Button
		},
		props: {
			step: {
				type: Number,
				required: true
			},
			steps: {
				type: Array,
				required: true
			},
			disabled: Boolean,
			waiting: Boolean
		},
		computed: {
			currentStep() {
				return this.steps[this.step - 1];
			},
			size() {
				return booking_component_button.ButtonSize.SMALL;
			},
			color() {
				return booking_component_button.ButtonColor.SUCCESS;
			},
			isFinalStep() {
				return this.step === this.steps.length;
			},
			dataset() {
				return this.isFinalStep ? {
					id: 'brcw-resource-create-button',
					testid: 'booking-resource-wizard-next-btn'
				} : {
					testid: 'booking-resource-wizard-next-btn'
				};
			}
		},
		template: `
		<UiButton
			:text="currentStep.labelNext"
			:title="currentStep.labelNext"
			:size
			:color
			:dataset
			:disabled
			:waiting
			@click="currentStep.next()"
		/>
	`
	};

	const BackButton = {
		name: 'BackButton',
		props: {
			step: {
				type: Number,
				required: true
			},
			steps: {
				type: Array,
				required: true
			}
		},
		computed: {
			buttonSize() {
				return booking_component_button.ButtonSize.SMALL;
			},
			buttonColor() {
				return booking_component_button.ButtonColor.LINK;
			},
			currentStep() {
				return this.steps[this.step - 1];
			}
		},
		components: {
			UiButton: booking_component_button.Button
		},
		template: `
		<UiButton
			class="resource-creation-wizard__back-button"
			:text="currentStep.labelBack"
			:title="currentStep.labelBack"
			:size="buttonSize"
			:color="buttonColor"
			@click="currentStep.back()"
		/>
	`
	};

	/**
	 * @abstract
	 */
	class Step {
		hidden = false;
		constructor(hidden = false) {
			this.hidden = hidden;
		}
		get store() {
			return booking_core.Core.getStore();
		}
		get labelNext() {
			return main_core.Loc.getMessage('BRCW_BUTTON_CONTINUE');
		}
		get labelBack() {
			return main_core.Loc.getMessage('BRCW_BUTTON_CANCEL');
		}
		async next() {
			await this.store.dispatch('resource-creation-wizard/nextStep');
		}
		async back() {
			await this.store.dispatch('resource-creation-wizard/prevStep');
		}
	}

	class ChooseResourceStep extends Step {
		constructor() {
			super(true);
		}
		get labelBack() {
			return main_core.Loc.getMessage('BRCW_BUTTON_CANCEL');
		}
		async next() {
			await super.next();
		}
		back() {
			main_core.Event.EventEmitter.emit(booking_const.EventName.CloseWizard);
		}
	}

	// main.core answers so for a request that never reached the server, and its message is not localized
	const NETWORK_ERROR_CODE = 'NETWORK_ERROR';
	class ResourceNotificationStep extends Step {
		#createdResourceId = null;
		constructor() {
			super();
			this.step = 3;
		}
		get #resource() {
			return this.store.getters[`${booking_const.Model.ResourceCreationWizard}/getResource`];
		}
		get #entityCalendar() {
			return this.store.getters[`${booking_const.Model.ResourceCreationWizard}/entityCalendar`];
		}
		get #isEditMode() {
			return this.store.getters[`${booking_const.Model.ResourceCreationWizard}/isEditMode`];
		}
		get #isCopyMode() {
			return this.store.getters[`${booking_const.Model.ResourceCreationWizard}/isCopyMode`];
		}
		get #sourceResourceId() {
			return this.store.getters[`${booking_const.Model.ResourceCreationWizard}/sourceResourceId`];
		}
		get labelNext() {
			return this.#isEditMode ? main_core.Loc.getMessage('BRCW_BUTTON_UPDATE_RESOURCE') : main_core.Loc.getMessage('BRCW_BUTTON_CREATE_RESOURCE');
		}
		get #resourceAvatarFile() {
			return this.store.getters[`${booking_const.Model.ResourceCreationWizard}/getResourceAvatarFile`];
		}
		async next() {
			this.store.commit(`${booking_const.Model.ResourceCreationWizard}/setSaving`, true);
			let isSaved = false;
			try {
				isSaved = await this.#save();
			} catch (error) {
				console.error('ResourceNotificationStep: save error', error);
			}
			if (isSaved) {
				main_core.Event.EventEmitter.emit(booking_const.EventName.CloseWizard, {
					createdResourceId: this.#createdResourceId
				});
			} else {
				this.store.commit(`${booking_const.Model.ResourceCreationWizard}/setSaving`, false);
			}
		}
		async #save() {
			booking_lib_analytics.RcwAnalytics.sendAddResourceFinish();
			const isApproved = await this.#isBitrix24Approved();
			if (!isApproved) {
				return false;
			}
			this.#checkEntityCalendar();
			const isSuccess = await this.#upsertResource(this.#resource);
			if (!isSuccess) {
				return false;
			}
			if (this.#shouldSyncResourceTypeNotifications()) {
				await booking_feature_resourceType.resourceTypeFeature.update({
					id: this.#resource.typeId,
					...this.#prepareResourceTypeNotifications(this.#resource)
				});
			}
			return true;
		}
		#isBitrix24Approved() {
			if (this.#resource.senderCode !== booking_const.Communication.Bitrix24) {
				return Promise.resolve(true);
			}
			if (!this.#isBitrix24SenderAvailable()) {
				return Promise.resolve(true);
			}
			return crm_messagesender.ConditionChecker.checkIsApproved({
				senderType: crm_messagesender.Types.bitrix24
			});
		}
		#isBitrix24SenderAvailable() {
			const bitrix24Sender = this.store.getters[`${booking_const.Model.Notifications}/getSenders`].find(sender => sender.code === crm_messagesender.Types.bitrix24);
			if (!bitrix24Sender) {
				return false;
			}
			return bitrix24Sender.canUse;
		}
		get #notificationTypes() {
			return Object.values(this.store.getters[`${booking_const.Model.Dictionary}/getNotifications`]).map(({
				value
			}) => value).filter(type => main_core.Type.isArray(booking_const.NotificationFieldsMap.Settings[type]));
		}
		#isCheckedForAll(type) {
			return this.store.getters[`${booking_const.Model.ResourceCreationWizard}/isCheckedForAll`](type);
		}
		#shouldSyncResourceTypeNotifications() {
			return !this.#isCopyMode || this.#notificationTypes.some(type => this.#isCheckedForAll(type));
		}
		#prepareResourceTypeNotifications(resource) {
			const resourceType = this.store.getters[`${booking_const.Model.ResourceTypes}/getById`](resource.typeId);
			const notifications = this.#notificationTypes.reduce((acc, type) => {
				const isCheckedForAll = this.#isCheckedForAll(type);
				return [booking_const.NotificationFieldsMap.NotificationOn[type], booking_const.NotificationFieldsMap.TemplateType[type], ...booking_const.NotificationFieldsMap.Settings[type]].filter(field => main_core.Type.isStringFilled(field)).reduce((fields, field) => ({
					...fields,
					[field]: isCheckedForAll ? resource[field] : resourceType[field]
				}), acc);
			}, {});
			if (this.#isCopyMode) {
				return notifications;
			}
			return {
				...notifications,
				senderCode: resource.senderCode
			};
		}
		async #upsertResource(resource) {
			const isUpdate = this.#isEditMode;
			const resourceToProcess = this.#prepareResourceToProcess(resource);
			const result = await (isUpdate ? booking_feature_resources.resourceFeature.update(resourceToProcess) : booking_feature_resources.resourceFeature.add(resourceToProcess, resourceToProcess.avatar ? this.#sourceResourceId : null));
			const failure = this.#failureOf(result);
			const text = failure === null ? main_core.Loc.getMessage(isUpdate ? 'BRCW_UPDATE_SUCCESS_MESSAGE' : 'BRCW_CREATE_SUCCESS_MESSAGE') : failure.message;
			ui_notificationManager.Notifier.notify(this.#prepareNotificationOptions(text));
			this.#createdResourceId = failure === null && !isUpdate ? result.id : null;
			if (failure === null) {
				return true;
			}
			await this.#handleRemovedResourceType(failure, resource.typeId);
			await this.#handleRefusedRoom(failure);
			return false;
		}
		#failureOf(result) {
			const error = main_core.Type.isArrayFilled(result?.errors) ? result.errors[0] : null;
			if (error?.code === NETWORK_ERROR_CODE) {
				return {
					message: main_core.Loc.getMessage('BRCW_SAVE_ERROR_MESSAGE')
				};
			}
			return error;
		}

		// The type could have been removed while the wizard was open and the push about it has not
		// reached this tab yet. The answer of the server goes into the store the same way the push
		// would put it there, and the settings step, shown again, clears the "Type" field and marks it
		// as removed — the rest of the data of the wizard is left alone (AC-082, ERR-003).
		async #handleRemovedResourceType(failure, typeId) {
			if (failure?.code !== booking_const.ErrorCode.ResourceTypeNotFound || !typeId) {
				return;
			}
			await this.store.dispatch(`${booking_const.Model.ResourceTypes}/remove`, {
				id: Number(typeId)
			});
			await this.store.dispatch(`${booking_const.Model.ResourceCreationWizard}/prevStep`);
		}
		async #handleRefusedRoom(failure) {
			if (Number(failure.code) !== booking_const.ErrorCode.ResourceCalendarAccessDenied) {
				return;
			}
			await this.store.dispatch(`${booking_const.Model.ResourceCreationWizard}/setInvalidIntegrationCalendarRoom`, true);
			await this.store.dispatch(`${booking_const.Model.ResourceCreationWizard}/prevStep`);
		}
		#prepareResourceToProcess(resource) {
			const uploadedAvatar = this.#resourceAvatarFile;
			if (!uploadedAvatar) {
				return {
					...resource
				};
			}
			return {
				...resource,
				avatar: {
					id: null,
					url: null,
					file: uploadedAvatar
				}
			};
		}
		#prepareNotificationOptions(text) {
			return {
				id: main_core.Text.getRandom(),
				text
			};
		}
		async #checkEntityCalendar() {
			if (!this.store.getters[`${booking_const.Model.ResourceCreationWizard}/isIntegrationCalendarEnabled`] || this.#entityCalendar.data?.userIds?.length === 0) {
				await this.#disabledCalendarIntegration();
			}
		}
		async #disabledCalendarIntegration() {
			if (this.#entityCalendar === null) {
				return;
			}
			await this.store.dispatch(`${booking_const.Model.ResourceCreationWizard}/updateResourceEntityCalendar`, {
				userIds: [],
				locationId: null,
				checkAvailability: false,
				reminders: []
			});
		}
	}

	class ResourceSettingsStep extends Step {
		constructor() {
			super();
			this.step = 2;
		}
		get #isFirstStep() {
			return this.store.getters[`${booking_const.Model.ResourceCreationWizard}/startStep`] === this.step;
		}
		get labelBack() {
			return this.#isFirstStep ? super.labelBack : main_core.Loc.getMessage('BRCW_BUTTON_BACK');
		}
		async next() {
			const store = this.store;
			if (!store.state[booking_const.Model.ResourceCreationWizard].resource.name) {
				if (!store.getters[`${booking_const.Model.ResourceCreationWizard}/isCreateMode`]) {
					await store.dispatch(`${booking_const.Model.ResourceCreationWizard}/setInvalidResourceName`, true);
					return;
				}
				await store.dispatch(`${booking_const.Model.ResourceCreationWizard}/updateResource`, {
					name: main_core.Loc.getMessage('BRCW_DEFAULT_RESOURCE_NAME')
				});
			}
			if (!store.state[booking_const.Model.ResourceCreationWizard].resource.typeId) {
				await store.dispatch(`${booking_const.Model.ResourceCreationWizard}/setInvalidResourceType`, true);
				return;
			}

			// A resource is not saved with a type that no longer exists: the type could have been
			// removed while the wizard was open (AC-082, ERR-003).
			if (!this.#isSelectedTypeAlive()) {
				await store.dispatch(`${booking_const.Model.ResourceCreationWizard}/updateResource`, {
					typeId: null
				});
				await store.dispatch(`${booking_const.Model.ResourceCreationWizard}/setInvalidResourceType`, true);
				return;
			}
			if (!this.#validateIntegrationCalendarUser()) {
				return;
			}
			await super.next();
			booking_lib_analytics.RcwAnalytics.sendAddResourceStep2();
		}
		async back() {
			if (this.#isFirstStep) {
				main_core.Event.EventEmitter.emit(booking_const.EventName.CloseWizard);
			} else {
				await super.back();
			}
		}
		#isSelectedTypeAlive() {
			const {
				typeId
			} = this.store.state[booking_const.Model.ResourceCreationWizard].resource;
			return Boolean(this.store.getters[`${booking_const.Model.ResourceTypes}/getById`](typeId));
		}
		#validateIntegrationCalendarUser() {
			const isIntegrationCalendarEnabled = this.store.getters[`${booking_const.Model.ResourceCreationWizard}/isIntegrationCalendarEnabled`];
			const calendarEntity = this.store.getters[`${booking_const.Model.ResourceCreationWizard}/entityCalendar`];
			if (!isIntegrationCalendarEnabled || !calendarEntity || calendarEntity.data.userIds.length > 0) {
				return true;
			}
			if (!calendarEntity.data.locationId && calendarEntity.data.reminders.length === 0) {
				return true;
			}
			void this.store.dispatch(`${booking_const.Model.ResourceCreationWizard}/setInvalidIntegrationCalendarUser`, true);
			return false;
		}
	}

	const ResourceCreationWizardFooter = {
		name: 'ResourceCreationWizardFooter',
		props: {
			step: {
				type: Number,
				required: true
			},
			disabled: Boolean
		},
		created() {
			this.steps = [new ChooseResourceStep(), new ResourceSettingsStep(), new ResourceNotificationStep()];
		},
		computed: ui_vue3_vuex.mapGetters({
			isSaving: `${booking_const.Model.ResourceCreationWizard}/isSaving`
		}),
		components: {
			BackButton,
			NextButton
		},
		template: `
		<div v-if="!steps[step - 1].hidden" class="resource-creation-wizard__footer">
			<NextButton :step :steps :disabled :waiting="isSaving"/>
			<BackButton :step :steps :disabled="isSaving"/>
		</div>
	`
	};

	const ResourceType = {
		name: 'ResourceType',
		emits: ['selected'],
		props: {
			resourceType: {
				type: Object,
				required: true
			}
		},
		setup() {
			return {
				IconSet: ui_iconSet_api_vue.Set
			};
		},
		components: {
			Icon: ui_iconSet_api_vue.BIcon
		},
		template: `
		<div class="booking--rcw--resource-type-item" @click="$emit('selected', resourceType)">
			<div class="rcw__resource-type">
				<div :class="['booking--rcw--resource-type__icon', 'booking--rcw--resource-type__icon--' + resourceType.code]">
				</div>
				<div class="rcw__resource-type__row">
					<div class="rcw__resource-type__label">
						<div class="rcw__resource-type__label-title">{{ resourceType.name }}</div>
						<div class="rcw__resource-type__label-description">{{ resourceType.description }}</div>
					</div>
					<Icon :name="IconSet.ARROW_RIGHT"/>
				</div>
			</div>
		</div>
	`
	};

	const ResourceCategoryCard = {
		name: 'ResourceCategoryCard',
		setup() {
			return {
				code: booking_const.HelpDesk.ResourceType.code,
				anchorCode: booking_const.HelpDesk.ResourceType.anchorCode
			};
		},
		computed: {
			resourceTypes() {
				return this.$store.state[booking_const.Model.ResourceCreationWizard].advertisingResourceTypes;
			}
		},
		methods: {
			async selectResourceType({
				relatedResourceTypeId
			}) {
				await this.$store.dispatch(`${booking_const.Model.ResourceCreationWizard}/updateResource`, {
					typeId: relatedResourceTypeId
				});
				await this.$store.dispatch(`${booking_const.Model.ResourceCreationWizard}/nextStep`);
				booking_lib_analytics.RcwAnalytics.sendAddResourceStep1();
			}
		},
		components: {
			HelpDeskLoc: booking_component_helpDeskLoc.HelpDeskLoc,
			ResourceType
		},
		template: `
		<div class="resource-category-card">
			<div class="resource-category-card__header">
				<div class="resource-category-card__header__title">
					{{ loc('BRCW_CHOOSE_CATEGORY_MSGVER_1') }}
				</div>
				<HelpDeskLoc
					:message="loc('BRCW_CHOOSE_CATEGORY_DESCRIPTION_MSGVER_2')"
					:code="code"
					:anchor="anchorCode"
				/>
			</div>
			<div class="resource-category-card__content resource-creation-wizard__form">
				<ResourceType
					v-for="resourceType in resourceTypes"
					:key="resourceType.code"
					:resource-type
					:data-id="'brcw-resource-type-list-' + resourceType.code"
					@selected="selectResourceType"
				/>
			</div>
		</div>
	`
	};

	const unitDurations$1 = booking_lib_duration.Duration.getUnitDurations();
	const SlotLengthLimitWithoutMultiday = unitDurations$1.H * 12 / unitDurations$1.i;
	const MultidaySlotThresholdMinutes = unitDurations$1.H * 24 / unitDurations$1.i;
	function normalizeSlotLength(slotLength, isMultidayFeatureEnabled) {
		if (isMultidayFeatureEnabled || slotLength <= SlotLengthLimitWithoutMultiday) {
			return slotLength;
		}
		return SlotLengthLimitWithoutMultiday;
	}
	function shouldPreselectTemplateTypes(isEditForm, previousContext, currentContext) {
		return !isEditForm && (!previousContext || previousContext.resourceTypeId !== currentContext.resourceTypeId || previousContext.slotLength !== currentContext.slotLength);
	}
	function resolvePreselectedTemplateTypes(slotLength, resourceTypeDefaults, multidayTemplateAvailability) {
		return {
			templateTypeInfo: resolvePreselectedTemplateType(slotLength, resourceTypeDefaults.templateTypeInfo, multidayTemplateAvailability.templateTypeInfo),
			templateTypeConfirmation: resolvePreselectedTemplateType(slotLength, resourceTypeDefaults.templateTypeConfirmation, multidayTemplateAvailability.templateTypeConfirmation)
		};
	}
	function isMultidayTemplateAvailable(templates) {
		return (templates ?? []).some(({
			type
		}) => type === booking_const.NotificationTemplateType.InanimateLong);
	}
	function resolvePreselectedTemplateType(slotLength, defaultTemplateType, isAvailable) {
		if (slotLength >= MultidaySlotThresholdMinutes && isAvailable) {
			return booking_const.NotificationTemplateType.InanimateLong;
		}
		return defaultTemplateType === booking_const.NotificationTemplateType.InanimateLong ? booking_const.NotificationTemplateType.Inanimate : defaultTemplateType;
	}

	// @vue/component
	const AvatarField = {
		name: 'ResourceAvatarField',
		components: {
			RichLoc: ui_vue3_components_richLoc.RichLoc,
			BIcon: ui_iconSet_api_vue.BIcon
		},
		props: {
			avatarUrl: {
				type: String,
				default: ''
			}
		},
		emits: ['avatarFileUpdate'],
		setup() {
			return {
				IconSet: ui_iconSet_api_vue.Set
			};
		},
		computed: {
			hasAvatar() {
				return this.avatarUrl.trim().length > 0;
			}
		},
		mounted() {
			this.uploader = new ui_uploader_core.Uploader({
				browseElement: this.$refs.uploaderContainer,
				assignServerFile: false,
				acceptedFileTypes: ['.jpg', '.jpeg', '.png'],
				maxFileSize: 1024 * 1024 * 5,
				// 5 MB

				events: {
					[ui_uploader_core.UploaderEvent.FILE_LOAD_COMPLETE]: event => {
						const file = event.getData().file;
						this.$emit('avatarFileUpdate', file);
					},
					[ui_uploader_core.UploaderEvent.FILE_ERROR]: event => {
						const error = event.getData().error;
						const errorMessage = error.getMessage();
						BX.UI.Notification.Center.notify({
							content: errorMessage
						});
					}
				}
			});
		},
		methods: {
			removeCurrentAvatar() {
				this.uploader.removeFiles();
				this.$emit('avatarFileUpdate', null);
			}
		},
		template: `
		<div class="ui-form-row booking--rcw--avatar-field">
			<div class="ui-form-label">
				{{ loc('BRCW_SETTINGS_CARD_AVATAR_UPLOAD_LABEL') }}
			</div>
			<div class="booking--rcw--avatar-container">
				<div
					class="booking--rcw--avatar"
					:class="{ '--has-img': hasAvatar }"
					data-id="brcw-settings-resource-avatar-input"
					ref="uploaderContainer"
				>
					<img
						v-if="hasAvatar"
						class="booking--rcw--avatar-img"
						:src="avatarUrl"
						alt="Resource avatar"
						draggable="false"
					/>
					<span v-else class="booking--rcw--avatar-icon --default-icon">
						<BIcon :name="IconSet.PICTURE" :size="36"></BIcon>
					</span>
					<span class="booking--rcw--avatar-icon --hover-icon">
						<BIcon :name="IconSet.DOWNLOAD_3" :size="29"></BIcon>
					</span>
				</div>
				<span v-if="hasAvatar" class="booking--rcw--avatar-remove" @click="removeCurrentAvatar">
					<BIcon :name="IconSet.CROSS_25" :size="14"></BIcon>
				</span>
			</div>
		</div>
	`
	};

	// @vue/component
	const NameField = {
		name: 'ResourceNameField',
		components: {
			UiErrorMessage: booking_component_uiErrorMessage.UiErrorMessage,
			EmptyRichLoc: booking_component_helpDeskLoc.EmptyRichLoc
		},
		props: {
			resourceName: {
				type: String,
				default: ''
			},
			invalid: {
				type: Boolean,
				default: false
			}
		},
		emits: ['nameUpdate'],
		computed: {
			...ui_vue3_vuex.mapGetters({
				isCopyMode: `${booking_const.Model.ResourceCreationWizard}/isCopyMode`,
				invalidIntegrationCalendarRoom: `${booking_const.Model.ResourceCreationWizard}/invalidIntegrationCalendarRoom`
			}),
			localName: {
				get() {
					return this.resourceName;
				},
				set(value) {
					this.$emit('nameUpdate', value);
				}
			},
			descriptionId() {
				return this.isCopyMode ? 'brcw-settings-resource-name-description' : null;
			}
		},
		mounted() {
			// on the way back from a rejected room the integration field claims focus itself
			if (!this.isCopyMode || this.invalidIntegrationCalendarRoom) {
				return;
			}
			const input = this.$refs.nameInput;
			input?.focus();
			input?.select();
		},
		template: `
		<div class="ui-form-row booking--rcw--name-field">
			<div class="ui-form-label">
				<label class="ui-ctl-label-text" for="brcw-settings-resource-name">
					{{ loc('BRCW_SETTINGS_CARD_NAME_LABEL') }}
				</label>
			</div>
			<div class="ui-form-content booking--rcw--field-with-validation">
				<div class="ui-ctl ui-ctl-textbox ui-ctl-w100">
					<input
						ref="nameInput"
						data-id="brcw-settings-resource-name-input"
						v-model.trim="localName"
						id="brcw-settings-resource-name"
						type="text"
						class="ui-ctl-element"
						:class="{ '--error': invalid }"
						:placeholder="loc('BRCW_SETTINGS_CARD_NAME_LABEL')"
						:aria-describedby="descriptionId"
					/>
				</div>
				<div
					v-if="isCopyMode"
					:id="descriptionId"
					class="booking--rcw--resource-name-description"
					data-testid="booking-resource-wizard-name-copy-hint"
				>
					{{ loc('BRCW_SETTINGS_CARD_NAME_COPY_DESCRIPTION') }}
				</div>
				<UiErrorMessage
					v-if="invalid"
					data-testid="booking-resource-wizard-name-error"
					:message="loc('BRCW_SETTINGS_CARD_REQUIRED_FIELD')"
				/>
			</div>
		</div>
	`
	};

	// @vue/component
	const TypeItemActions = {
		name: 'TypeItemActions',
		components: {
			BIcon: ui_iconSet_api_vue.BIcon
		},
		props: {
			typeId: {
				type: Number,
				required: true
			},
			editing: {
				type: Boolean,
				default: false
			}
		},
		emits: ['startEdit', 'remove', 'confirmEdit', 'cancelEdit'],
		setup() {
			return {
				Actions: ui_iconSet_api_core.Actions,
				Main: ui_iconSet_api_core.Main
			};
		},
		methods: {
			startEdit() {
				this.$emit('startEdit', this.typeId);
			},
			remove() {
				this.$emit('remove', this.typeId);
			},
			confirmEdit() {
				this.$emit('confirmEdit', this.typeId);
			},
			cancelEdit() {
				this.$emit('cancelEdit', this.typeId);
			}
		},
		// `mousedown` is prevented on the confirm and cancel icons: the blur of the input saves the name, and without it
		// the cancel would save the very text it is asked to throw away.
		template: `
		<div
			class="booking--rcw--type-item-actions"
			:class="{ '--editing': editing }"
			data-element="brcw-type-item-actions"
		>
			<template v-if="editing">
				<span
					class="booking--rcw--type-item-action"
					data-element="brcw-type-item-confirm"
					role="button"
					tabindex="0"
					:title="loc('BRCW_TYPE_ITEM_ACTION_CONFIRM')"
					:aria-label="loc('BRCW_TYPE_ITEM_ACTION_CONFIRM')"
					@mousedown.prevent
					@click.stop.prevent="confirmEdit"
					@keydown.enter.stop.prevent="confirmEdit"
					@keydown.space.stop.prevent="confirmEdit"
				>
					<BIcon :name="Main.CHECK" :size="20"/>
				</span>
				<span
					class="booking--rcw--type-item-action"
					data-element="brcw-type-item-cancel"
					role="button"
					tabindex="0"
					:title="loc('BRCW_TYPE_ITEM_ACTION_CANCEL')"
					:aria-label="loc('BRCW_TYPE_ITEM_ACTION_CANCEL')"
					@mousedown.prevent
					@click.stop.prevent="cancelEdit"
					@keydown.enter.stop.prevent="cancelEdit"
					@keydown.space.stop.prevent="cancelEdit"
				>
					<BIcon :name="Actions.CROSS_60" :size="20"/>
				</span>
			</template>
			<template v-else>
				<span
					class="booking--rcw--type-item-action"
					data-element="brcw-type-item-rename"
					role="button"
					tabindex="0"
					:title="loc('BRCW_TYPE_ITEM_ACTION_RENAME')"
					:aria-label="loc('BRCW_TYPE_ITEM_ACTION_RENAME')"
					@click.stop.prevent="startEdit"
					@keydown.enter.stop.prevent="startEdit"
					@keydown.space.stop.prevent="startEdit"
				>
					<BIcon :name="Actions.PENCIL_40" :size="20"/>
				</span>
				<span
					class="booking--rcw--type-item-action"
					data-element="brcw-type-item-remove"
					role="button"
					tabindex="0"
					:title="loc('BRCW_TYPE_ITEM_ACTION_DELETE')"
					:aria-label="loc('BRCW_TYPE_ITEM_ACTION_DELETE')"
					@click.stop.prevent="remove"
					@keydown.enter.stop.prevent="remove"
					@keydown.space.stop.prevent="remove"
				>
					<BIcon :name="Actions.CROSS_30" :size="20"/>
				</span>
			</template>
		</div>
	`
	};

	const NAME_MAX_LENGTH = 255;

	// The server is the only owner of the checks of the name, so the phrase under the input is picked
	// by the code it answers with.
	const ErrorPhrase = {
		[booking_const.ErrorCode.ResourceTypeNameTaken]: 'BRCW_TYPE_NAME_ERROR_TAKEN',
		[booking_const.ErrorCode.ResourceTypeNameEmpty]: 'BRCW_TYPE_NAME_ERROR_REQUIRED',
		[booking_const.ErrorCode.ResourceTypeNameTooLong]: 'BRCW_TYPE_NAME_ERROR_TOO_LONG'
	};

	// @vue/component
	const TypeNameEditor = {
		name: 'TypeNameEditor',
		components: {
			UiErrorMessage: booking_component_uiErrorMessage.UiErrorMessage
		},
		props: {
			resourceType: {
				type: Object,
				required: true
			}
		},
		emits: ['save', 'cancel'],
		data() {
			return {
				name: this.resourceType.name,
				errorPhrase: '',
				isSaving: false,
				isFinished: false
			};
		},
		computed: {
			maxLength() {
				return NAME_MAX_LENGTH;
			}
		},
		methods: {
			focusInput() {
				this.$refs.input?.focus();
				this.$refs.input?.select();
			},
			async save() {
				if (this.isSaving || this.isFinished) {
					return;
				}
				const name = this.name.trim();
				if (name.length === 0) {
					this.errorPhrase = ErrorPhrase[booking_const.ErrorCode.ResourceTypeNameEmpty];
					return;
				}
				if (name === this.resourceType.name) {
					this.finish('cancel', {
						id: this.resourceType.id,
						byEscape: false
					});
					return;
				}
				this.errorPhrase = '';
				this.isSaving = true;
				const error = await booking_feature_resourceType.resourceTypeFeature.rename(this.resourceType.id, name);
				this.isSaving = false;
				if (error !== null) {
					// The typed text stays in the input: the user fixes the name instead of typing it anew.
					this.errorPhrase = this.getErrorPhrase(error);
					return;
				}
				this.finish('save', {
					id: this.resourceType.id,
					name
				});
			},
			cancel() {
				this.name = this.resourceType.name;
				this.errorPhrase = '';
				this.finish('cancel', {
					id: this.resourceType.id,
					byEscape: true
				});
			},
			finish(event, payload) {
				if (this.isFinished) {
					return;
				}
				this.isFinished = true;
				this.$emit(event, payload);
			},
			getErrorPhrase(error) {
				const code = error?.errors?.[0]?.code;
				return ErrorPhrase[code] ?? 'BRCW_TYPE_NAME_ERROR_SAVE_FAILED';
			}
		},
		template: `
		<div class="booking--rcw--type-name-editor" data-element="brcw-type-name-editor">
			<div class="ui-ctl ui-ctl-textbox ui-ctl-xs ui-ctl-w100">
				<input
					ref="input"
					v-model="name"
					type="text"
					class="ui-ctl-element"
					data-element="brcw-type-name-editor-input"
					:maxlength="maxLength"
					:class="{ '--error': errorPhrase !== '' }"
					@click.stop
					@blur="save"
					@keydown.enter.stop.prevent="save"
					@keydown.esc.stop.prevent="cancel"
				/>
			</div>
			<UiErrorMessage
				v-if="errorPhrase !== ''"
				:message="loc(errorPhrase)"
			/>
			<div v-else class="booking--rcw--type-name-editor-hint">
				{{ loc('BRCW_TYPE_NAME_HINT') }}
			</div>
		</div>
	`
	};

	const EDITING_TITLES_CLASS = 'booking--rcw--type-titles--editing';
	const HIDDEN_INDICATOR_CLASS = 'ui-selector-item-indicator-hidden';
	// `ui.entity-selector` draws its items for everyone, so the layout rules of the field are held by
	// a mark of its own on the item container instead of the classes of the selector.
	const ITEM_CLASS = 'booking--rcw--type-item';
	const EDITING_ITEM_CLASS = 'booking--rcw--type-item--editing';
	const DIALOG_CLASS = 'booking--rcw--type-selector';
	const RECENT_TAB_ID = 'recents';
	// The first page comes from the provider of the selector, which holds the same number: the pages
	// asked for after it follow the first one instead of jumping over a part of the list.
	const TYPES_PAGE_SIZE = 20;
	const PAGE_LOAD_DISTANCE = 100;

	// @vue/component
	const TypeField = {
		name: 'ResourceTypeField',
		components: {
			UiErrorMessage: booking_component_uiErrorMessage.UiErrorMessage,
			TypeItemActions,
			TypeNameEditor
		},
		props: {
			initialTypeId: {
				type: [Number, String],
				default: null
			},
			initialTypeName: {
				type: String,
				default: ''
			},
			invalid: {
				type: Boolean,
				default: false
			},
			deleted: {
				type: Boolean,
				default: false
			}
		},
		emits: ['typeUpdate'],
		data() {
			return {
				entityId: booking_const.EntitySelectorEntity.ResourceType,
				typeSelectorId: `booking-resource-creation-types${main_core.Text.getRandom()}`,
				typeName: this.initialTypeName,
				selectedTypeId: this.initialTypeId === null ? null : Number(this.initialTypeId),
				itemNodes: [],
				editingTypeId: null,
				editingTypeName: ''
			};
		},
		computed: {
			editingType() {
				if (this.editingTypeId === null) {
					return null;
				}
				return {
					id: this.editingTypeId,
					name: this.editingTypeName
				};
			},
			errorPhrase() {
				if (this.deleted) {
					return 'BRCW_SETTINGS_CARD_TYPE_DELETED';
				}
				return this.invalid ? 'BRCW_SETTINGS_CARD_REQUIRED_FIELD' : '';
			},
			// The store of the types is the only truth about them; `null` means this host keeps no
			// such store at all, and then the list is left as the server drew it.
			storedTypes() {
				return this.$store?.getters?.[`${booking_const.Model.ResourceTypes}/get`] ?? null;
			}
		},
		watch: {
			// The chosen type is changed from the outside when it is removed: here or by another user.
			// Without a transfer it is dropped, and with one the card hands the field the type the
			// resources were moved into — the field then wears that type instead (AC-082).
			initialTypeId(typeId) {
				if (typeId === null || typeId === undefined) {
					this.selectedTypeId = null;
					this.typeName = '';
					return;
				}
				const selectedTypeId = Number(typeId);
				if (selectedTypeId === this.selectedTypeId) {
					return;
				}
				this.selectedTypeId = selectedTypeId;
				this.typeName = this.getStoredTypeName(selectedTypeId) ?? this.initialTypeName;
			},
			// Every change of the store reaches the list through one door: an own removal, a push of
			// another user and the answer of the server to the saving of a resource all end with the
			// same write, and the names live inside the types, so the watch is a deep one.
			storedTypes: {
				handler: 'syncItemsWithStore',
				deep: true
			}
		},
		created() {
			this.dialog = null;
			this.itemActionsElements = {};
			this.escapeEndedEditing = false;
			this.scrollContainers = new Set();
			this.isCreateItemAllowed = true;
			this.unmarkedItem = null;
			this.page = {
				key: null,
				loadedPages: 1,
				isLoading: false,
				isFinished: false
			};
			// The identifiers the store held last time the list was brought in line with it: a type
			// that was there and is gone now has been removed, while one the store has never had is
			// none of its business - the list is paged and can run ahead of it.
			this.knownTypeIds = this.collectStoredTypeIds();
		},
		mounted() {
			main_core.Event.bind(window, 'keyup', this.stopEscapeWhileEditing, true);
		},
		beforeUnmount() {
			main_core.Event.unbind(window, 'keyup', this.stopEscapeWhileEditing, true);
			this.unwatchListScroll();
		},
		methods: {
			showTypeSelector() {
				const dialog = this.getTypeSelectorDialog(this.$refs.typeSelectorAngle);
				dialog.show();
			},
			getTypeSelectorDialog(bindElement) {
				const existing = ui_entitySelector.Dialog.getById(this.typeSelectorId);
				if (existing) {
					existing.setTargetNode(bindElement);
					this.dialog = existing;
					return existing;
				}
				this.dialog = new ui_entitySelector.Dialog({
					id: this.typeSelectorId,
					targetNode: bindElement,
					width: 300,
					height: 400,
					enableSearch: true,
					dropdownMode: true,
					context: 'bookingResourceCreationType',
					multiple: false,
					cacheable: true,
					preselectedItems: [[this.entityId, this.initialTypeId]],
					entities: [{
						id: this.entityId,
						dynamicLoad: true,
						dynamicSearch: true
					}],
					popupOptions: {
						targetContainer: this.$root.$el.querySelector('.resource-creation-wizard__wrapper')
					},
					searchOptions: {
						allowCreateItem: true,
						footerOptions: {
							label: this.loc('BRCW_SETTINGS_CARD_TYPE_SELECTOR_CREATE_BTN')
						}
					},
					events: {
						onShow: this.updateItems,
						onLoad: this.updateItems,
						onBeforeSearch: this.unmarkChosenType,
						onSearch: this.onDialogSearch,
						'SearchTab:onLoad': this.onSearchTabLoad,
						'Search:onItemCreateAsync': this.onItemCreateAsync,
						'Item:onSelect': this.onItemSelect
					}
				});
				return this.dialog;
			},
			async createType(name) {
				return booking_feature_resourceType.resourceTypeFeature.add({
					moduleId: 'booking',
					name
				});
			},
			onItemSelect(event) {
				const item = event.getData().item;
				this.updateResourceType(item.getId(), item.getTitle());
			},
			// The server owns the check of the name, so its refusal is answered with a rejection: the
			// footer of the search then leaves the typed query where it is instead of clearing it.
			onItemCreateAsync(event) {
				const query = event.getData().searchQuery.getQuery();
				return this.createType(query).then(type => {
					if (type === null) {
						throw new Error('ResourceTypeField: the type has not been created');
					}
					this.updateResourceType(type.id, type.name);
					event.getTarget().addItem(this.prepareTypeToDialog(type, {
						selected: true,
						sort: 1
					}));
					event.getTarget().hide();
				});
			},
			prepareTypeToDialog(type, options = {}) {
				const {
					selected = false,
					sort = null,
					tabs = RECENT_TAB_ID
				} = options;
				return {
					id: type.id,
					entityId: this.entityId,
					title: type.name,
					sort,
					selected,
					tabs,
					// The same slot the provider of the first page fills, so the items of both halves
					// of the list look alike: the number of resources reads as words under the name and
					// the whole width of the item is left to the name itself.
					subtitle: this.getResourcesPhrase(type.resourcesCnt),
					avatar: '/bitrix/js/booking/images/entity-selector/resource-type.svg'
				};
			},
			getResourcesPhrase(resourcesCnt) {
				const count = Number(resourcesCnt ?? 0);
				return main_core.Loc.getMessagePlural('BRCW_TYPE_ITEM_RESOURCES', count, {
					'#COUNT#': String(count)
				});
			},
			updateResourceType(typeId, typeName) {
				this.typeName = typeName;
				this.selectedTypeId = Number(typeId);
				this.$emit('typeUpdate', typeId);
			},
			// `ui.entity-selector` has no contract for actions inside an item, so the nodes of the
			// field are appended to the item containers and hung anew after every re-render of the
			// item and after every loaded page.
			updateItems() {
				if (this.dialog === null) {
					return;
				}
				main_core.Dom.addClass(this.dialog.getContainer(), DIALOG_CLASS);
				this.itemNodes = this.collectItemNodes();
				this.watchListScroll();
				void this.$nextTick(() => this.attachItemNodes());
			},
			// An item has a node of its own in every tab it is shown in — the recent one and the one
			// of the search — and each node gets its own actions: a single set of them would jump to
			// the node drawn last and leave the other one bare.
			collectItemNodes() {
				const currentKeys = new Map();
				this.dialog.getItems().forEach(item => {
					const typeId = Number(item.getId());
					item.getNodes().forEach(node => {
						currentKeys.set(this.getNodeKey(typeId, node), typeId);
					});
				});

				// The elements of the list live in the containers of the items, and a new key in the
				// middle would make Vue move the neighbours with `insertBefore` inside the host they
				// have left: the known keys keep their places and the new ones go to the end.
				const keptNodes = this.itemNodes.filter(itemNode => currentKeys.has(itemNode.key));
				keptNodes.forEach(itemNode => currentKeys.delete(itemNode.key));
				return [...keptNodes, ...[...currentKeys].map(([key, typeId]) => ({
					key,
					typeId
				}))];
			},
			getNodeKey(typeId, node) {
				return `${typeId}@${node.getTab()?.getId() ?? ''}`;
			},
			attachItemNodes() {
				if (this.dialog === null) {
					return;
				}
				const editedNode = this.getEditedNode();
				this.dialog.getItems().forEach(item => {
					const typeId = Number(item.getId());
					const isEditing = typeId === this.editingTypeId;
					item.getNodes().forEach(node => {
						this.moveInto(this.itemActionsElements[this.getNodeKey(typeId, node)], node.getContainer());
						main_core.Dom.addClass(node.getContainer(), ITEM_CLASS);
						main_core.Dom.attr(node.getContainer(), 'title', item.getTitle());
						this.toggleNodeEditing(node, isEditing, node === editedNode);
					});
				});
			},
			// There is one editor, so it goes to the node of the tab the user is looking at.
			getEditedNode() {
				const item = this.editingTypeId === null ? null : this.getItem(this.editingTypeId);
				if (item === null) {
					return null;
				}
				const nodes = [...item.getNodes()];
				const tabId = this.getListTabId();
				return nodes.find(node => node.getTab()?.getId() === tabId) ?? nodes[0] ?? null;
			},
			// Re-appending an element takes it out of the document for a moment and drops the focus
			// from it, so an element that already hangs where it belongs is left alone.
			moveInto(element, container) {
				if (element && element.parentElement !== container) {
					main_core.Dom.append(element, container);
				}
			},
			toggleNodeEditing(node, isEditing, holdsEditor = false) {
				const titlesContainer = node.getTitlesContainer();
				const indicatorContainer = node.getIndicatorContainer();
				if (isEditing) {
					main_core.Dom.addClass(titlesContainer, EDITING_TITLES_CLASS);
					main_core.Dom.addClass(indicatorContainer, HIDDEN_INDICATOR_CLASS);
					main_core.Dom.addClass(node.getContainer(), EDITING_ITEM_CLASS);
					if (holdsEditor) {
						this.moveInto(this.$refs.typeNameEditor?.$el, titlesContainer);
					}
					return;
				}
				main_core.Dom.removeClass(titlesContainer, EDITING_TITLES_CLASS);
				main_core.Dom.removeClass(indicatorContainer, HIDDEN_INDICATOR_CLASS);
				main_core.Dom.removeClass(node.getContainer(), EDITING_ITEM_CLASS);
			},
			setItemActionsElement(component, nodeKey) {
				if (component) {
					this.itemActionsElements[nodeKey] = component.$el;
					return;
				}
				delete this.itemActionsElements[nodeKey];
			},
			getItem(typeId) {
				if (this.dialog === null) {
					return null;
				}
				return this.dialog.getItems().find(item => Number(item.getId()) === typeId) ?? null;
			},
			getListTabId() {
				return this.dialog?.getActiveTab()?.getId() ?? RECENT_TAB_ID;
			},
			// The query is taken from the tab itself: it is the one the items on the screen came from.
			getSearchQuery() {
				const searchTab = this.dialog?.getSearchTab() ?? null;
				if (searchTab === null || this.dialog.getActiveTab() !== searchTab) {
					return '';
				}
				return searchTab.getLastSearchQuery()?.getQuery() ?? '';
			},
			watchListScroll() {
				this.dialog?.getTabs().forEach(tab => {
					const container = tab.getContainer();
					if (this.scrollContainers.has(container)) {
						return;
					}
					this.scrollContainers.add(container);
					main_core.Event.bind(container, 'scroll', this.onListScroll);
				});
			},
			unwatchListScroll() {
				this.scrollContainers.forEach(container => {
					main_core.Event.unbind(container, 'scroll', this.onListScroll);
				});
				this.scrollContainers.clear();
			},
			onListScroll(event) {
				const container = event.currentTarget;
				const distanceToBottom = container.scrollHeight - container.scrollTop - container.clientHeight;
				if (distanceToBottom > PAGE_LOAD_DISTANCE) {
					return;
				}
				void this.loadNextPage();
			},
			// The first page of every list — the recent one and the one of each search query — is
			// already answered by the server, so the paging goes on from the second one.
			async loadNextPage() {
				if (this.dialog === null) {
					return;
				}
				const tabId = this.getListTabId();
				const searchQuery = this.getSearchQuery();
				const key = `${tabId}:${searchQuery}`;
				if (this.page.key !== key) {
					this.page = {
						key,
						loadedPages: 1,
						isLoading: false,
						isFinished: false
					};
				}
				if (this.page.isLoading || this.page.isFinished) {
					return;
				}
				this.page.isLoading = true;
				const types = await booking_feature_resourceType.resourceTypeFeature.loadPage({
					offset: this.page.loadedPages * TYPES_PAGE_SIZE,
					limit: TYPES_PAGE_SIZE,
					searchQuery
				});

				// The list has been searched anew or closed while the page was on its way.
				if (this.dialog === null || this.page.key !== key) {
					return;
				}
				this.page.isLoading = false;
				this.page.loadedPages += 1;
				// An empty page is the end of the list: the feature answers so both at the end of the
				// types and on a failed request.
				this.page.isFinished = types.length === 0;
				types.forEach(type => {
					this.dialog.addItem(this.prepareTypeToDialog(type, {
						tabs: tabId
					}));
				});
				this.updateItems();
			},
			/**
			 * `ui.entity-selector` keeps the chosen item out of the results of a search: its
			 * `SearchEngine.matchItems()` skips everything that `isSelected()`. That is the rule of a
			 * tag selector, where the chosen item is already shown as a tag and has no business being
			 * offered a second time — and this list inherits it although it is a single-choice
			 * dropdown, where the mark means «this is the one chosen now» and nothing more. Searching
			 * for the name of the chosen type found nothing at all because of it (ERR-008).
			 *
			 * The mark is taken off for the length of the match and put back the moment the results
			 * are ready, so the library sorts and highlights the chosen type together with the rest of
			 * them instead of the field hanging it onto the list afterwards. Neither step is an event
			 * for anyone: the type of the wizard is not being changed here.
			 */
			unmarkChosenType() {
				this.unmarkedItem = this.selectedTypeId === null ? null : this.getItem(this.selectedTypeId);
				this.unmarkedItem?.deselect({
					emitEvents: false,
					animate: false
				});
			},
			markChosenTypeBack() {
				this.unmarkedItem?.select({
					emitEvents: false,
					animate: false
				});
				this.unmarkedItem = null;
			},
			onDialogSearch(event) {
				this.markChosenTypeBack();
				this.toggleCreateItem(event.getData().query);
				this.updateItems();
			},
			onSearchTabLoad() {
				this.toggleCreateItem(this.getSearchQuery());
				this.updateItems();
			},
			// The uniqueness of a name belongs to the server; the check here only takes the button of
			// the creation away, so that a name already taken is not offered as a new type.
			normalizeTypeName(name) {
				return name.trim().toLowerCase().replaceAll('ё', 'е');
			},
			isTypeNameTaken(name) {
				const normalized = this.normalizeTypeName(name ?? '');
				if (normalized === '' || this.dialog === null) {
					return false;
				}
				return this.dialog.getItems().some(item => {
					return this.normalizeTypeName(item.getTitle()) === normalized;
				});
			},
			toggleCreateItem(query) {
				const searchTab = this.dialog?.getSearchTab() ?? null;
				if (searchTab === null) {
					return;
				}
				const isAllowed = !this.isTypeNameTaken(query);
				if (isAllowed === this.isCreateItemAllowed) {
					return;
				}
				this.isCreateItemAllowed = isAllowed;
				if (isAllowed) {
					searchTab.setAllowCreateItem(true, {
						label: this.loc('BRCW_SETTINGS_CARD_TYPE_SELECTOR_CREATE_BTN')
					});

					// `setAllowCreateItem()` builds a footer anew, and a footer learns the typed name
					// from the `onSearch` event of the dialog — the very event being handled here,
					// which the newborn has missed. Without this the button of the creation comes back
					// nameless and stays so until the next keystroke. The name is written the way the
					// footer writes it itself when the event does reach it.
					const queryContainer = searchTab.getFooter()?.getQueryContainer() ?? null;
					if (queryContainer !== null) {
						queryContainer.textContent = query;
					}
					return;
				}

				// A name that is taken leaves the footer of the list empty: the type with that name is
				// in the results above it, so the user has it in front of them and picks it. A plaque
				// saying the same in words would only stand between them and it.
				searchTab.setAllowCreateItem(false);
			},
			startEdit(typeId) {
				if (this.editingTypeId === typeId) {
					return;
				}
				const item = this.getItem(typeId);
				if (item === null) {
					return;
				}
				this.stopEdit();
				this.editingTypeId = typeId;
				this.editingTypeName = item.getTitle();
				this.holdForEdit();
				void this.$nextTick(() => {
					this.attachItemNodes();
					this.$refs.typeNameEditor?.focusInput();
				});
			},
			stopEdit() {
				const typeId = this.editingTypeId;
				if (typeId === null) {
					return;
				}

				// The identifier is dropped first: the blur of the input below saves the name and can
				// come back here through the `save` and `cancel` events of the editor.
				this.editingTypeId = null;
				this.editingTypeName = '';
				const editorElement = this.$refs.typeNameEditor?.$el;
				if (editorElement) {
					if (editorElement.contains(document.activeElement)) {
						document.activeElement.blur();
					}
					this.moveInto(editorElement, this.$refs.itemHosts);
				}
				this.getItem(typeId)?.getNodes().forEach(node => {
					this.toggleNodeEditing(node, false);
				});
				this.release();
			},
			// Both answers of the editor can come from the one left behind by a switch to another item:
			// its blur saves the name after the new editing has already started.
			onEditorSave({
				id,
				name
			}) {
				this.getItem(id)?.setTitle(name);
				if (this.selectedTypeId === id) {
					this.typeName = name;
				}
				this.stopEditOf(id);
				this.attachItemNodes();
				ui_notificationManager.Notifier.notify({
					id: main_core.Text.getRandom(),
					text: this.loc('BRCW_TYPE_RENAMED_NOTIFY')
				});
			},
			onEditorCancel({
				id,
				byEscape
			}) {
				if (this.editingTypeId === id) {
					this.escapeEndedEditing = byEscape === true;
				}
				this.stopEditOf(id);
			},
			stopEditOf(typeId) {
				if (this.editingTypeId === typeId) {
					this.stopEdit();
				}
			},
			confirmEdit(typeId) {
				if (this.editingTypeId !== typeId) {
					return;
				}
				void this.$refs.typeNameEditor?.save();
			},
			cancelEdit(typeId) {
				if (this.editingTypeId !== typeId) {
					return;
				}
				const editor = this.$refs.typeNameEditor ?? null;
				if (editor === null) {
					this.stopEdit();
					return;
				}
				editor.cancel();
				// The editing was ended by the mouse, so no Escape is on its way to be swallowed.
				this.escapeEndedEditing = false;
			},
			async removeType(typeId) {
				this.stopEdit();
				const resourceType = this.getResourceTypeOf(typeId);
				if (resourceType === null) {
					return;
				}
				await new booking_lib_removeResourceType.RemoveResourceType(resourceType, {
					onHold: this.holdForDialog,
					onRelease: this.release
				}).run();
			},
			collectStoredTypeIds() {
				return new Set((this.storedTypes ?? []).map(type => Number(type.id)));
			},
			/**
			 * The items of `ui.entity-selector` are drawn once and know nothing of the store, so the
			 * list is brought in line with it here: a type that has left the store leaves the list, a
			 * renamed one gets its name, and the number of resources - which the transfer of a removal
			 * changes for the target type - is redrawn from the store as well (AC-079, ERR-004).
			 */
			syncItemsWithStore() {
				const storedTypes = this.storedTypes;
				if (storedTypes === null) {
					return;
				}
				const storedById = new Map(storedTypes.map(type => [Number(type.id), type]));
				const goneTypeIds = new Set([...this.knownTypeIds].filter(typeId => !storedById.has(typeId)));
				this.knownTypeIds = new Set(storedById.keys());
				this.syncSelectedTypeName(storedById);
				if (this.dialog === null) {
					return;
				}
				let isListChanged = false;

				// The items are taken as they are now: the removal below changes the list of the dialog.
				[...this.dialog.getItems()].forEach(item => {
					const typeId = Number(item.getId());
					const storedType = storedById.get(typeId) ?? null;
					if (storedType === null) {
						if (goneTypeIds.has(typeId)) {
							this.stopEditOf(typeId);
							this.dialog.removeItem(item);
							isListChanged = true;
						}
						return;
					}
					this.syncItemWithType(item, storedType);
				});
				if (isListChanged) {
					this.updateItems();
					return;
				}
				this.attachItemNodes();
			},
			getStoredTypeName(typeId) {
				const getById = this.$store?.getters?.[`${booking_const.Model.ResourceTypes}/getById`] ?? null;
				if (getById === null) {
					return null;
				}
				return getById(typeId)?.name ?? null;
			},
			// The name of the chosen type is shown by the closed field too, so it follows the store
			// whether the list has ever been opened or not. A type the store does not hold is left
			// alone: it is not a removed one, and a removal clears the field by its own road.
			syncSelectedTypeName(storedById) {
				const selectedType = this.selectedTypeId === null ? null : storedById.get(this.selectedTypeId) ?? null;
				if (selectedType !== null && selectedType.name !== this.typeName) {
					this.typeName = selectedType.name;
				}
			},
			syncItemWithType(item, storedType) {
				if (item.getTitle() !== storedType.name) {
					item.setTitle(storedType.name);
				}
				const phrase = this.getResourcesPhrase(storedType.resourcesCnt);
				if (item.getSubtitle() !== phrase) {
					item.setSubtitle(phrase);
				}
			},
			getResourceTypeOf(typeId) {
				const storedType = this.$store.getters[`${booking_const.Model.ResourceTypes}/getById`](typeId);
				if (storedType) {
					return storedType;
				}

				// The list can hold a type the store has not loaded: the server then answers the
				// removal with the actual counter and the dialog redraws itself (ERR-005).
				const item = this.getItem(typeId);
				return item === null ? null : {
					id: typeId,
					name: item.getTitle(),
					resourcesCnt: 0
				};
			},
			holdForEdit() {
				// `dialog.freeze()` is no good while the name is edited: its `ui-selector-dialog--freeze`
				// class is `pointer-events: none` and would kill the very interaction with the item the
				// list is held open for.
				this.dialog?.getPopup()?.setAutoHide(false);
			},
			holdForDialog() {
				// A modal dialog needs the opposite: `freeze()` drops `hideByEsc` too, without which Esc
				// would close the list together with the dialog.
				this.dialog?.freeze();
			},
			release() {
				if (this.dialog === null) {
					return;
				}
				if (this.dialog.isFrozen()) {
					this.dialog.unfreeze();
				}
				this.dialog.getPopup()?.setAutoHide(true);
			},
			// The popup closes by Esc from a capture listener on the document, so the key is caught one
			// step earlier — on the window — while the list is held open for the editing.
			stopEscapeWhileEditing(event) {
				const holdsTheList = this.editingTypeId !== null || this.escapeEndedEditing;
				this.escapeEndedEditing = false;
				if (holdsTheList && event.key === 'Escape') {
					event.stopPropagation();
				}
			}
		},
		template: `
		<div class="ui-form-row booking--rcw--type-field">
			<div class="ui-form-label">
				<div class="ui-ctl-label-text">
					{{ loc('BRCW_SETTINGS_CARD_TYPE_LABEL') }}
				</div>
			</div>
			<div class="ui-form-content booking--rcw--field-with-validation">
				<div class="ui-ctl ui-ctl-after-icon ui-ctl-dropdown ui-ctl-w100">
					<div ref="typeSelectorAngle" class="ui-ctl-after ui-ctl-icon-angle"></div>
					<div
						data-id="brcw-settings-resource-type-selector"
						class="ui-ctl-element resource-creation-wizard__form-settings-element"
						:class="{'--placeholder': !typeName, '--error': errorPhrase !== ''}"
						@click="showTypeSelector"
					>
						{{ typeName || loc('BRCW_SETTINGS_CARD_TYPE_PLACEHOLDER') }}
					</div>
				</div>
				<UiErrorMessage
					v-if="errorPhrase !== ''"
					data-element="brcw-type-field-error"
					:message="loc(errorPhrase)"
				/>
				<div ref="itemHosts" class="booking--rcw--type-item-hosts">
					<TypeItemActions
						v-for="itemNode of itemNodes"
						:key="itemNode.key"
						:ref="(component) => setItemActionsElement(component, itemNode.key)"
						:typeId="itemNode.typeId"
						:editing="itemNode.typeId === editingTypeId"
						@startEdit="startEdit"
						@remove="removeType"
						@confirmEdit="confirmEdit"
						@cancelEdit="cancelEdit"
					/>
					<TypeNameEditor
						v-if="editingType"
						:key="editingTypeId"
						ref="typeNameEditor"
						:resourceType="editingType"
						@save="onEditorSave"
						@cancel="onEditorCancel"
					/>
				</div>
			</div>
		</div>
	`
	};

	// @vue/component
	const DescriptionField = {
		name: 'ResourceDescriptionField',
		components: {
			EmptyRichLoc: booking_component_helpDeskLoc.EmptyRichLoc
		},
		props: {
			description: {
				type: String,
				default: ''
			}
		},
		emits: ['descriptionUpdate'],
		computed: {
			localDescription: {
				get() {
					return this.description;
				},
				set(value) {
					this.$emit('descriptionUpdate', value);
				}
			}
		},
		template: `
		<div class="ui-form-row booking--rcw--description-field">
			<div class="ui-form-label">
				<label class="ui-ctl-label-text" for="brcw-settings-resource-description">
					{{ loc('BRCW_SETTINGS_CARD_DESCRIPTION_LABEL') }}
				</label>
			</div>
			<div class="ui-form-content booking--rcw--field-with-validation booking--rcw--resource-description">
				<div class="ui-ctl ui-ctl-textbox ui-ctl-w100">
					<textarea
						data-id="brcw-settings-resource-description-input"
						v-model.trim="localDescription"
						id="brcw-settings-resource-description"
						class="ui-ctl-element"
						:placeholder="loc('BRCW_SETTINGS_CARD_DESCRIPTION_PLACEHOLDER')"
					></textarea>
				</div>
			</div>
		</div>
	`
	};

	const TitleLayout = {
		name: 'ResourceSettingsCardTitleLayout',
		props: {
			title: {
				type: String,
				required: true
			},
			iconType: {
				type: String,
				required: true
			},
			iconColor: {
				type: String,
				default: 'var(--ui-color-primary)'
			}
		},
		components: {
			Icon: ui_iconSet_api_vue.BIcon
		},
		template: `
		<div class="resource-creation-wizard__form-settings-title-row">
			<Icon
				:name="iconType"
				:color="iconColor"
				:size="24"
			/>
			<div class="resource-creation-wizard__form-settings-title">
				{{ title }}
			</div>
		</div>
	`
	};

	const TextLayout = {
		name: 'ResourceSettingsCardTextLayout',
		props: {
			type: {
				type: String,
				required: true
			},
			text: {
				type: String,
				required: true
			}
		},
		setup(props) {
			return {
				code: booking_const.HelpDesk[`Resource${props.type}`].code,
				anchorCode: booking_const.HelpDesk[`Resource${props.type}`].anchorCode
			};
		},
		components: {
			HelpDeskLoc: booking_component_helpDeskLoc.HelpDeskLoc
		},
		template: `
		<div class="resource-creation-wizard__form-settings-text-row">
			<HelpDeskLoc
				:message="text"
				:code="code"
				:anchor="anchorCode"
				class="resource-creation-wizard__form-settings-text"
			/>
		</div>
	`
	};

	// @vue/component
	const BaseFields = {
		name: 'ResourceSettingsCardBaseFields',
		components: {
			TitleLayout,
			TextLayout,
			NameField,
			TypeField,
			DescriptionField,
			AvatarField,
			BIcon: ui_iconSet_api_vue.BIcon
		},
		props: {
			initialResourceName: {
				type: String,
				default: ''
			},
			initialResourceDescription: {
				type: String,
				default: ''
			},
			initialResourceType: {
				type: Object,
				required: true
			},
			initialResourceAvatarUrl: {
				type: String,
				default: ''
			}
		},
		emits: ['nameUpdate', 'descriptionUpdate', 'typeUpdate', 'avatarFileUpdate'],
		setup() {
			return {
				IconSet: ui_iconSet_api_vue.Set,
				Actions: ui_iconSet_api_core.Actions
			};
		},
		data() {
			return {
				additionalInfoExpanded: this.initialAdditionalInfoExpanded(),
				selectedTypeRemoved: false
			};
		},
		computed: {
			invalidResourceName() {
				return this.$store.state[booking_const.Model.ResourceCreationWizard].invalidResourceName;
			},
			invalidResourceType() {
				return this.$store.state[booking_const.Model.ResourceCreationWizard].invalidResourceType;
			},
			selectedTypeId() {
				const typeId = Number(this.initialResourceType.typeId);

				// The category «none» of the first step leaves 0 for «no type chosen yet», as the rest of
				// the wizard reads it, and a type never chosen is not a removed one.
				return typeId > 0 ? typeId : null;
			},
			// The type chosen in the wizard can be removed while it is open — by this user, by another
			// one through a push, or the server can say so in answer to the saving — and the store is
			// the only place that knows about it.
			selectedTypeMissing() {
				if (this.selectedTypeId === null) {
					return false;
				}
				return !this.$store.getters[`${booking_const.Model.ResourceTypes}/getById`](this.selectedTypeId);
			}
		},
		watch: {
			invalidResourceName(invalid) {
				if (invalid) {
					this.scrollToBaseFieldsForm();
				}
			},
			invalidResourceType(invalid) {
				if (invalid) {
					this.scrollToBaseFieldsForm();
				}
			},
			// `immediate`: only the current card of the wizard is mounted, so the step comes back to
			// the settings with the type already gone from the store.
			selectedTypeMissing: {
				immediate: true,
				handler(missing) {
					if (missing) {
						this.followRemovedType();
					}
				}
			}
		},
		methods: {
			// A type is removed either with a transfer of its resources into another one or without
			// any. With a transfer the resource of the wizard has travelled together with the rest of
			// them, so the field shows the type they landed in — no error and nothing for the user to
			// do. A resource that has never been saved has no identifier to travel with, but the
			// intent «a resource of this type» moves into the merged type all the same, so it follows
			// the transfer too. Without a transfer there is nowhere to follow and the field is cleared
			// and marked (AC-082, AC-059, ERR-003).
			followRemovedType() {
				const movedToTypeId = this.$store.getters[`${booking_const.Model.ResourceTypes}/getMovedToId`](this.selectedTypeId);
				if (movedToTypeId === null || movedToTypeId === undefined) {
					this.forgetRemovedType();
					return;
				}
				this.selectedTypeRemoved = false;

				// The mutation and not the action of the same name: the transfer repoints the resource
				// and leaves everything else of it alone, exactly as the server does, while the action
				// would re-seed the notification settings from the type the way a choice of the user
				// does and lose what the user has set in the wizard.
				this.$store.commit(`${booking_const.Model.ResourceCreationWizard}/updateResource`, {
					typeId: movedToTypeId
				});
				void this.$store.dispatch(`${booking_const.Model.ResourceCreationWizard}/setInvalidResourceType`, false);
			},
			forgetRemovedType() {
				this.selectedTypeRemoved = true;
				void this.$store.dispatch(`${booking_const.Model.ResourceCreationWizard}/updateResource`, {
					typeId: null
				});
				void this.$store.dispatch(`${booking_const.Model.ResourceCreationWizard}/setInvalidResourceType`, true);
			},
			onTypeUpdate(typeId) {
				this.selectedTypeRemoved = false;
				this.$emit('typeUpdate', typeId);
			},
			scrollToBaseFieldsForm() {
				this.$refs.baseFieldsForm?.scrollIntoView(true, {
					behavior: 'smooth',
					block: 'center'
				});
			},
			initialAdditionalInfoExpanded() {
				return this.initialResourceAvatarUrl.length > 0 || this.initialResourceDescription.length > 0;
			},
			toggleAdditionalInfo() {
				this.additionalInfoExpanded = !this.additionalInfoExpanded;
			}
		},
		template: `
		<div ref="baseFieldsForm" class="ui-form resource-creation-wizard__form-settings --base">
			<TitleLayout
				:title="loc('BRCW_SETTINGS_CARD_BASE_TITLE')"
				:icon-type="IconSet.INFO"
			/>
			<TextLayout
				type="BaseFields"
				:text="loc('BRCW_SETTINGS_CARD_BASE_DESCRIPTION')"
			/>
			<div class="ui-form-row-inline booking--rcw--form-row-align">
				<NameField
					:resourceName="initialResourceName"
					:invalid="invalidResourceName"
					@nameUpdate="$emit('nameUpdate', $event)"
				/>
				<TypeField
					:initialTypeId="initialResourceType.typeId"
					:initialTypeName="initialResourceType.typeName"
					:invalid="invalidResourceType"
					:deleted="selectedTypeRemoved"
					@typeUpdate="onTypeUpdate"
				/>
			</div>
			<div class="booking--rcw--additional-info">
				<div class="booking--rcw--additional-info-header" @click="toggleAdditionalInfo">
					<span class="booking--rcw--additional-info-title">
						{{ loc('BRCW_SETTINGS_CARD_ADDITIONAL_INFO_TITLE') }}
					</span>
					<BIcon :name="additionalInfoExpanded ? Actions.CHEVRON_UP : Actions.CHEVRON_DOWN" />
				</div>
				<Transition name="booking--rcw--additional-info">
					<div v-if="additionalInfoExpanded" class="booking--rcw--additional-info-content">
						<AvatarField
							:avatarUrl="initialResourceAvatarUrl"
							@avatarFileUpdate="$emit('avatarFileUpdate', $event)"
						/>
						<DescriptionField
							:description="initialResourceDescription"
							@descriptionUpdate="$emit('descriptionUpdate', $event)"
						/>
					</div>
				</Transition>
			</div>
		</div>
	`
	};

	const {
		mapGetters: mapResourceGetters$6,
		mapActions: mapActions$4
	} = ui_vue3_vuex.createNamespacedHelpers(booking_const.Model.ResourceCreationWizard);

	// A local entity without a provider: the categories are already loaded, so the dialog asks the server for nothing.
	const categoryEntityId = 'booking-deal-category';
	// The dropdown mode hides the label of this tab, so the list is drawn without a column of tabs.
	const categoryTabId = 'recents';

	// @vue/component
	const Deal = {
		name: 'ResourceSettingsCardDeal',
		components: {
			Switcher: booking_component_switcher.Switcher,
			TitleLayout,
			UiErrorMessage: booking_component_uiErrorMessage.UiErrorMessage
		},
		setup() {
			return {
				titleIconType: ui_iconSet_api_vue.CRM.DEAL
			};
		},
		data() {
			return {
				isLoaded: false,
				crmAvailable: false,
				categories: [],
				defaultCategoryId: 0,
				currentCategoryMissing: false,
				isDialogShown: false,
				labelId: `booking-rcw-deal-category-label-${main_core.Text.getRandom(4)}`,
				valueId: `booking-rcw-deal-category-value-${main_core.Text.getRandom(4)}`
			};
		},
		computed: {
			...mapResourceGetters$6({
				resource: 'getResource'
			}),
			title() {
				return this.loc('BRCW_SETTINGS_CARD_INTEGRATION_DEAL_TITLE');
			},
			isEnabled: {
				get() {
					return this.resource.isDealCreationEnabled ?? true;
				},
				set(isDealCreationEnabled) {
					this.updateResource({
						isDealCreationEnabled
					});
				}
			},
			categoryId() {
				return this.resource.dealCategoryId ?? null;
			},
			// A saved category stays on the list even when the user may not add deals to it,
			// otherwise opening the wizard would silently drop it (AC-004).
			availableCategories() {
				return this.categories.filter(category => category.canAdd || category.id === this.categoryId);
			},
			selectedCategory() {
				const id = this.categoryId ?? this.defaultCategoryId;
				return this.categories.find(category => category.id === id) ?? null;
			},
			categoryTitle() {
				if (!this.selectedCategory) {
					return '';
				}
				return this.selectedCategory.name ?? this.loc('BRCW_SETTINGS_CARD_INTEGRATION_DEAL_SETTING_CATEGORY_HIDDEN');
			},
			// Only a category the user may add deals to can be picked (AC-003); the saved one stays in
			// the field even without that right (AC-004), which is why the two lists differ.
			selectableCategories() {
				return this.categories.filter(category => category.canAdd);
			},
			hasCategories() {
				return this.availableCategories.length > 0;
			},
			isVisible() {
				return this.isLoaded && this.crmAvailable;
			}
		},
		watch: {
			selectableCategories() {
				this.destroyDialog();
			}
		},
		async created() {
			this.dialog = null;
			await this.loadCategories();
		},
		beforeUnmount() {
			this.destroyDialog();
		},
		methods: {
			...mapActions$4(['updateResource']),
			async loadCategories() {
				const list = await booking_feature_dealCategory.dealCategoryFeature.getList(this.categoryId);
				this.crmAvailable = list.crmAvailable;
				this.categories = list.categories;
				this.defaultCategoryId = list.defaultCategoryId;
				this.currentCategoryMissing = list.currentCategoryMissing;
				this.isLoaded = true;
			},
			toggleEnabled() {
				this.isEnabled = !this.isEnabled;
			},
			updateCategoryId(dealCategoryId) {
				this.updateResource({
					dealCategoryId
				});
				this.currentCategoryMissing = false;
			},
			showDialog() {
				if (this.isDialogShown) {
					this.dialog?.hide();
					return;
				}
				if (this.selectableCategories.length === 0) {
					return;
				}
				this.dialog ??= this.createDialog();
				this.dialog.setTargetNode(this.$refs.categoryField);
				this.markSelectedCategory();
				this.dialog.show();
				this.isDialogShown = true;
			},
			createDialog() {
				return new ui_entitySelector.Dialog({
					targetNode: this.$refs.categoryField,
					width: 290,
					height: 340,
					multiple: false,
					dropdownMode: true,
					compactView: true,
					enableSearch: true,
					cacheable: true,
					showAvatars: false,
					ariaLabel: this.loc('BRCW_SETTINGS_CARD_INTEGRATION_DEAL_SETTING_CATEGORY_TITLE'),
					// A click on the field itself toggles the dialog instead of closing and reopening it at once.
					autoHideHandler: event => !this.$refs.categoryField?.contains(event.target),
					popupOptions: {
						targetContainer: this.$root.$el?.querySelector('.resource-creation-wizard__wrapper')
					},
					entities: [{
						id: categoryEntityId,
						dynamicLoad: false,
						dynamicSearch: false
					}],
					items: this.selectableCategories.map(category => ({
						id: category.id,
						entityId: categoryEntityId,
						tabs: categoryTabId,
						title: category.name ?? this.loc('BRCW_SETTINGS_CARD_INTEGRATION_DEAL_SETTING_CATEGORY_HIDDEN')
					})),
					events: {
						'Item:onSelect': event => {
							this.updateCategoryId(event.getData().item.getId());
						},
						'Item:onBeforeDeselect': this.handleBeforeDeselect,
						onHide: () => {
							this.isDialogShown = false;
						}
					}
				});
			},
			// A click on the marked category confirms it instead of leaving the field without a choice:
			// a new resource shows the default category before anything is written into it.
			// The dialog deselects on its own too, while another item gets selected, and passes no node then.
			handleBeforeDeselect(event) {
				const {
					item,
					node
				} = event.getData();
				if (!node) {
					return;
				}
				event.preventDefault();
				this.updateCategoryId(item.getId());
				this.dialog.hide();
			},
			markSelectedCategory() {
				const item = this.dialog.getItem([categoryEntityId, this.selectedCategory?.id]);
				if (item) {
					item.select({
						emitEvents: false
					});
				} else {
					this.dialog.deselectAll();
				}
			},
			destroyDialog() {
				this.dialog?.destroy();
				this.dialog = null;
				this.isDialogShown = false;
			}
		},
		template: `
		<div
			v-if="isVisible"
			class="ui-form resource-creation-wizard__form-settings booking--rcw--deal"
			data-id="brcw-resource-settings-deal"
		>
			<div class="resource-creation-wizard__form-settings-header-row">
				<TitleLayout
					:title="title"
					:iconType="titleIconType"
				/>
				<Switcher
					data-id="resource-creation-wizard__form-settings-switcher-deal"
					:hiddenText="true"
					:accessible="true"
					:ariaLabel="title"
					:model-value="isEnabled"
					@toggle="toggleEnabled"
				/>
			</div>
			<div class="resource-creation-wizard__form-settings-text">
				{{ loc('BRCW_SETTINGS_CARD_INTEGRATION_DEAL_TEXT') }}
			</div>
			<div v-if="isEnabled" class="booking--rcw--deal-category">
				<div class="ui-form-label">
					<div :id="labelId" class="ui-ctl-label-text">
						{{ loc('BRCW_SETTINGS_CARD_INTEGRATION_DEAL_SETTING_CATEGORY_TITLE') }}
					</div>
				</div>
				<div
					v-if="hasCategories"
					ref="categoryField"
					class="ui-ctl ui-ctl-after-icon ui-ctl-dropdown ui-ctl-w100"
					data-id="brcw-settings-deal-category-selector"
					role="button"
					tabindex="0"
					aria-haspopup="dialog"
					:aria-expanded="isDialogShown"
					:aria-labelledby="labelId + ' ' + valueId"
					@click="showDialog"
					@keydown.enter.prevent="showDialog"
					@keydown.space.prevent="showDialog"
				>
					<div :id="valueId" class="ui-ctl-element">{{ categoryTitle }}</div>
					<div class="ui-ctl-after ui-ctl-icon-angle"></div>
				</div>
				<div
					v-else
					class="booking--rcw--deal-empty"
					data-id="brcw-settings-deal-category-empty"
				>
					{{ loc('BRCW_SETTINGS_CARD_INTEGRATION_DEAL_SETTING_CATEGORY_EMPTY') }}
				</div>
				<div v-if="hasCategories" class="booking--rcw--deal-hint">
					{{ loc('BRCW_SETTINGS_CARD_INTEGRATION_DEAL_SETTING_CATEGORY_TEXT') }}
				</div>
				<UiErrorMessage
					v-if="currentCategoryMissing"
					:message="loc('BRCW_SETTINGS_CARD_INTEGRATION_DEAL_SETTING_CATEGORY_ERROR_MESSAGE')"
				/>
			</div>
		</div>
	`
	};

	// @vue/component
	const SettingsItem = {
		name: 'IntegrationSettingsItem',
		components: {
			UiErrorMessage: booking_component_uiErrorMessage.UiErrorMessage
		},
		props: {
			title: {
				type: String,
				required: true
			},
			description: {
				type: String,
				required: true
			},
			errorMessage: {
				type: String,
				default: null
			},
			errorId: {
				type: String,
				default: null
			},
			errorTestId: {
				type: String,
				default: null
			}
		},
		template: `
		<div class="resource-creation-wizard__integration-block-settings-item">
			<div class="resource-creation-wizard__integration-block-settings-item-info">
				<div class="resource-creation-wizard__integration-block-settings-item-info-title">
					{{ title }}
				</div>
				<div class="resource-creation-wizard__integration-block-settings-item-info-description">
					{{ description }}
				</div>
			</div>
			<slot/>
			<UiErrorMessage v-if="errorMessage" :id="errorId" :data-testid="errorTestId" :message="errorMessage"/>
		</div>
	`
	};

	// @vue/component
	const SettingsSelector = {
		name: 'SettingsSelector',
		props: {
			values: {
				type: Array,
				required: true
			},
			entitiesId: {
				type: String,
				required: true
			},
			multiple: {
				type: Boolean,
				default: true
			},
			disabled: {
				type: Boolean,
				default: false
			},
			emptyTitle: {
				type: String,
				default: ''
			},
			emptySubtitle: {
				type: String,
				default: ''
			},
			describedBy: {
				type: String,
				default: null
			},
			invalid: {
				type: Boolean,
				default: false
			}
		},
		emits: ['change'],
		watch: {
			disabled: {
				handler(disabled) {
					this.selector?.setLocked(disabled);
				},
				immediate: true
			},
			describedBy() {
				this.updateValidityAttributes();
			},
			invalid() {
				this.updateValidityAttributes();
			}
		},
		created() {
			this.selector = this.createSelector();
		},
		mounted() {
			this.mountSelector();
			this.updateValidityAttributes();
		},
		beforeUnmount() {
			this.destroySelector();
		},
		methods: {
			createSelector() {
				const showEmptyState = this.emptyTitle && this.emptySubtitle;
				const emptyState = showEmptyState ? {
					recentTabOptions: {
						visible: false
					},
					searchTabOptions: {
						stub: true,
						stubOptions: {
							title: this.emptyTitle,
							subtitle: this.emptySubtitle
						}
					},
					tabs: [{
						id: this.entitiesId,
						stub: true,
						stubOptions: {
							title: this.emptyTitle,
							subtitle: this.emptySubtitle
						}
					}]
				} : {};
				const tagSelectionOptions = {
					multiple: this.multiple,
					addButtonCaption: this.loc('BRCW_SETTINGS_CARD_INTEGRATION_SELECTOR_BTN'),
					showCreateButton: false,
					maxHeight: 40,
					dialogOptions: {
						context: 'bookingResourceIntersection',
						width: 290,
						height: 340,
						dropdownMode: true,
						compactView: true,
						enableSearch: true,
						cacheable: true,
						showAvatars: false,
						popupOptions: {
							targetContainer: this.$root.$el.querySelector('.resource-creation-wizard__wrapper')
						},
						entities: [{
							id: this.entitiesId,
							dynamicLoad: true,
							dynamicSearch: true
						}],
						preselectedItems: this.values.map(id => [this.entitiesId, id]),
						events: {
							'Item:onSelect': event => {
								this.select(event.getData().item.id);
							},
							'Item:onDeselect': event => {
								this.deselect(event.getData().item.id);
							},
							onLoad: () => {
								if (!showEmptyState) {
									return;
								}
								const tab = this.selector.dialog.tabs.get(this.entitiesId);
								if (tab?.dialog.items.size === 0) {
									tab.getStub()?.show();
								}
							}
						},
						...emptyState
					}
				};
				return new ui_entitySelector.TagSelector(tagSelectionOptions);
			},
			select(itemId) {
				const itemsSet = new Set(this.values);
				itemsSet.add(itemId);
				this.$emit('change', [...itemsSet]);
			},
			deselect(itemId) {
				this.$emit('change', this.values.filter(id => id !== itemId));
			},
			mountSelector() {
				this.selector.renderTo(this.$refs.settingsSelector);
				if (this.disabled) {
					this.selector.setLocked(this.disabled);
				}
			},
			updateValidityAttributes() {
				// the wrapper is not focusable, so the attributes have to land on the selector's own controls
				const attributes = {
					'aria-describedby': this.describedBy,
					'aria-invalid': this.invalid ? 'true' : null
				};
				main_core.Dom.attr(this.selector?.getTextBox(), attributes);
				main_core.Dom.attr(this.selector?.getAddButtonLink(), attributes);
			},
			destroySelector() {
				this.selector.getDialog().destroy();
				this.selector = null;
				this.$refs.settingsSelector.innerHTML = '';
			}
		},
		template: `
		<div
			ref="settingsSelector"
			class="resource-creation-wizard__integration-block-settings-selector"
		></div>
	`
	};

	const {
		mapGetters: mapResourceGetters$5,
		mapActions: mapActions$3
	} = ui_vue3_vuex.createNamespacedHelpers(booking_const.Model.ResourceCreationWizard);
	const userErrorId = 'resource-creation-wizard__integration-block-users-error';
	const roomErrorId = 'resource-creation-wizard__integration-block-resource-error';
	function prefersReducedMotion() {
		if (!main_core.Type.isFunction(window.matchMedia)) {
			return false;
		}
		return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
	}

	// @vue/component
	const IntegrationCalendar = {
		name: 'IntegrationCalendar',
		components: {
			BIcon: ui_iconSet_api_vue.BIcon,
			Switcher: booking_component_switcher.Switcher,
			SettingsItem,
			SettingsSelector,
			UiReminder: booking_component_reminder.Reminder
		},
		setup() {
			const entityRoomId = booking_const.EntitySelectorEntity.Room;
			const entityUserId = booking_const.EntitySelectorEntity.User;
			return {
				entityRoomId,
				entityUserId,
				userErrorId,
				roomErrorId,
				Main: ui_iconSet_api_vue.Main
			};
		},
		data() {
			return {
				isVisible: null
			};
		},
		computed: {
			...mapResourceGetters$5({
				entityCalendar: 'entityCalendar',
				isIntegrationCalendarEnabled: 'isIntegrationCalendarEnabled',
				invalidIntegrationCalendarUser: 'invalidIntegrationCalendarUser',
				invalidIntegrationCalendarRoom: 'invalidIntegrationCalendarRoom'
			}),
			featureEnabled() {
				return this.$store.state[booking_const.Model.Interface].enabledFeature.bookingCalendar;
			},
			isEnabled: {
				get() {
					return this.featureEnabled && this.$store.getters[`${booking_const.Model.ResourceCreationWizard}/isIntegrationCalendarEnabled`];
				},
				set(isIntegrationCalendarEnabled) {
					this.$store.dispatch(`${booking_const.Model.ResourceCreationWizard}/setIsIntegrationCalendarEnabled`, isIntegrationCalendarEnabled);
				}
			},
			reminders: {
				get() {
					return (this.entityCalendar?.data?.reminders || []).map(r => r.count);
				},
				set(reminders) {
					this.updateResourceEntityCalendar({
						reminders: reminders.map(r => {
							return {
								type: 'min',
								count: r
							};
						})
					});
				}
			},
			isDisabled() {
				if (!this.isEnabled) {
					return true;
				}
				return !this.isEnabled || !this.entityCalendar || this.entityCalendar?.data.userIds.length === 0;
			},
			userErrorMessage() {
				if (!this.isEnabled || !this.invalidIntegrationCalendarUser) {
					return null;
				}
				return this.loc('BRCW_SETTINGS_CARD_INTEGRATION_CALENDAR_SETTING_USER_ERROR_MESSAGE');
			},
			roomErrorMessage() {
				if (!this.isEnabled || !this.invalidIntegrationCalendarRoom) {
					return null;
				}
				return this.loc('BRCW_SETTINGS_CARD_INTEGRATION_CALENDAR_SETTING_ROOM_ERROR_ACCESS');
			}
		},
		watch: {
			invalidIntegrationCalendarUser(invalid) {
				if (invalid) {
					this.revealFieldError('user');
				}
			},
			invalidIntegrationCalendarRoom(invalid) {
				if (invalid) {
					this.revealFieldError('room');
				}
			}
		},
		beforeMount() {
			this.isVisible = this.featureEnabled && this.$store.getters[`${booking_const.Model.ResourceCreationWizard}/isIntegrationCalendarEnabled`];
		},
		mounted() {
			// the card is remounted on the way back from the notification step, so the watcher never fires here
			if (this.invalidIntegrationCalendarRoom) {
				this.revealFieldError('room');
			}
		},
		methods: {
			...mapActions$3(['updateResource', 'updateResourceEntityCalendar', 'createResourceEntityCalendar', 'setInvalidIntegrationCalendarUser', 'setInvalidIntegrationCalendarRoom']),
			async toggleEnabled() {
				if (!this.entityCalendar) {
					await this.createResourceEntityCalendar();
				}
				this.isEnabled = !this.isEnabled;
				if (this.isEnabled && !this.isVisible) {
					this.isVisible = true;
				}
				if (!this.isEnabled) {
					await this.setInvalidIntegrationCalendarUser(false);
					await this.setInvalidIntegrationCalendarRoom(false);
				}
			},
			async updateUsers(userIds) {
				await this.updateResourceEntityCalendar({
					userIds: userIds.map(id => parseInt(id, 10))
				});
				if (userIds.length > 0) {
					await this.setInvalidIntegrationCalendarUser(false);
				}
			},
			async updateLocationId(locationIds) {
				await this.updateResourceEntityCalendar({
					locationId: locationIds.length > 0 ? parseInt(locationIds[0], 10) ?? null : null
				});
				await this.setInvalidIntegrationCalendarRoom(false);
			},
			revealFieldError(fieldRef) {
				// the error message is rendered in the same tick, so focus it only once the field is complete
				void this.$nextTick(() => {
					const field = this.$refs[fieldRef]?.$el;
					if (!main_core.Type.isElementNode(field)) {
						return;
					}
					field.focus({
						preventScroll: true
					});
					field.scrollIntoView({
						behavior: prefersReducedMotion() ? 'auto' : 'smooth',
						block: 'center'
					});
				});
			},
			switcherClick() {
				if (!this.featureEnabled) {
					void booking_lib_limit.limit.show(booking_const.LimitFeatureId.CalendarIntegration);
				}
			}
		},
		template: `
		<div
			class="resource-creation-wizard__integration-block booking--rcw--integration-calendar"
			:class="{'--disabled': !featureEnabled}"
			data-id="brcw-resource-settings-integration-calendar"
		>
			<div class="resource-creation-wizard__integration-block-header">
				<BIcon
					:name="featureEnabled ? Main.CALENDAR_1 : Main.LOCK"
					:size="22"
					:color="featureEnabled ? 'var(--ui-color-primary)' : 'var(--ui-color-gray-40)'"
				/>
				<div class="resource-creation-wizard__integration-block-title">
					{{ loc('BRCW_SETTINGS_CARD_INTEGRATION_CALENDAR_TITLE') }}
				</div>
				<Switcher
					class="resource-creation-wizard__integration-block-switcher"
					data-id="resource-creation-wizard__integration-block-switcher-calendar"
					:disabled="!featureEnabled"
					:hiddenText="true"
					:model-value="isEnabled"
					@toggle="toggleEnabled"
					@click="switcherClick"
				/>
			</div>
			<div class="resource-creation-wizard__integration-block-description">
				{{ loc('BRCW_SETTINGS_CARD_INTEGRATION_CALENDAR_TEXT') }}
			</div>
			<div
				v-if="isVisible"
				class="resource-creation-wizard__integration-block-settings"
			>
				<SettingsItem
					ref="user"
					tabindex="-1"
					data-testid="booking-resource-wizard-calendar-user"
					:title="loc('BRCW_SETTINGS_CARD_INTEGRATION_CALENDAR_SETTING_USER_TITLE')"
					:description="loc('BRCW_SETTINGS_CARD_INTEGRATION_CALENDAR_SETTING_USER_TEXT')"
					:errorMessage="userErrorMessage"
					:errorId="userErrorId"
					errorTestId="booking-resource-wizard-calendar-user-error"
				>
					<SettingsSelector
						:class="{ '--warning': entityCalendar?.data?.userIds.length === 0 && entityCalendar?.data?.locationId}"
						id="resource-creation-wizard__integration-block-users"
						data-element="resource-creation-wizard__integration-block-users"
						:entitiesId="entityUserId"
						:values="entityCalendar?.data.userIds ?? []"
						:disabled="!isEnabled"
						:describedBy="userErrorMessage ? userErrorId : null"
						:invalid="Boolean(userErrorMessage)"
						@change="updateUsers"
					/>
				</SettingsItem>
				<SettingsItem
					ref="room"
					tabindex="-1"
					data-testid="booking-resource-wizard-calendar-room"
					:title="loc('BRCW_SETTINGS_CARD_INTEGRATION_CALENDAR_SETTING_ROOM_TITLE')"
					:description="loc('BRCW_SETTINGS_CARD_INTEGRATION_CALENDAR_SETTING_ROOM_TEXT')"
					:errorMessage="roomErrorMessage"
					:errorId="roomErrorId"
					errorTestId="booking-resource-wizard-calendar-room-error"
				>
					<SettingsSelector
						id="resource-creation-wizard__integration-block-resource"
						data-element="resource-creation-wizard__integration-block-resource"
						:entitiesId="entityRoomId"
						:multiple="false"
						:values="entityCalendar?.data.locationId ? [String(entityCalendar.data.locationId)] : []"
						:disabled="isDisabled"
						:emptyTitle="loc('BRCW_SETTINGS_CARD_INTEGRATION_SELECTOR_ROOM_TITLE')"
						:emptySubtitle="loc('BRCW_SETTINGS_CARD_INTEGRATION_SELECTOR_ROOM_SUBTITLE')"
						:describedBy="roomErrorMessage ? roomErrorId : null"
						:invalid="Boolean(roomErrorMessage)"
						@change="updateLocationId"
					/>
				</SettingsItem>
				<SettingsItem
					:title="loc('BRCW_SETTINGS_CARD_INTEGRATION_CALENDAR_SETTING_REMINDER_TITLE')"
					:description="loc('BRCW_SETTINGS_CARD_INTEGRATION_CALENDAR_SETTING_REMINDER_TEXT')"
				>
					<UiReminder
						v-model="reminders"
						:disabled="isDisabled"
					/>
				</SettingsItem>
			</div>
		</div>
	`
	};

	// @vue/component
	const Integration = {
		name: 'ResourceIntegration',
		components: {
			TitleLayout,
			TextLayout,
			IntegrationCalendar
		},
		setup() {
			const title = main_core.Loc.getMessage('BRCW_SETTINGS_CARD_INTEGRATION_TITLE');
			const titleIconType = ui_iconSet_api_vue.Set.COLLABORATION;
			return {
				title,
				titleIconType
			};
		},
		template: `
		<div class="ui-form resource-creation-wizard__form-settings" data-id="brcw-resource-settings-integrations">
			<TitleLayout
				:title="title"
				:iconType="titleIconType"
			/>
			<TextLayout
				type="IntegrationSettings"
				:text="loc('BRCW_SETTINGS_CARD_INTEGRATION_DESCRIPTION')"
			/>
			<IntegrationCalendar/>
		</div>
	`
	};

	const {
		mapGetters: mapResourceGetters$4,
		mapActions: mapActions$2
	} = ui_vue3_vuex.createNamespacedHelpers(booking_const.Model.ResourceCreationWizard);

	// @vue/component
	const Overbooking = {
		name: 'ResourceSettingsCardOverbooking',
		components: {
			Switcher: booking_component_switcher.Switcher,
			TitleLayout
		},
		computed: {
			...mapResourceGetters$4({
				resource: 'getResource'
			}),
			title() {
				return this.loc('BRCW_SETTINGS_CARD_OVERBOOKING_TITLE');
			},
			featureEnabled() {
				return this.$store.state[booking_const.Model.Interface].enabledFeature.bookingOverbooking;
			},
			titleIconType() {
				return this.featureEnabled ? ui_iconSet_api_vue.Set.CALENDAR_SLOTS : ui_iconSet_api_vue.Set.LOCK;
			},
			titleIconColor() {
				return this.featureEnabled ? 'var(--ui-color-primary)' : 'var(--ui-color-gray-40)';
			},
			isEnabled: {
				get() {
					return this.featureEnabled && this.resource.isOverbookingAllowed;
				},
				set(isOverbookingAllowed) {
					this.updateResource({
						isOverbookingAllowed
					});
				}
			}
		},
		methods: {
			...mapActions$2(['updateResource']),
			switcherClick() {
				if (!this.featureEnabled) {
					void booking_lib_limit.limit.show(booking_const.LimitFeatureId.Overbooking);
				}
			}
		},
		template: `
		<div
			class="ui-form resource-creation-wizard__form-settings booking--rcw--overbooking"
			:class="{'--disabled': !featureEnabled}"
			data-id="brcw-resource-settings-overbooking"
		>
			<div class="resource-creation-wizard__form-settings-header-row">
				<TitleLayout
					:title="title"
					:iconType="titleIconType"
					:iconColor="titleIconColor"
				/>
				<Switcher
					v-model="isEnabled"
					data-id="resource-creation-wizard__form-settings-switcher-overbooking"
					:hiddenText="true"
					:accessible="true"
					:ariaLabel="title"
					:disabled="!featureEnabled"
					@click="switcherClick"
				/>
			</div>
			<div class="resource-creation-wizard__form-settings-text">
				{{ loc('BRCW_SETTINGS_CARD_OVERBOOKING_TEXT') }}
			</div>
		</div>
	`
	};

	const ScheduleItem = {
		name: 'ScheduleItem',
		emits: ['update:model-value'],
		props: {
			modelValue: {
				type: Boolean,
				required: true
			},
			itemClass: {
				type: String,
				required: true
			},
			title: {
				type: String,
				required: true
			},
			description: {
				type: String,
				required: true
			},
			value: {
				type: Boolean,
				required: true
			}
		},
		setup() {
			return {
				code: booking_const.HelpDesk.ResourceSchedule.code,
				anchorCode: booking_const.HelpDesk.ResourceSchedule.anchorCode
			};
		},
		computed: {
			isSelected() {
				return this.modelValue.toString() === this.value.toString();
			}
		},
		methods: {
			selectOption() {
				this.$emit('update:model-value', this.value);
			}
		},
		components: {
			HelpDeskLoc: booking_component_helpDeskLoc.HelpDeskLoc
		},
		template: `
		<div
			:class="['booking--rcw--schedule-item', { '--selected': isSelected }]"
			@click="selectOption"
		>
			<div class="booking--rcw--schedule-item-radio ui-ctl-radio">
				<input
					:id="itemClass"
					:checked="isSelected"
					:value="value.toString()"
					type="radio"
					class="ui-ctl-element"
					@input="$emit('update:model-value', $event.target.value === 'true')"
				/>
			</div>
			<div class="booking--rcw--schedule-item-text">
				<label
					:for="itemClass"
					class="booking--rcw--schedule-item-text-title">
					{{ title }}
				</label>
				<HelpDeskLoc
					:message="description"
					:code="code"
					:anchor="anchorCode"
					:rules="['nowrap']"
					class="booking--rcw--schedule-item-text-description"
					link-class="booking--rcw--more booking--rcw--schedule-item-text-description-more"
				/>
			</div>
			<div class="booking--rcw--schedule-item-view" :class="itemClass"></div>
		</div>
	`
	};

	const ScheduleTypes = {
		name: 'ResourceSettingsCardScheduleTypes',
		emits: ['update:model-value'],
		props: {
			modelValue: {
				type: Boolean,
				default: true
			}
		},
		setup() {
			const title = main_core.Loc.getMessage('BRCW_SETTINGS_CARD_SCHEDULE_TITLE_MSGVER_1');
			const titleIconType = ui_iconSet_api_vue.Set.OPENED_EYE;
			const items = [{
				id: 'common',
				itemClass: 'resource-creation-wizard__form-settings-schedule-view-common',
				title: main_core.Loc.getMessage('BRCW_SETTINGS_CARD_SCHEDULE_COLUMNS_TITLE_MSGVER_1'),
				description: main_core.Loc.getMessage('BRCW_SETTINGS_CARD_SCHEDULE_COLUMNS_DESCRIPTION_MSGVER_2'),
				value: true
			}, {
				id: 'extra',
				itemClass: 'resource-creation-wizard__form-settings-schedule-view-extra',
				title: main_core.Loc.getMessage('BRCW_SETTINGS_CARD_SCHEDULE_CROSS_RESOURCING_TITLE_MSGVER_1'),
				description: main_core.Loc.getMessage('BRCW_SETTINGS_CARD_SCHEDULE_CROSS_RESOURCING_DESCRIPTION_MSGVER_2'),
				value: false
			}];
			return {
				items,
				title,
				titleIconType
			};
		},
		components: {
			ScheduleItem,
			TitleLayout
		},
		template: `
		<div class="ui-form resource-creation-wizard__form-settings --schedule">
			<TitleLayout
				:title="title"
				:iconType="titleIconType"
			/>
			<div class="resource-creation-wizard__form-settings-schedule-view">
				<ScheduleItem
					v-for="item in items"
					:key="item.id"
					:data-id="'brcw-resource-schedule-view-' + item.id"
					:model-value="modelValue"
					:item-class="item.itemClass"
					:title="item.title"
					:description="item.description"
					:value="item.value"
					@update:model-value="$emit('update:model-value', $event)"
				/>
			</div>
		</div>
	`
	};

	const {
		mapGetters: mapResourceGetters$3,
		mapActions: mapActions$1
	} = ui_vue3_vuex.createNamespacedHelpers(booking_const.Model.ResourceCreationWizard);

	// @vue/component
	const ServicesSkus = {
		name: 'ResourceSettingsCardServicesSkus',
		components: {
			TitleLayout,
			TextLayout
		},
		computed: {
			...mapResourceGetters$3({
				skus: 'skus'
			}),
			title() {
				return this.loc('BRCW_SETTINGS_CARD_SERVICES_SKUS_TITLE');
			},
			text() {
				return this.loc('BRCW_SETTINGS_CARD_SERVICES_SKUS_TEXT');
			},
			titleIconType() {
				return ui_iconSet_api_vue.Set.PERSONS_3;
			},
			catalogSkuEntityOptions() {
				return this.$store.state[booking_const.Model.Sku].catalogSkuEntityOptions;
			},
			disabled() {
				return this.catalogSkuEntityOptions.length === 0;
			}
		},
		created() {
			this.selector = this.createSelector();
		},
		mounted() {
			this.mountSelector();
		},
		beforeUnmount() {
			this.destroySelector();
		},
		methods: {
			...mapActions$1(['addSku', 'deleteSku']),
			createSelector() {
				const dialogOptions = this.disabled ? null : {
					context: 'bookingResourceServices',
					width: 390,
					height: 340,
					dropdownMode: true,
					compactView: true,
					enableSearch: true,
					cacheable: true,
					showAvatars: false,
					popupOptions: {
						targetContainer: this.$root.$el.querySelector('.resource-creation-wizard__wrapper')
					},
					searchOptions: {
						allowCreateItem: this.catalogSkuEntityOptions?.canCreate
					},
					entities: [{
						id: booking_const.EntitySelectorEntity.Product,
						dynamicLoad: true,
						dynamicSearch: true,
						options: this.catalogSkuEntityOptions
					}],
					preselectedItems: this.skus.map(sku => [booking_const.EntitySelectorEntity.Product, sku.id]),
					events: {
						'Item:onSelect': event => {
							this.select(event.getData().item.id);
						},
						'Item:onDeselect': event => {
							this.deselect(event.getData().item.id);
						},
						'Search:onItemCreateAsync': event => {
							return this.createService(event);
						}
					},
					recentTabOptions: {
						stub: true,
						stubOptions: {
							title: this.loc('BRCW_SETTINGS_CARD_SERVICES_SKUS_RECENT_EMPTY_STATE_TITLE_MSGVER_1'),
							subtitle: this.loc('BRCW_SETTINGS_CARD_SERVICES_SKUS_RECENT_EMPTY_STATE_SUBTITLE_MSGVER_1')
						}
					}
				};
				const items = [{
					id: '0',
					entityId: booking_const.EntitySelectorEntity.Product,
					title: this.loc('BRCW_SETTINGS_CARD_SERVICES_SKUS_HIDDEN_ITEM'),
					hidden: true,
					deselectable: false
				}];
				const tagSelectionOptions = {
					showAddButton: !this.disabled,
					multiple: true,
					textBoxWidth: 190,
					placeholder: this.loc('BRCW_SETTINGS_CARD_SERVICES_SKUS_PLACEHOLDER'),
					addButtonCaption: this.loc('BRCW_SETTINGS_CARD_SERVICES_SKUS_PLACEHOLDER'),
					showCreateButton: false,
					dialogOptions,
					items: this.disabled ? items : null,
					tagBgColor: this.disabled ? 'var(--ui-color-gray-20)' : null,
					tagTextColor: this.disabled ? 'var(--ui-color-gray-70)' : null,
					tagClickable: !this.disabled
				};
				return new ui_entitySelector.TagSelector(tagSelectionOptions);
			},
			async select(id) {
				await this.addSku(id);
			},
			async deselect(id) {
				await this.deleteSku(id);
			},
			mountSelector() {
				this.selector.renderTo(this.$refs.servicesSelector);
				if (this.disabled) {
					this.selector.setLocked(this.disabled);
				}
			},
			destroySelector() {
				this.selector.getDialog()?.destroy();
				this.selector = null;
				this.$refs.servicesSelector.innerHTML = '';
			},
			async createService(event) {
				const serviceName = event.getData().searchQuery.getQuery();
				const iblockId = this.catalogSkuEntityOptions?.iblockId;
				const serviceId = await booking_feature_catalogServiceSku.catalogServiceSkuFeature.create(iblockId, serviceName);
				const dialog = event.getTarget();
				if (!main_core.Type.isNumber(serviceId)) {
					return;
				}
				const blockId = this.catalogSkuEntityOptions.iblockId;
				const url = new main_core.Uri(`/crm/catalog/${blockId}/product/${serviceId}/`).toString();
				const item = dialog.addItem({
					id: serviceId,
					entityId: booking_const.EntitySelectorEntity.Product,
					title: serviceName,
					tabs: dialog.getRecentTab().getId(),
					sort: 2,
					link: url
				});
				if (item) {
					item.select();
					booking_lib_sidePanelInstance.SidePanelInstance.open(url);
				}
				dialog.hide();
			}
		},
		template: `
		<div class="ui-form resource-creation-wizard__form-settings" data-id="brcw-resource-settings-services-skus">
			<TitleLayout
				:title="title"
				:iconType="titleIconType"
			/>
			<TextLayout
				type="WorkTime"
				:text="text"
			/>
			<div
				ref="servicesSelector"
				class="resource-creation-wizard__services_services-selector"
			></div>
			<div
				v-if="this.catalogSkuEntityOptions.length === 0"
				class="resource-creation-wizard__services_warning"
			>
				{{ loc('BRCW_SETTINGS_CARD_SERVICES_SKUS_WARNING') }}
			</div>
		</div>
	`
	};

	const SlotLengthPrecisionSelection = {
		name: 'ResourceSettingsCardSlotLengthSlotLengthPrecisionSelection',
		directives: {
			hint: ui_vue3_directives_hint.hint
		},
		emits: ['input'],
		components: {},
		props: {
			initialValue: {
				type: Number,
				default: 0
			}
		},
		data() {
			return {
				days: 0,
				hours: 0,
				minutes: 0,
				minutesFocused: false
			};
		},
		created() {
			this.distributeInitialValue();
		},
		methods: {
			distributeInitialValue() {
				let remainingMinutes = normalizeSlotLength(this.initialValue, this.isMultidayFeatureEnabled);
				this.days = Math.floor(remainingMinutes / (24 * 60));
				remainingMinutes %= 24 * 60;
				this.hours = Math.floor(remainingMinutes / 60);
				remainingMinutes %= 60;
				this.minutes = remainingMinutes;
			},
			calculateTotalMinutes() {
				const totalMinutes = normalizeSlotLength(this.days * 24 * 60 + this.hours * 60 + this.minutes, this.isMultidayFeatureEnabled);
				this.applyTotalMinutes(totalMinutes);
				this.$emit('input', totalMinutes);
			},
			applyTotalMinutes(totalMinutes) {
				let remainingMinutes = totalMinutes;
				this.days = Math.floor(remainingMinutes / (24 * 60));
				remainingMinutes %= 24 * 60;
				this.hours = Math.floor(remainingMinutes / 60);
				remainingMinutes %= 60;
				this.minutes = remainingMinutes;
			},
			validateDays() {
				this.days = parseInt(this.days, 10);
				if (!main_core.Type.isNumber(this.days) || this.days < 0) {
					this.days = 0;
				}
				this.calculateTotalMinutes();
			},
			validateHours() {
				this.hours = parseInt(this.hours, 10);
				if (!main_core.Type.isNumber(this.hours) || this.hours < 0) {
					this.hours = 0;
				}
				if (this.hours > 23) {
					this.hours = 23;
				}
				if (this.hours === 0) {
					// delay calculation to let time to determine if minutes focused before
					setTimeout(() => {
						if (!this.minutesFocused) {
							this.calculateTotalMinutes();
						}
					}, 0);
				} else {
					this.calculateTotalMinutes();
				}
			},
			validateMinutes() {
				this.minutesFocused = false;
				this.minutes = parseInt(this.minutes, 10);
				if (!main_core.Type.isNumber(this.minutes) || this.minutes < 0) {
					this.minutes = 0;
				}
				if (this.minutes > 59) {
					this.minutes = 59;
				}
				this.calculateTotalMinutes();
			},
			handleEnterKey(event) {
				if (event.key === 'Enter') {
					event.target.blur();
				}
			},
			handleDaysClick() {
				if (!this.isMultidayFeatureEnabled) {
					void booking_lib_limit.limit.show(booking_const.LimitFeatureId.MultidayBooking);
				}
			}
		},
		computed: {
			isMultidayFeatureEnabled() {
				return this.$store.state[booking_const.Model.Interface].enabledFeature.bookingLong;
			},
			minutesHint() {
				return {
					text: this.loc('BRCW_SETTINGS_CARD_SLOT_LENGTH_PRECISION_LIMIT_MINUTES'),
					popupOptions: {
						targetContainer: this.$root.$el.querySelector('.resource-creation-wizard__wrapper')
					}
				};
			}
		},
		template: `
		<div class="ui-form resource-creation-wizard__form-slot-length-precision-selection">
			<div class="ui-form-row-inline">
				<div
					class="ui-form-row"
					:class="{ '--disabled': !isMultidayFeatureEnabled }"
				>
					<div class="ui-form-content">
						<div
							class="ui-form-row resource-creation-wizard__form-slot-length-precision-days"
							@click="handleDaysClick"
						>
							<div class="ui-ctl ui-ctl-time ui-ctl-sm ui-ctl-round">
								<input
									:data-id="'brcw-resource-slot-length-precision-days'"
									v-model="days"
									type="text"
									class="ui-ctl-element"
									:disabled="!isMultidayFeatureEnabled"
									@blur="validateDays"
									@keydown="handleEnterKey"
								>
							</div>
						</div>
						<div class="ui-form-row">
							<div>
								{{ loc('BRCW_SETTINGS_CARD_SLOT_LENGTH_PRECISION_1') }}
							</div>
						</div>
					</div>
				</div>
				<div class="ui-form-row">
					<div class="ui-form-content">
						<div class="ui-form-row">
							<div class="ui-ctl ui-ctl-time ui-ctl-sm ui-ctl-round">
								<input
									:data-id="'brcw-resource-slot-length-precision-hours'"
									v-model="hours"
									type="text"
									class="ui-ctl-element"
									@blur="validateHours"
									@keydown="handleEnterKey"
								>
							</div>
						</div>
						<div class="ui-form-row">
							<div>
								{{ loc('BRCW_SETTINGS_CARD_SLOT_LENGTH_PRECISION_2') }}
							</div>
						</div>
					</div>
				</div>
				<div class="ui-form-row">
					<div class="ui-form-content">
						<div class="ui-form-row">
							<div 
								class="ui-ctl ui-ctl-time ui-ctl-sm ui-ctl-round"
								v-hint="minutesHint"
							>
								<input
									:data-id="'brcw-resource-slot-length-precision-minutes'"
									v-model="minutes"
									type="text"
									class="ui-ctl-element"
									@focus="minutesFocused = true"
									@blur="validateMinutes"
									@keydown="handleEnterKey"
								>
							</div>
						</div>
						<div class="ui-form-row">
							<div>
								{{ loc('BRCW_SETTINGS_CARD_SLOT_LENGTH_PRECISION_3') }}
							</div>
						</div>
					</div>
				</div>
			</div>
		</div>
	`
	};

	// @vue/component

	const unitDurations = booking_lib_duration.Duration.getUnitDurations();
	const units = Object.fromEntries(Object.entries(unitDurations).map(([unit, value]) => [unit, value / unitDurations.i]));
	const multidayOnlyLengths = new Set([units.H * 24, units.d * 7]);
	const SlotLengthSelector = {
		name: 'ResourceSettingsCardSlotLengthSelector',
		emits: ['select'],
		components: {
			Icon: ui_iconSet_api_vue.BIcon,
			SlotLengthPrecisionSelection
		},
		props: {
			initialSelectedValue: {
				type: Number,
				required: true
			}
		},
		data() {
			return {
				IconSet: ui_iconSet_api_vue.Set,
				selectedPrecisionValue: this.initialSelectedValue,
				precisionMode: false
			};
		},
		computed: {
			selectedValue: {
				get() {
					return this.$store.state[booking_const.Model.ResourceCreationWizard].slotLengthId;
				},
				set(slotLengthId) {
					this.$store.dispatch(`${booking_const.Model.ResourceCreationWizard}/setSlotLengthId`, {
						slotLengthId
					});
				}
			},
			isMultidayFeatureEnabled() {
				return this.$store.state[booking_const.Model.Interface].enabledFeature.bookingLong;
			},
			durations() {
				return [{
					label: new booking_lib_duration.Duration(unitDurations.H).format('H'),
					value: units.H
				}, {
					label: new booking_lib_duration.Duration(unitDurations.H * 2).format('H'),
					value: units.H * 2
				}, {
					label: new booking_lib_duration.Duration(unitDurations.H * 24).format('H'),
					value: units.H * 24
				}, {
					label: new booking_lib_duration.Duration(unitDurations.d * 7).format('d'),
					value: units.d * 7
				}, {
					label: this.loc('BRCW_SETTINGS_CARD_SLOT_LENGTH_SELECTOR_CUSTOM'),
					value: 0
				}];
			}
		},
		created() {
			const templateValues = new Set([units.H, units.H * 2, units.H * 24, units.d * 7]);
			this.selectedValue = this.initialSelectedValue;
			if (!templateValues.has(this.selectedValue)) {
				this.selectedValue = 0;
				this.precisionMode = true;
			}
		},
		methods: {
			select(value) {
				if (this.isDurationDisabled(value)) {
					void booking_lib_limit.limit.show(booking_const.LimitFeatureId.MultidayBooking);
					return;
				}
				this.selectedValue = parseInt(value, 10);
				if (value === 0) {
					this.precisionMode = true;
				} else {
					this.precisionMode = false;
					this.$emit('select', this.selectedValue);
				}
			},
			selectPrecision(value) {
				this.selectedPrecisionValue = value === 0 ? units.H : parseInt(value, 10);
				if (value === 0) {
					this.selectedValue = units.H;
					this.precisionMode = false;
				}
				this.$emit('select', this.selectedPrecisionValue);
			},
			isDurationDisabled(value) {
				return !this.isMultidayFeatureEnabled && multidayOnlyLengths.has(value);
			},
			getClass(value) {
				return {
					'ui-btn-primary': this.selectedValue === value,
					'ui-btn-light': this.selectedValue !== value
				};
			}
		},
		template: `
		<div class="resource-creation-wizard__form-slot-length-selector">
			<div
				v-for="(duration, index) in durations"
				:key="index"
				class="resource-creation-wizard__form-slot-length-selector-item"
				:class="{'--locked': isDurationDisabled(duration.value)}"
			>
				<div
					:data-id="'brcw-resource-slot-length-selector-size-' + index"
					class="ui-btn ui-btn-xs"
					:class="getClass(duration.value)"
					@click="select(duration.value)"
				>
					{{ duration.label }}
					<Icon v-if="isDurationDisabled(duration.value)" :name="IconSet.LOCK"/>
				</div>
			</div>
		</div>
		<transition name="fade">
			<div
				v-if="precisionMode"
				class="resource-creation-wizard__form-slot-length-precision"
			>
				<SlotLengthPrecisionSelection
					:initialValue="selectedPrecisionValue"
					@input="selectPrecision"
				/>
			</div>
		</transition>
	`
	};

	const SlotLength = {
		name: 'ResourceSettingsCardSlotLength',
		emits: ['select'],
		components: {
			TitleLayout,
			TextLayout,
			SlotLengthSelector
		},
		props: {
			initialSelectedValue: {
				type: Number,
				default: 60
			}
		},
		data() {
			return {
				selectedSlotLength: this.initialSelectedValue
			};
		},
		methods: {
			updateSelectedValue(value) {
				this.selectedSlotLength = value;
				this.$emit('select', value);
			}
		},
		computed: {
			title() {
				return this.loc('BRCW_SETTINGS_CARD_SLOT_LENGTH_TITLE_MSGVER_1');
			},
			titleIconType() {
				return ui_iconSet_api_vue.Set.GANTT_GRAPHS;
			}
		},
		template: `
		<div class="ui-form resource-creation-wizard__form-settings">
			<TitleLayout
				:title="title"
				:iconType="titleIconType"
			/>
			<TextLayout
				type="SlotLength"
				:text="loc('BRCW_SETTINGS_CARD_SLOT_LENGTH_TEXT_MSGVER_2')"
			/>
			<div>
				<SlotLengthSelector
					:initialSelectedValue="initialSelectedValue"
					@select="updateSelectedValue"
				/>
			</div>
		</div>
	`
	};

	const {
		mapGetters: mapResourceGetters$2
	} = ui_vue3_vuex.createNamespacedHelpers('resource-creation-wizard');
	const WorkTimeMixin = {
		data() {
			return {
				selected: {
					Mon: false,
					Tue: false,
					Wed: false,
					Thu: false,
					Fri: false,
					Sat: false,
					Sun: false
				},
				daysLabel: ''
			};
		},
		created() {
			this.initialDays.forEach(day => {
				if (Object.prototype.hasOwnProperty.call(this.selected, day)) {
					this.selected[day] = true;
				}
			});
			this.daysLabel = this.formatDaysLabel();
		},
		methods: {
			formatDaysLabel() {
				const defaultString = this.loc('BRCW_SETTINGS_CARD_WORK_TIME_DAYS');
				const weekDays = this.companyScheduleSlots[0].weekDays;
				if (this.isArraysEqual(this.selectedDays, weekDays)) {
					return defaultString;
				}
				const orderedDays = Object.keys(this.daysLabelMap);
				const sortedSelectedDays = this.selectedDays.sort((a, b) => {
					return orderedDays.indexOf(a) - orderedDays.indexOf(b);
				});
				const formattedDays = sortedSelectedDays.map(day => this.daysLabelMap[day]);
				return String(formattedDays.join(', '));
			},
			getDayDefaultIndex(dayKey) {
				const dayIndices = {
					Sun: 0,
					Mon: 1,
					Tue: 2,
					Wed: 3,
					Thu: 4,
					Fri: 5,
					Sat: 6
				};
				return dayIndices[dayKey];
			},
			isArraysEqual(first, second) {
				return first.length === second.length && first.every((value, index) => value === second[index]);
			}
		},
		computed: {
			...mapResourceGetters$2({
				companyScheduleSlots: 'getCompanyScheduleSlots',
				weekStart: 'weekStart'
			}),
			selectedDays() {
				return Object.keys(this.selected).filter(day => this.selected[day]);
			},
			daysLabelMap() {
				const weekdays = [];
				const format = 'D';
				const allDays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
				const startIndex = allDays.indexOf(this.weekStart);
				const orderedDays = [...allDays.slice(startIndex), ...allDays.slice(0, startIndex)];
				orderedDays.forEach((dayKey, index) => {
					const currentDayIndex = new Date().getDay();
					const targetDayIndex = this.getDayDefaultIndex(dayKey);
					const dayDifference = (targetDayIndex - currentDayIndex + 7) % 7;
					const dayDate = new Date();
					dayDate.setDate(dayDate.getDate() + dayDifference);
					weekdays[index] = main_date.DateTimeFormat.format(format, dayDate);
				});
				return orderedDays.reduce((result, dayKey, index) => {
					// eslint-disable-next-line no-param-reassign
					result[dayKey] = weekdays[index];
					return result;
				}, {});
			}
		}
	};

	const WeekDaysPopup = {
		name: 'ResourceSettingsCardWeekDaysPopup',
		emits: ['select', 'close'],
		props: {
			id: {
				type: String,
				required: true
			},
			bindElement: {
				type: HTMLElement,
				required: true
			},
			initialDays: {
				type: Array,
				required: true
			}
		},
		components: {
			Popup: booking_component_popup.Popup
		},
		mixins: [WorkTimeMixin],
		methods: {
			close() {
				this.$emit('close');
			},
			click(day) {
				const trueKeys = Object.keys(this.selected).filter(key => this.selected[key] === true);
				if (trueKeys.length === 1 && trueKeys[0] === day) {
					return;
				}
				this.selected[day] = !this.selected[day];
				this.$emit('select', this.selectedDays, this.formatDaysLabel());
			}
		},
		computed: {
			popupId() {
				return `booking-work-time-popup-${this.id}`;
			},
			config() {
				return {
					bindElement: this.bindElement,
					targetContainer: this.$root.$el.querySelector('.resource-creation-wizard__wrapper'),
					offsetRight: this.bindElement.offsetWidth,
					angle: false,
					bindOptions: {
						forceBindPosition: true,
						forceLeft: true
					}
				};
			}
		},
		template: `
		<Popup
			:id="popupId"
			:config="config"
			@close="close"
			ref="popup"
		>
			<div class="resource-creation-wizard__form-week-days-popup">
				<div
					v-for="(day, index) in daysLabelMap"
					:key="index"
					:data-id="'brcw-resource-work-time-week-day-' + index + '-' + id"
					class="resource-creation-wizard__form-week-days-popup-weekday"
					:class="{ '--selected': selected[index] }"
					@click="() => click(index)"
				>
					<div class="resource-creation-wizard__form-week-days-popup-weekday-text">
						{{ day }}
					</div>
					<div class="resource-creation-wizard__form-week-days-popup-weekday-icon"></div>
				</div>
			</div>
		</Popup>
	`
	};

	const WorkTimeSlotRange = {
		name: 'ResourceSettingsCardWorkTimeSlotRange',
		emits: ['add', 'update', 'remove'],
		props: {
			id: {
				type: Number,
				required: true
			},
			isLastRange: {
				type: Boolean,
				required: true
			},
			initialSlotRange: {
				type: Object,
				required: true
			}
		},
		components: {
			WeekDaysPopup
		},
		mixins: [WorkTimeMixin],
		data() {
			return {
				fromId: 'from',
				toId: 'to',
				fromTs: 0,
				toTs: 0,
				duration: 0,
				isShownDays: false,
				arrow: {
					days: false,
					from: false,
					to: false
				},
				removeSlot: !this.isLastRange,
				localSlotRange: {
					...this.initialSlotRange
				},
				initialDays: [...this.initialSlotRange.weekDays]
			};
		},
		created() {
			this.fromTs = this.slotRange.from;
			this.toTs = this.slotRange.to;
			this.duration = this.toTs - this.fromTs;
		},
		watch: {
			'slotRange.from': function (value) {
				this.fromTs = value;
				this.toTs = this.fromTs + this.duration;
				this.update();
			},
			'slotRange.to': function (value) {
				this.toTs = value;
				if (this.toTs <= this.fromTs) {
					this.fromTs = this.toTs - this.duration;
				}
				this.duration = this.toTs - this.fromTs;
				this.update();
			}
		},
		methods: {
			showDays() {
				this.isShownDays = true;
				this.arrow.days = true;
			},
			hideDays() {
				this.isShownDays = false;
				this.arrow.days = false;
			},
			selectDays(weekDays, daysLabel) {
				this.slotRange.weekDays = weekDays;
				this.daysLabel = daysLabel;
				this.update();
			},
			show(bindElement, id) {
				if (this.arrow[id] === true) {
					return;
				}
				const menuId = `booking-work-time-popup-${this.id}-${id}`;
				main_popup.MenuManager.destroy(menuId);
				const timeList = main_popup.MenuManager.create({
					id: menuId,
					className: 'resource-creation-wizard__form-work-time-menu',
					bindElement,
					targetContainer: this.$root.$el.querySelector('.resource-creation-wizard__wrapper'),
					autoHide: true,
					closeByEsc: true,
					events: {
						onShow: () => {
							this.arrow[id] = true;
							const selectedItem = timeList.getMenuItems().find(item => main_core.Dom.hasClass(item.getLayout().item, '--selected'));
							const itemHeight = 36;
							const offset = 2 * itemHeight;
							const scrollContainer = timeList.getPopupWindow().getContentContainer();
							const topPosition = main_core.Dom.getRelativePosition(selectedItem.getContainer(), scrollContainer).top;
							scrollContainer.scrollTo({
								top: scrollContainer.scrollTop + topPosition - offset,
								behavior: 'instant'
							});
						},
						onClose: () => {
							this.arrow[id] = false;
						}
					},
					maxHeight: 200,
					minWidth: bindElement.offsetWidth
				});
				for (const [key, value] of Object.entries(this.generateTimeMap(id))) {
					const minutes = parseInt(key, 10);
					const defaultClass = 'menu-popup-item menu-popup-no-icon';
					timeList.addMenuItem({
						text: value,
						className: this.slotRange[id] === minutes ? `${defaultClass} --selected` : defaultClass,
						dataset: {
							id,
							minutes
						},
						onclick: () => {
							this.slotRange[id] = parseInt(minutes, 10);
							timeList.close();
						}
					});
				}
				timeList.show();
			},
			generateTimeMap(id) {
				const timeMap = {};
				const timeFormat = main_date.DateTimeFormat.getFormat('SHORT_TIME_FORMAT');
				const interval = 30;
				const from = id === this.toId ? this.fromTs + interval : 0;
				const to = id === this.fromId ? this.toTs : 1440;
				for (let minutes = from; minutes < to; minutes += interval) {
					const timestamp = new Date().setHours(0, minutes, 0, 0) / 1000;
					timeMap[minutes] = main_date.DateTimeFormat.format(timeFormat, timestamp);
				}
				if (id === this.toId) {
					const midnightTimestamp = new Date().setHours(0, 0, 0, 0) / 1000;
					timeMap[to] = main_date.DateTimeFormat.format(timeFormat, midnightTimestamp);
				}
				return timeMap;
			},
			clickBtn() {
				if (this.removeSlot === false) {
					this.removeSlot = true;
					this.$emit('add');
				} else {
					this.removeSlot = false;
					this.$emit('remove', this.id);
				}
			},
			update() {
				this.$emit('update', this.id, this.slotRange);
			}
		},
		computed: {
			daysId() {
				return `days-${this.id}`;
			},
			days() {
				return this.$refs.days;
			},
			slotRange() {
				return this.localSlotRange;
			},
			fromLabel() {
				const timeMap = this.generateTimeMap(this.fromId);
				return timeMap[this.slotRange.from];
			},
			toLabel() {
				const timeMap = this.generateTimeMap(this.toId);
				return timeMap[this.slotRange.to];
			}
		},
		template: `
		<div class="ui-form-content resource-creation-wizard__form-work-time-selector-widget">
			<div class="ui-form-row resource-creation-wizard__form-work-time-selector-widget-days">
				<div
					ref="days"
					:data-id="'brcw-resource-work-time-slot-range-days-' + id"
					class="rcw-ui-ctl ui-ctl ui-ctl-after-icon ui-ctl-dropdown ui-ctl-sm ui-ctl-round"
					@click="showDays"
				>
					<div
						class="ui-ctl-after ui-ctl-icon-angle"
						:class="{ '--active': arrow.days }"
					></div>
					<div class="ui-ctl-element">
						{{ daysLabel }}
					</div>
					<WeekDaysPopup
						v-if="isShownDays"
						:id="daysId"
						:bindElement="days"
						:initialDays="slotRange.weekDays"
						@select="selectDays"
						@close="hideDays"
					/>
				</div>
			</div>
			<div class="ui-form-row resource-creation-wizard__form-work-time-selector-widget-time">
				<div class="ui-form-content">
					<div class="ui-form-row">
						<div
							ref="from"
							:data-id="'brcw-resource-work-time-slot-range-from-' + id"
							class="ui-ctl ui-ctl-after-icon ui-ctl-dropdown ui-ctl-sm ui-ctl-round"
							@click="() => show($refs.from, fromId)"
						>
							<div
								class="ui-ctl-after ui-ctl-icon-angle"
								:class="{ '--active': arrow.from }"
							></div>
							<div class="ui-ctl-element">{{ fromLabel }}</div>
						</div>
					</div>
					<div class="ui-form-row">
						<div class="resource-creation-wizard__form-work-time-selector-dash"></div>
					</div>
					<div class="ui-form-row">
						<div
							ref="to"
							:data-id="'brcw-resource-work-time-slot-range-to-' + id"
							class="ui-ctl ui-ctl-after-icon ui-ctl-dropdown ui-ctl-sm ui-ctl-round"
							@click="() => show($refs.to, toId)"
						>
							<div
								class="ui-ctl-after ui-ctl-icon-angle"
								:class="{ '--active': arrow.to }"
							></div>
							<div class="ui-ctl-element">{{ toLabel }}</div>
						</div>
					</div>
				</div>
			</div>
			<div class="ui-form-row resource-creation-wizard__form-work-time-selector-btn-row">
				<div
					:data-id="'brcw-resource-work-time-slot-range-add-' + id"
					class="resource-creation-wizard__form-work-time-selector-btn"
					:class="{ '--remove': removeSlot }"
					@click="clickBtn"
				></div>
			</div>
		</div>
	`
	};

	const WorkTimeSelector = {
		name: 'ResourceSettingsCardWorkTimeSelector',
		emits: ['update', 'updateCompanySchedule', 'getCompanySchedule'],
		props: {
			initialSlotRanges: {
				type: Array,
				required: true
			},
			isCompanySchedule: {
				type: Boolean,
				required: true
			},
			defaultSlotRange: {
				type: Object,
				required: true
			},
			initialTimezone: {
				type: String,
				required: true
			},
			currentTimezone: {
				type: String,
				required: true
			},
			isCompanyScheduleAccess: {
				type: Boolean,
				required: true
			},
			companyScheduleUrl: {
				type: String,
				required: true
			}
		},
		components: {
			WorkTimeSlotRange,
			Icon: ui_iconSet_api_vue.BIcon
		},
		data() {
			return {
				localSlotRanges: this.processSlotRanges(this.initialSlotRanges),
				hasTimezonesDifference: false,
				formattedInitialOffset: '',
				formattedCurrentOffset: ''
			};
		},
		created() {
			this.calculateDifferenceBetweenTimezones(this.initialTimezone, this.currentTimezone);
		},
		watch: {
			initialSlotRanges: {
				handler(newSlotRanges) {
					this.localSlotRanges = this.processSlotRanges(newSlotRanges);
				},
				deep: true
			}
		},
		methods: {
			openCompanyWorkTime(event) {
				const isTextClick = event.target === event.currentTarget;
				if (!isTextClick && this.isCompanyScheduleAccess && this.companyScheduleUrl !== '') {
					top.BX.Event.EventEmitter.subscribeOnce(top.BX.Event.EventEmitter.GLOBAL_TARGET, 'SidePanel.Slider:onLoad', baseEvent => {
						const slider = baseEvent.getTarget();
						slider.getWindow().BX.Event.EventEmitter.subscribeOnce(slider.getWindow().BX.Event.EventEmitter.GLOBAL_TARGET, 'BX.Intranet.Settings:onSuccessSave', innerBaseEvent => {
							const extraSettings = innerBaseEvent.getData();
							extraSettings.reloadAfterClose = false;
							this.$emit('getCompanySchedule');
						});
					});
					BX.SidePanel.Instance.open(this.companyScheduleUrl, {
						cacheable: false
					});
					event.preventDefault();
				}
			},
			updateSlotRange(index, slotRange) {
				this.slotRanges[index] = slotRange;
				this.$emit('update', this.slotRanges);
			},
			addSlotRange() {
				this.slotRanges.push(this.defaultSlotRange);
				this.$emit('update', this.slotRanges);
			},
			removeSlotRange(index) {
				this.slotRanges.splice(index, 1);
				this.$emit('update', this.slotRanges);
			},
			processSlotRanges(slotRanges) {
				return slotRanges.map(slotRange => {
					if (slotRange.id === null) {
						return {
							...slotRange,
							id: main_core.Text.getRandom()
						};
					}
					return slotRange;
				});
			},
			getTimezoneOffset(timeZone) {
				return booking_lib_timezone.Timezone.getOffsetFromUtc(Date.now(), timeZone) / -60;
			},
			calculateDifferenceBetweenTimezones(initialTimezone, currentTimezone) {
				const initialOffset = this.getTimezoneOffset(initialTimezone);
				const currentOffset = this.getTimezoneOffset(currentTimezone);
				this.hasTimezonesDifference = initialOffset !== currentOffset;
				if (this.hasTimezonesDifference) {
					const formatOffset = offset => {
						const sign = offset >= 0 ? '+' : '-';
						const hours = Math.floor(Math.abs(offset) / 60);
						const minutes = Math.abs(offset) % 60;
						return `${sign}${hours}:${minutes.toString().padStart(2, '0')}`;
					};
					this.formattedInitialOffset = `UTC ${formatOffset(-initialOffset)} ${initialTimezone}`;
					const totalDifferenceMinutes = currentOffset - initialOffset;
					this.formattedCurrentOffset = formatOffset(totalDifferenceMinutes);
				}
			},
			onSlotClick() {
				if (this.isChecked) {
					this.isChecked = false;
				}
			}
		},
		computed: {
			isChecked: {
				get() {
					return this.isCompanySchedule;
				},
				set(isChecked) {
					this.$emit('updateCompanySchedule', isChecked);
				}
			},
			companyWorkTimeOptionLabel() {
				return this.loc('BRCW_SETTINGS_CARD_WORK_TIME_COMPANY_OPTION');
			},
			slotRanges() {
				return this.localSlotRanges;
			},
			isSlotsDisabled() {
				return this.isChecked;
			},
			timezoneIconType() {
				return ui_iconSet_api_vue.Set.EARTH_TIME;
			},
			formattedTimezonesText() {
				return this.loc('BRCW_SETTINGS_CARD_WORK_TIME_TIMEZONES').replace('#utc#', this.formattedInitialOffset).replace('#difference#', this.formattedCurrentOffset);
			}
		},
		template: `
		<div class="ui-form resource-creation-wizard__form-work-time-selector">
			<div class="ui-form-row-inline">
				<div class="ui-form-row">
					<label
						for="brcw-settings-work-time-company-option"
						class="ui-ctl ui-ctl-checkbox"
					>
						<input
							id="brcw-settings-work-time-company-option"
							data-id="brcw-settings-work-time-company-option"
							type="checkbox"
							class="ui-ctl-element"
							v-model="isChecked"
						>
						<span
							data-id="brcw-settings-work-time-company-link"
							class="ui-ctl-label-text work-time-selector-label-text"
							:class="{'--disabled': !isCompanyScheduleAccess || companyScheduleUrl === ''}"
							@click="openCompanyWorkTime"
							v-html="companyWorkTimeOptionLabel"
						></span>
					</label>
				</div>
			</div>
			<div
				class="resource-creation-wizard__form-work-time-selector-slots"
				:class="{'--disabled': isSlotsDisabled }"
			>
				<div
					v-for="(slotRange, index) in slotRanges"
					:key="slotRange.id"
					:data-id="'brcw-resource-work-time-slot-' + slotRange.id"
					class="ui-form-row-inline"
					@click="onSlotClick"
				>
					<WorkTimeSlotRange
						:id="index"
						:initialSlotRange="slotRange"
						:isLastRange="index === slotRanges.length - 1"
						@add="addSlotRange"
						@update="updateSlotRange"
						@remove="removeSlotRange"
					/>
				</div>
				<div
					v-if="hasTimezonesDifference"
					class="resource-creation-wizard__form-work-time-selector-slots-timezone"
				>
					<div class="resource-creation-wizard__form-work-time-selector-slots-timezone-icon">
						<Icon
							:name="timezoneIconType"
							:color="'var(--ui-color-palette-gray-50)'"
							:size="24"
						/>
					</div>
					<div
						class="resource-creation-wizard__form-work-time-selector-slots-timezone-text"
						v-html="formattedTimezonesText"
					></div>
				</div>
			</div>
		</div>
	`
	};

	const WorkTime = {
		name: 'ResourceSettingsCardWorkTime',
		emits: ['update', 'updateCompanySchedule', 'getCompanySchedule'],
		props: {
			initialSlotRanges: {
				type: Array,
				required: true
			},
			isCompanySchedule: {
				type: Boolean,
				required: true
			},
			defaultSlotRange: {
				type: Object,
				required: true
			},
			initialTimezone: {
				type: String,
				required: true
			},
			currentTimezone: {
				type: String,
				required: true
			},
			isCompanyScheduleAccess: {
				type: Boolean,
				required: true
			},
			companyScheduleUrl: {
				type: String,
				required: true
			}
		},
		components: {
			TitleLayout,
			TextLayout,
			WorkTimeSelector
		},
		methods: {
			update(slotRanges) {
				this.$emit('update', slotRanges);
			},
			updateCompanySchedule(checked) {
				this.$emit('updateCompanySchedule', checked);
			},
			getCompanySchedule() {
				this.$emit('getCompanySchedule');
			}
		},
		computed: {
			title() {
				return this.loc('BRCW_SETTINGS_CARD_WORK_TIME_TITLE_MSGVER_1');
			},
			titleIconType() {
				return ui_iconSet_api_vue.Set.CLOCK_2;
			}
		},
		template: `
		<div class="ui-form resource-creation-wizard__form-settings">
			<TitleLayout
				:title="title"
				:iconType="titleIconType"
			/>
			<TextLayout
				type="WorkTime"
				:text="loc('BRCW_SETTINGS_CARD_WORK_TIME_TEXT_MSGVER_2')"
			/>
			<WorkTimeSelector
				:initialSlotRanges="initialSlotRanges"
				:defaultSlotRange="defaultSlotRange"
				:isCompanySchedule="isCompanySchedule"
				:initialTimezone="initialTimezone"
				:currentTimezone="currentTimezone"
				:isCompanyScheduleAccess="isCompanyScheduleAccess"
				:companyScheduleUrl="companyScheduleUrl"
				@update="update"
				@updateCompanySchedule="updateCompanySchedule"
				@getCompanySchedule="getCompanySchedule"
			/>
		</div>
	`
	};

	const {
		mapGetters: mapResourceGetters$1,
		mapActions,
		mapMutations
	} = ui_vue3_vuex.createNamespacedHelpers('resource-creation-wizard');

	// @vue/component
	const ResourceSettingsCard = {
		name: 'ResourceSettingsCard',
		components: {
			BaseFields,
			ScheduleTypes,
			Overbooking,
			WorkTime,
			SlotLength,
			ServicesSkus,
			Deal,
			Integration
		},
		data() {
			return {
				selectedSlotLength: 60,
				initialTimezone: ''
			};
		},
		computed: {
			...ui_vue3_vuex.mapGetters({
				timezone: `${booking_const.Model.Interface}/timezone`
			}),
			...mapResourceGetters$1({
				resource: 'getResource',
				companyScheduleSlots: 'getCompanyScheduleSlots',
				isCompanyScheduleAccess: 'isCompanyScheduleAccess',
				companyScheduleUrl: 'companyScheduleUrl',
				isCompanySchedule: 'isCompanySchedule',
				templateTypePreselectionContext: 'templateTypePreselectionContext',
				isCreateMode: 'isCreateMode',
				isCopyMode: 'isCopyMode'
			}),
			resourceName() {
				return this.resource.name;
			},
			resourceType() {
				const resourceType = this.$store.getters[`${booking_const.Model.ResourceTypes}/getById`](this.resource.typeId);
				return {
					typeId: this.resource.typeId,
					typeName: resourceType?.name
				};
			},
			resourceDescription() {
				return this.resource.description ?? '';
			},
			resourceAvatarUrl() {
				return this.resource.avatar?.url ?? '';
			},
			slotRanges() {
				return this.resource.slotRanges;
			},
			defaultSlotRange() {
				return {
					...this.companyScheduleSlots[0],
					timezone: this.timezone
				};
			},
			slotSize() {
				const slotRange = this.resource.slotRanges?.[0];
				return normalizeSlotLength(slotRange?.slotSize ?? 60, this.isMultidayFeatureEnabled);
			},
			isMultidayFeatureEnabled() {
				return this.$store.state[booking_const.Model.Interface].enabledFeature.bookingLong;
			},
			isMain: {
				get() {
					return this.resource.isMain;
				},
				set(isMain) {
					this.updateResource({
						isMain
					});
				}
			},
			isEditForm() {
				return !this.isCreateMode;
			},
			resourceTypeTemplateDefaults() {
				const resourceType = this.$store.getters[`${booking_const.Model.ResourceTypes}/getById`](this.resource.typeId);
				return {
					templateTypeInfo: resourceType?.[booking_const.NotificationFieldsMap.TemplateType.info] ?? booking_const.NotificationTemplateType.Animate,
					templateTypeConfirmation: resourceType?.[booking_const.NotificationFieldsMap.TemplateType.confirmation] ?? booking_const.NotificationTemplateType.Animate
				};
			},
			multidayTemplateAvailability() {
				const dictionary = this.$store.getters[`${booking_const.Model.Dictionary}/getNotifications`];
				return {
					templateTypeInfo: this.hasMultidayTemplate(dictionary?.Info?.value),
					templateTypeConfirmation: this.hasMultidayTemplate(dictionary?.Confirmation?.value)
				};
			}
		},
		created() {
			this.initialTimezone = this.getInitialSlotTimeZone();
			this.selectedSlotLength = this.slotSize;
			this.updateSlotRanges(this.getInitialSlotRanges());
			this.applyPreselectedTemplateTypes();
		},
		methods: {
			...mapActions(['updateResource', 'setResourceAvatarFile', 'setInvalidResourceName', 'setInvalidResourceType']),
			...mapMutations(['setIsCompanySchedule', 'setTemplateTypePreselectionContext']),
			updateResourceName(name) {
				this.updateResource({
					name
				});
				if (name) {
					this.setInvalidResourceName(false);
				}
			},
			updateResourceType(typeId) {
				if (typeId !== this.resource.typeId) {
					this.updateResource({
						typeId
					});
					this.applyPreselectedTemplateTypes();
				}
				if (typeId) {
					this.setInvalidResourceType(false);
				}
			},
			hasMultidayTemplate(notificationType) {
				if (!notificationType) {
					return false;
				}
				const notification = this.$store.getters[`${booking_const.Model.Notifications}/getByType`](notificationType);
				return isMultidayTemplateAvailable(notification?.templates);
			},
			applyPreselectedTemplateTypes() {
				const currentContext = {
					resourceTypeId: this.resource.typeId,
					slotLength: this.selectedSlotLength
				};
				if (!shouldPreselectTemplateTypes(this.isEditForm, this.templateTypePreselectionContext, currentContext)) {
					return;
				}
				this.updateResource(resolvePreselectedTemplateTypes(this.selectedSlotLength, this.resourceTypeTemplateDefaults, this.multidayTemplateAvailability));
				this.setTemplateTypePreselectionContext(currentContext);
			},
			updateResourceDescription(description) {
				this.updateResource({
					description
				});
			},
			updateResourceAvatarFile(avatarFile) {
				if (avatarFile) {
					this.setResourceAvatarFile(avatarFile.getBinary());
					this.updateResource({
						avatar: {
							id: null,
							url: avatarFile.getPreviewUrl()
						}
					});
				} else {
					this.setResourceAvatarFile(null);
					this.updateResource({
						avatar: null
					});
				}
			},
			updateSlotRanges(slotRanges) {
				this.updateResource({
					slotRanges: this.updateSlotDataForAllRanges(slotRanges)
				});
			},
			getInitialSlotRanges() {
				if (main_core.Type.isArrayFilled(this.resource.slotRanges)) {
					return this.resource.slotRanges;
				}
				return this.markCompanySchedule(this.companyScheduleSlots, this.isCompanySchedule);
			},
			markCompanySchedule(slotRanges, isCompanySchedule) {
				return slotRanges.map(slotRange => ({
					...slotRange,
					isCompanySchedule
				}));
			},
			updateSlotLength(value) {
				const selectedSlotLength = normalizeSlotLength(value, this.isMultidayFeatureEnabled);
				this.selectedSlotLength = selectedSlotLength;
				this.applyPreselectedTemplateTypes();
				if (this.resource.slotRanges.length === 0) {
					return;
				}
				this.updateSlotRanges(this.resource.slotRanges);
			},
			updateSlotDataForAllRanges(inputSlotRanges) {
				const slotRanges = inputSlotRanges || this.resource.slotRanges;
				const timezone = this.isCompanySchedule && this.isEditForm ? this.initialTimezone || this.timezone : this.timezone;
				return slotRanges.map(slotRange => {
					return {
						...slotRange,
						slotSize: normalizeSlotLength(this.selectedSlotLength, this.isMultidayFeatureEnabled),
						timezone: this.isCopyMode ? slotRange.timezone : timezone,
						isCompanySchedule: this.isCompanySchedule
					};
				});
			},
			updateCompanySchedule(isCompanySchedule) {
				if (isCompanySchedule && !main_core.Type.isArrayFilled(this.companyScheduleSlots)) {
					return;
				}
				this.setIsCompanySchedule(isCompanySchedule);
				const slotRanges = isCompanySchedule ? this.companyScheduleSlots : this.resource.slotRanges;
				this.updateSlotRanges(this.markCompanySchedule(slotRanges, isCompanySchedule));
			},
			async fetchData() {
				await booking_feature_resourceCreationWizard.resourceCreationWizardFeature.fetchData();
				if (!this.isCompanySchedule || !main_core.Type.isArrayFilled(this.companyScheduleSlots)) {
					return;
				}
				this.updateSlotRanges(this.markCompanySchedule(this.companyScheduleSlots, true));
			},
			getInitialSlotTimeZone() {
				const slotRanges = this.isEditForm ? this.resource.slotRanges : this.companyScheduleSlots;
				return slotRanges[0]?.timezone;
			}
		},
		template: `
		<div class="resource-settings-card">
			<BaseFields
				data-id="brcw-resource-settings-base"
				:initialResourceName="resourceName"
				:initialResourceType="resourceType"
				:initialResourceDescription="resourceDescription"
				:initialResourceAvatarUrl="resourceAvatarUrl"
				@nameUpdate="updateResourceName"
				@typeUpdate="updateResourceType"
				@descriptionUpdate="updateResourceDescription"
				@avatarFileUpdate="updateResourceAvatarFile"
			/>
			<ServicesSkus/>
			<Deal/>
			<ScheduleTypes
				data-id="brcw-resource-settings-schedule-types"
				v-model="isMain"
			/>
			<Overbooking/>
			<Integration/>
			<WorkTime
				data-id="brcw-resource-settings-work-time"
				:initialSlotRanges="slotRanges"
				:defaultSlotRange="defaultSlotRange"
				:isCompanySchedule="isCompanySchedule"
				:initialTimezone="initialTimezone"
				:currentTimezone="timezone"
				:isCompanyScheduleAccess="isCompanyScheduleAccess"
				:companyScheduleUrl="companyScheduleUrl"
				@update="updateSlotRanges"
				@updateCompanySchedule="updateCompanySchedule"
				@getCompanySchedule="fetchData"
			/>
			<SlotLength
				data-id="brcw-resource-settings-slot-length"
				:initialSelectedValue="slotSize"
				@select="updateSlotLength"
			/>
		</div>
	`
	};

	// @vue/component
	const LabelDropdown = {
		components: {
			BIcon: ui_iconSet_api_vue.BIcon,
			BMenu: ui_vue3_components_menu.BMenu
		},
		props: {
			value: {
				type: Number,
				required: true
			},
			/** @type Item[] */
			items: {
				type: Array,
				required: true
			}
		},
		setup() {
			return {
				Actions: ui_iconSet_api_core.Actions,
				Outline: ui_iconSet_api_vue.Outline
			};
		},
		data() {
			return {
				isMenuShown: false
			};
		},
		computed: {
			locked() {
				return !this.$store.state[booking_const.Model.Interface].enabledFeature.bookingNotificationsSettings;
			},
			text() {
				return this.items.find(({
					value
				}) => value === this.value)?.name ?? '';
			},
			menuOptions() {
				return {
					id: this.menuId,
					bindElement: this.$refs.container,
					offsetTop: 8,
					items: this.items.map(({
						name,
						value
					}) => ({
						title: name,
						onClick: () => this.$emit('update:value', value)
					})),
					targetContainer: this.$root.$el.querySelector('.resource-creation-wizard__wrapper')
				};
			}
		},
		created() {
			this.menuId = `booking-resource-creation-wizard-label-dropdown-menu-${main_core.Text.getRandom(4)}`;
		},
		methods: {
			handleClick() {
				if (this.locked) {
					void booking_lib_limit.limit.show(booking_const.LimitFeatureId.NotificationsSettings);
					return;
				}
				this.isMenuShown = true;
			}
		},
		template: `
		<div class="booking-resource-creation-wizard-label-dropdown" ref="container" @click="handleClick">
			<span>{{ text }}</span>
			<BIcon
				:name="locked ? Outline.LOCK_M : Actions.CHEVRON_DOWN"
			/>
		</div>
		<BMenu v-if="isMenuShown" :options="menuOptions" @close="isMenuShown = false"/>
	`
	};

	const ResourceNotificationCheckBoxRow = {
		name: 'ResourceNotificationCheckBoxRow',
		emits: ['update:checked'],
		props: {
			checked: {
				type: Boolean,
				required: true
			},
			disabled: {
				type: Boolean,
				required: false,
				default: false
			}
		},
		template: `
		<label class="resource-creation-wizard__form-notification-text-row">
			<span class="resource-creation-wizard__form-notification-text-row-checkbox">
				<input
					type="checkbox"
					:disabled="disabled"
					:checked="checked"
					@input="$emit('update:checked', $event.target.checked)"
				/>
			</span>
			<slot/>
		</label>
	`
	};

	const CheckedForAll = {
		props: {
			type: {
				type: String,
				required: true
			},
			disabled: {
				type: Boolean,
				required: true
			}
		},
		computed: {
			isCheckedForAll: {
				get() {
					return this.$store.getters[`${booking_const.Model.ResourceCreationWizard}/isCheckedForAll`](this.type);
				},
				set(isChecked) {
					this.$store.dispatch(`${booking_const.Model.ResourceCreationWizard}/setCheckedForAll`, {
						type: this.type,
						isChecked
					});
				}
			}
		},
		components: {
			ResourceNotificationCheckBoxRow
		},
		template: `
		<ResourceNotificationCheckBoxRow
			v-model:checked="isCheckedForAll"
			:disabled="disabled"
		>
			<div class="resource-creation-wizard__form-notification-text">
				{{ loc('BRCW_NOTIFICATION_CARD_HELPER_TEXT_APPLY_FOR_ALL') }}
			</div>
		</ResourceNotificationCheckBoxRow>
	`
	};

	const ResourceNotificationTextRow = {
		name: 'ResourceNotificationTextRow',
		props: {
			icon: {
				type: String,
				required: true
			}
		},
		template: `
		<div class="resource-creation-wizard__form-notification-text-row">
			<div :class="[icon, 'ui-icon-set', 'resource-creation-wizard__form-notification-text-row-icon']"></div>
			<div class="resource-creation-wizard__form-notification-text">
				<slot/>
			</div>
		</div>
	`
	};

	const Description = {
		props: {
			description: {
				type: String,
				required: true
			},
			helpDesk: {
				type: Object,
				required: true
			}
		},
		components: {
			HelpDeskLoc: booking_component_helpDeskLoc.HelpDeskLoc,
			ResourceNotificationTextRow
		},
		template: `
		<ResourceNotificationTextRow icon="--info-1">
			<HelpDeskLoc 
				:message="description"
				:code="helpDesk.code"
				:anchor="helpDesk.anchorCode"
			/>
		</ResourceNotificationTextRow>
	`
	};

	const ChannelMenu = {
		name: 'ChannelMenu',
		emits: ['popupShown', 'popupClosed', 'updateChannel'],
		props: {
			currentChannel: {
				type: String,
				default: null
			}
		},
		data() {
			return {
				channel: this.loc('BRCW_NOTIFICATION_CARD_MESSAGE_SELECT_WHA')
			};
		},
		created() {
			this.menuPopup = null;
		},
		computed: {
			...ui_vue3_vuex.mapGetters({
				isChannelChoiceAvailable: `${booking_const.Model.ResourceCreationWizard}/isChannelChoiceAvailable`
			}),
			popupId() {
				return 'booking-choose-channel-menu';
			},
			notificationChannelOptions() {
				return [{
					label: this.loc('BRCW_NOTIFICATION_CARD_MESSAGE_SELECT_WHA'),
					value: booking_const.NotificationChannel.WhatsApp
				}, {
					label: this.loc('BRCW_NOTIFICATION_CARD_TEMPLATE_POPUP_SELECT_SMS_MSGVER_1'),
					value: booking_const.NotificationChannel.Sms
				}];
			}
		},
		mounted() {
			this.channel = this.notificationChannelOptions.find(({
				value
			}) => value === this.currentChannel)?.label || this.loc('BRCW_NOTIFICATION_CARD_MESSAGE_SELECT_WHA');
		},
		unmounted() {
			if (this.menuPopup) {
				this.destroy();
			}
		},
		methods: {
			openMenu() {
				if (this.menuPopup?.popupWindow?.isShown()) {
					this.destroy();
					return;
				}
				const menuButton = this.$refs['menu-button'];
				this.menuPopup = main_popup.MenuManager.create(this.popupId, menuButton, this.getMenuItems(), {
					className: 'booking-choose-channel-menu',
					closeByEsc: true,
					autoHide: true,
					offsetTop: 0,
					offsetLeft: menuButton.offsetWidth - menuButton.offsetWidth / 2,
					angle: true,
					cacheable: true,
					targetContainer: document.querySelector('div.resource-creation-wizard__wrapper'),
					events: {
						onClose: () => this.destroy(),
						onDestroy: () => this.destroy()
					}
				});
				this.menuPopup.show();
				this.bindScrollEvent();
				this.$emit('popupShown');
			},
			getMenuItems() {
				return [{
					text: this.loc('BRCW_NOTIFICATION_CARD_MESSAGE_SELECT_WHA'),
					onclick: () => {
						this.channel = this.loc('BRCW_NOTIFICATION_CARD_MESSAGE_SELECT_WHA');
						this.$emit('updateChannel', booking_const.NotificationChannel.WhatsApp);
						this.destroy();
					}
				}, {
					text: this.loc('BRCW_NOTIFICATION_CARD_TEMPLATE_POPUP_SELECT_SMS_MSGVER_1'),
					onclick: () => {
						this.channel = this.loc('BRCW_NOTIFICATION_CARD_TEMPLATE_POPUP_SELECT_SMS_MSGVER_1');
						this.$emit('updateChannel', booking_const.NotificationChannel.Sms);
						this.destroy();
					}
				}];
			},
			destroy() {
				main_popup.MenuManager.destroy(this.popupId);
				this.unbindScrollEvent();
				this.$emit('popupClosed');
			},
			bindScrollEvent() {
				main_core.Event.bind(document, 'scroll', this.adjustPosition, {
					capture: true
				});
			},
			unbindScrollEvent() {
				main_core.Event.unbind(document, 'scroll', this.adjustPosition, {
					capture: true
				});
			},
			adjustPosition() {
				this.menuPopup?.popupWindow?.adjustPosition();
			}
		},
		components: {
			Icon: ui_iconSet_api_vue.BIcon
		},
		template: `
		<span
			class="booking-resource-creation-wizard-channel-menu-button"
			:class="{'--disabled': !isChannelChoiceAvailable}"
			ref="menu-button"
			@click="isChannelChoiceAvailable && openMenu()"
		>
			{{ channel }}
		</span>
	`
	};

	// @vue/component
	const ChooseTemplatePopup = {
		name: 'ResourceNotificationChooseTemplatePopup',
		props: {
			bindElement: {
				type: HTMLElement,
				required: true
			},
			model: {
				type: Object,
				required: true
			},
			currentChannel: {
				type: String,
				required: true
			},
			currentTemplateType: {
				type: String,
				required: true
			},
			buttonSize: {
				type: String,
				default: booking_component_button.ButtonSize.EXTRA_SMALL
			},
			buttonColors: {
				type: Object,
				default: () => ({
					selected: booking_component_button.ButtonColor.BASE_LIGHT,
					default: booking_component_button.ButtonColor.PRIMARY
				})
			}
		},
		emits: ['close', 'templateTypeSelected'],
		setup() {
			return {
				IconSet: ui_iconSet_api_vue.Set
			};
		},
		data() {
			return {
				messenger: booking_const.NotificationChannel.WhatsApp,
				selectedTemplateType: this.currentTemplateType
			};
		},
		components: {
			Popup: booking_component_popup.Popup,
			ChannelMenu,
			Icon: ui_iconSet_api_vue.BIcon
		},
		beforeMount() {
			this.messenger = this.currentChannel;
		},
		mounted() {
			this.adjustPosition();
			main_core.Event.bind(document, 'scroll', this.adjustPosition, {
				capture: true
			});
		},
		beforeUnmount() {
			main_core.Event.unbind(document, 'scroll', this.adjustPosition, {
				capture: true
			});
		},
		computed: {
			...ui_vue3_vuex.mapGetters({
				templateTypes: `${booking_const.Model.Dictionary}/getNotificationTemplates`
			}),
			popupId() {
				return `booking-resource-wizard-choose-template-popup-${main_core.Text.getRandom(4)}`;
			},
			config() {
				return {
					className: 'booking-resource-wizard-choose-template-popup',
					bindElement: this.bindElement,
					bindOptions: {
						forceBindPosition: true,
						forceTop: true
					},
					width: 350,
					offsetLeft: (this.bindElement.childNodes[0]?.offsetWidth ?? 146) + 10,
					offsetTop: -149,
					animation: 'fading-slide',
					angle: {
						offset: 120,
						position: 'left'
					},
					angleBorderRadius: '4px 0',
					padding: 15,
					targetContainer: document.querySelector('div.resource-creation-wizard__wrapper')
				};
			},
			getFormattedTime() {
				return main_date.DateTimeFormat.format(main_date.DateTimeFormat.getFormat('SHORT_TIME_FORMAT'), Date.now() / 1000);
			}
		},
		methods: {
			getMessageTemplate(messenger, templateType) {
				const templateModel = this.model.templates.find(template => {
					return template.type === templateType;
				});
				if (!templateModel) {
					return '';
				}
				switch (messenger) {
					case booking_const.NotificationChannel.WhatsApp:
						return templateModel.text;
					case booking_const.NotificationChannel.Sms:
						return templateModel.textSms;
					default:
						return '';
				}
			},
			handleChannelChange(selectedChannel) {
				this.messenger = selectedChannel;
			},
			chooseType(selectedType) {
				this.selectedTemplateType = selectedType;
				this.$emit('templateTypeSelected', this.selectedTemplateType);
			},
			adjustPosition() {
				this.$refs.popup.adjustPosition({
					forceBindPosition: true,
					forceTop: true
				});
			},
			getButtonText(templateType) {
				return this.selectedTemplateType === templateType ? this.loc('BRCW_NOTIFICATION_CARD_TEMPLATE_POPUP_BTN_SELECTED') : this.loc('BRCW_NOTIFICATION_CARD_TEMPLATE_POPUP_BTN_SELECT_TYPE');
			},
			getButtonColor(templateType) {
				return this.selectedTemplateType === templateType ? this.buttonColors.selected : this.buttonColors.default;
			},
			getTemplateTitle(templateType) {
				const typeDictionary = Object.values(this.templateTypes).find(templateDictionary => {
					return templateDictionary.value === templateType;
				});
				return typeDictionary ? typeDictionary.name : '';
			}
		},
		template: `
		<Popup
			v-slot="{freeze, unfreeze}"
			:id="popupId"
			:config="config"
			ref="popup"
			@close="$emit('close')"
		>
			<div class="booking-resource-wizard-choose-template-popup">
				<div class="booking-resource-wizard-choose-template-popup-header">
					<div class="booking-resource-wizard-choose-template-popup-header-title">
						{{ loc('BRCW_NOTIFICATION_CARD_TEMPLATE_POPUP_HEADER_TITLE') }}
						<ChannelMenu
							:current-channel="messenger"
							@popupShown="freeze"
							@popupClosed="unfreeze"
							@updateChannel="handleChannelChange"
						/>
						<Icon
							:class="['--close-btn']"
							:name="IconSet.CROSS_25"
							:color="'var(--ui-color-palette-gray-20)'"
							@click="$emit('close')"
						/>
					</div>
					<div class="booking-resource-wizard-choose-template-popup-header-close-btn"></div>
					<div class="booking-resource-wizard-choose-template-popup-header-line"></div>
				</div>
				<div class="booking-resource-wizard-choose-template-popup-container">
					<div v-for="template in this.model.templates" :key="template.type"
						 class="booking-resource-wizard-choose-template-popup-content">
						<div class="booking-resource-wizard-choose-template-popup-content-desc">
							{{ getTemplateTitle(template.type) }}
						</div>
						<div class="booking-resource-wizard-choose-template-popup-content-msg-example">
							<div
								:class="['booking-resource-wizard-choose-template-popup-content-msg-example-body', messenger]">
								<div
									:class="['booking-resource-wizard-choose-template-popup-content-msg-example-body-text', messenger]">
									<div v-html="getMessageTemplate(messenger, template.type)"></div>
									<div
										:class="['booking-resource-wizard-choose-template-popup-content-msg-example-body-text-time', messenger]">
										{{ getFormattedTime }}
									</div>
								</div>
								<div
									:class="['booking-resource-wizard-choose-template-popup-content-msg-example-body-text-tail', messenger]"></div>
							</div>
							<div class="booking-resource-wizard-choose-template-popup-content-msg-example-actions">
								<Icon
									:name="IconSet.CIRCLE_CHECK"
									:color="'var(--ui-color-palette-green-55)'"
									:size="24"
									v-if="selectedTemplateType === template.type"
								/>
								<button
									:class="['ui-btn ui-btn-round', buttonSize, getButtonColor(template.type), {'--selected': selectedTemplateType === template.type}]"
									type="button"
									@click="chooseType(template.type)"
								>
									{{ getButtonText(template.type) }}
								</button>
							</div>
						</div>
					</div>
				</div>
			</div>
		</Popup>
	`
	};

	const TemplateEmpty = {
		template: `
		<div class="booking-resource-creation-wizard-message-template-empty">
			<div class="booking-resource-creation-wizard-message-template-empty-icon"></div>
			<div class="booking-resource-creation-wizard-message-template-empty-text">
				{{ loc('BRCW_MESSAGE_TEMPLATE_SOON_TEXT') }}
			</div>
		</div>
	`
	};

	// @vue/component
	const MessageTemplate = {
		components: {
			RichLoc: ui_vue3_components_richLoc.RichLoc
		},
		props: {
			text: {
				type: String,
				required: true
			}
		},
		computed: {
			preparedTemplate() {
				return this.text.replaceAll('\n', '[br/]').replaceAll(/#(.+?)#/g, '[accent][[bold]$1[/bold]][/accent]');
			}
		},
		template: `
		<RichLoc
			class="resource-creation-wizard__form-notification-info-template"
			:placeholder="['[accent]', '[br/]']"
			:text="preparedTemplate"
		>
			<template #accent="{ text: accentText }">
				<RichLoc tag="span" class="--accent" placeholder="[bold]" :text="accentText">
					<template #bold="{ text: boldText }">
						<span class="--bold">{{ boldText }}</span>
					</template>
				</RichLoc>
			</template>
			<template #br><br/></template>
		</RichLoc>
	`
	};

	// @vue/component
	const MessageBlock = {
		name: 'MessageBlock',
		components: {
			UiButton: booking_component_button.Button,
			ChannelMenu,
			ChooseTemplatePopup,
			TemplateEmpty,
			MessageTemplate
		},
		props: {
			messenger: {
				type: String,
				required: true
			},
			messageTemplate: {
				type: String,
				required: true
			},
			hasTemplate: {
				type: Boolean,
				required: true
			},
			checked: {
				type: Boolean,
				required: true
			},
			model: {
				type: Object,
				required: true
			},
			currentTemplateType: {
				type: String,
				required: true
			}
		},
		emits: ['updateChannel', 'templateTypeSelected'],
		setup() {
			return {
				ButtonSize: booking_component_button.ButtonSize,
				ButtonColor: booking_component_button.ButtonColor
			};
		},
		data() {
			return {
				showTemplatePopup: false
			};
		},
		methods: {
			getChooseTemplateButton() {
				return this.$refs.chooseTemplateBtn || null;
			}
		},
		template: `
		<div class="resource-creation-wizard__form-notification-info --message">
			<div class="resource-creation-wizard__form-notification-info-text-row">
				{{ loc('BRCW_NOTIFICATION_CARD_MESSAGE_TEXT') }}
				<ChannelMenu
					:current-channel="messenger"
					@updateChannel="$emit('updateChannel', $event)"
				/>
			</div>
			<template v-if="hasTemplate">
				<MessageTemplate :text="messageTemplate"/>
				<div class="resource-creation-wizard__form-notification-info-template-choose-buttons">
					<div class="booking-resource-creation-wizard-choose-template-button" ref="chooseTemplateBtn">
						<UiButton
							:disabled="!checked"
							:text="loc('BRCW_NOTIFICATION_CARD_CHOOSE_TEMPLATE_TYPE')"
							:size="ButtonSize.EXTRA_SMALL"
							:color="ButtonColor.LIGHT_BORDER"
							:round
							@click="showTemplatePopup = true"
						/>
					</div>
				</div>
			</template>
			<TemplateEmpty v-else/>
			<ChooseTemplatePopup
				v-if="showTemplatePopup"
				:bindElement="$refs.chooseTemplateBtn"
				:model="model"
				:current-channel="messenger"
				:currentTemplateType="currentTemplateType"
				@templateTypeSelected="$emit('templateTypeSelected', $event)"
				@close="showTemplatePopup = false"
			/>
		</div>
	`
	};

	// @vue/component
	const AiBlock = {
		name: 'AiBlock',
		components: {
			MessageTemplate
		},
		props: {
			checked: {
				type: Boolean,
				required: true
			},
			ordinal: {
				type: Number,
				required: true
			}
		},
		computed: {
			description() {
				switch (this.ordinal) {
					case 1:
						return this.loc('BRCW_NOTIFICATION_CARD_MESSAGE_AI_DESCRIPTION_FIRST');
					case 2:
						return this.loc('BRCW_NOTIFICATION_CARD_MESSAGE_AI_DESCRIPTION_SECOND');
					case 3:
						return this.loc('BRCW_NOTIFICATION_CARD_MESSAGE_AI_DESCRIPTION_THIRD');
					default:
						return this.loc('BRCW_NOTIFICATION_CARD_MESSAGE_AI_DESCRIPTION_FOURTH');
				}
			}
		},
		methods: {
			getChooseTemplateButton() {
				return this.$refs.chooseTemplateBtn || null;
			}
		},
		template: `
		<div class="resource-creation-wizard__form-notification-info --ai">
			<div class="resource-creation-wizard__form-notification-info-text-row">
				{{ loc('BRCW_NOTIFICATION_CARD_MESSAGE_AI_TEXT') }}
			</div>
			<MessageTemplate :text="description"/>
		</div>
	`
	};

	const ManagerNotification = {
		components: {
			BIcon: ui_iconSet_api_vue.BIcon,
			Description,
			CyclePopup: booking_component_cyclePopup.CyclePopup,
			RichLoc: ui_vue3_components_richLoc.RichLoc
		},
		props: {
			text: {
				type: String,
				required: true
			},
			description: {
				type: String,
				required: true
			},
			helpDesk: {
				type: Object,
				required: true
			},
			scrollToCard: {
				type: String,
				default: null
			}
		},
		setup() {
			return {
				Main: ui_iconSet_api_core.Main
			};
		},
		data() {
			return {
				isPopupShown: false
			};
		},
		computed: {
			notificationText() {
				return this.text.replaceAll('\n', '[br/]');
			}
		},
		template: `
		<div class="booking-resource-creation-wizard-notification --manager">
			<div class="booking-resource-creation-wizard-notification-main">
				<div class="resource-creation-wizard__form-notification-info-title-row">
					<BIcon :name="Main.BELL_1"/>
					<div class="resource-creation-wizard__form-notification-info-title">
						{{ loc('BRCW_NOTIFICATION_CARD_MANAGER') }}
					</div>
					<div class="booking-resource-creation-wizard-manager-see" @click="isPopupShown = true">
						{{ loc('BRCW_NOTIFICATION_CARD_MANAGER_SEE') }}
					</div>
				</div>
				<div class="resource-creation-wizard__form-notification-info">
					<div class="resource-creation-wizard__form-notification-info-text-row">
						{{ loc('BRCW_NOTIFICATION_CARD_MANAGER_TEXT') }}
					</div>
					<RichLoc
						class="resource-creation-wizard__form-notification-info-template"
						:placeholder="'[br/]'"
						:text="notificationText"
					>
						<template #br><br/></template>
					</RichLoc>
				</div>
				<Description :description="description" :helpDesk="helpDesk"/>
				<slot/>
			</div>
			<CyclePopup v-if="isPopupShown" :scrollToCard="scrollToCard" @close="isPopupShown = false"/>
		</div>
	`
	};

	// eslint-disable-next-line no-promise-executor-return
	const sleep = timeout => new Promise(resolve => setTimeout(resolve, timeout));

	// @vue/component
	const ResourceNotification = {
		name: 'ResourceNotification',
		components: {
			Switcher: booking_component_switcher.Switcher,
			BIcon: ui_iconSet_api_vue.BIcon,
			UiButton: booking_component_button.Button,
			Description,
			CheckedForAll,
			MessageBlock,
			AiBlock,
			ManagerNotification
		},
		directives: {
			hint: ui_vue3_directives_hint.hint
		},
		props: {
			type: {
				type: String,
				required: true
			},
			title: {
				type: String,
				required: true
			},
			description: {
				type: String,
				required: true
			},
			helpDesk: {
				type: Object,
				required: true
			},
			checked: {
				type: Boolean,
				default: false
			},
			disabled: {
				type: Boolean,
				default: false
			},
			managerDescription: {
				type: String,
				default: ''
			},
			scrollToCard: {
				type: String,
				default: null
			},
			ordinal: {
				type: Number,
				required: true
			},
			senderCanUse: {
				type: Boolean,
				required: true
			}
		},
		emits: ['update:checked'],
		setup() {
			return {
				ButtonSize: booking_component_button.ButtonSize,
				ButtonColor: booking_component_button.ButtonColor,
				Actions: ui_iconSet_api_core.Actions,
				CRM: ui_iconSet_api_core.CRM,
				Outline: ui_iconSet_api_core.Outline,
				Communication: booking_const.Communication
			};
		},
		data() {
			return {
				messenger: booking_const.NotificationChannel.WhatsApp
			};
		},
		computed: {
			...ui_vue3_vuex.mapGetters({
				resource: `${booking_const.Model.ResourceCreationWizard}/getResource`,
				isAiCommunication: `${booking_const.Model.ResourceCreationWizard}/isAiCommunication`
			}),
			model() {
				return this.$store.getters[`${booking_const.Model.Notifications}/getByType`](this.type);
			},
			template() {
				const templateName = this.resource[this.templateTypeField];
				return this.model.templates.find(template => template.type === templateName);
			},
			messageTemplate() {
				return {
					[booking_const.NotificationChannel.WhatsApp]: this.template?.text ?? '',
					[booking_const.NotificationChannel.Sms]: this.template?.textSms ?? ''
				}[this.messenger] ?? '';
			},
			hasTemplate() {
				return Boolean(this.messageTemplate);
			},
			disableSwitcher() {
				return this.disabled || !this.senderCanUse;
			},
			templateTypeField() {
				return booking_const.NotificationFieldsMap.TemplateType[this.type];
			},
			soonHint() {
				return {
					text: this.loc('BRCW_BOOKING_SOON_HINT'),
					popupOptions: {
						offsetLeft: 60,
						targetContainer: this.$root.$el.querySelector('.resource-creation-wizard__wrapper')
					}
				};
			},
			isNotificationSettingsFeatureEnabled() {
				return this.$store.state[booking_const.Model.Interface].enabledFeature.bookingNotificationsSettings;
			},
			infoIcon() {
				return this.isAiCommunication ? ui_iconSet_api_core.Outline.CALL_BACK : ui_iconSet_api_core.CRM.CHAT_LINE;
			},
			infoTitle() {
				return this.isAiCommunication ? this.loc('BRCW_NOTIFICATION_CARD_MESSAGE_AI') : this.loc('BRCW_NOTIFICATION_CARD_MESSAGE');
			}
		},
		created() {
			this.hintManager = BX.UI.Hint.createInstance({
				id: `brwc-notification-hint-${main_core.Text.getRandom(5)}`,
				popupParameters: {
					targetContainer: this.$root.$el.querySelector('.resource-creation-wizard__wrapper')
				}
			});
		},
		mounted() {
			this.hintManager.init(this.$el);
			void this.animateHeight(false);
		},
		updated() {
			this.hintManager.init(this.$el);
			void this.animateHeight(true);
		},
		methods: {
			handleChannelChange(selectedChannel) {
				this.messenger = selectedChannel;
			},
			handleTemplateTypeSelected(selectedType) {
				void this.$store.dispatch(`${booking_const.Model.ResourceCreationWizard}/updateResource`, {
					[this.templateTypeField]: selectedType
				});
			},
			getChooseTemplateButton() {
				return this.$refs.messageBlock?.getChooseTemplateButton() || null;
			},
			expand() {
				void booking_feature_resourceCreationWizard.resourceCreationWizardFeature.updateNotificationExpanded(this.type, !this.model.isExpanded);
			},
			async animateHeight(withAnimation) {
				main_core.Dom.style(this.$el, 'transition', null);
				if (withAnimation) {
					await sleep(10);
				}
				const prevHeight = this.$el.offsetHeight;
				main_core.Dom.style(this.$el, 'height', null);
				if (!this.model.isExpanded) {
					main_core.Dom.style(this.$refs.main, 'display', 'none');
					main_core.Dom.style(this.$refs.manager?.$el, 'display', 'none');
				}
				const height = this.$el.offsetHeight;
				main_core.Dom.style(this.$refs.main, 'display', null);
				main_core.Dom.style(this.$refs.manager?.$el, 'display', null);
				main_core.Dom.style(this.$el, 'height', `${prevHeight}px`);
				if (withAnimation) {
					main_core.Dom.style(this.$el, 'transition', 'height 0.2s');
					await sleep(10);
					main_core.Dom.style(this.$el, 'height', `${height}px`);
				} else {
					main_core.Dom.style(this.$el, 'height', `${height}px`);
				}
			}
		},
		template: `
		<div
			class="booking-resource-creation-wizard-notification-container"
			:class="{
				'--disabled': !checked,
				'--locked': !isNotificationSettingsFeatureEnabled,
			}"
		>
			<div class="booking-resource-creation-wizard-notification">
				<div class="booking-resource-creation-wizard-notification-header" @click="expand">
					<div class="booking-resource-creation-wizard-notification-number">{{ ordinal }}</div>
					<div class="booking-resource-creation-wizard-notification-title">{{ title }}</div>
					<BIcon :name="model.isExpanded ? Actions.CHEVRON_UP : Actions.CHEVRON_DOWN"/>
				</div>
				<div class="booking-resource-creation-wizard-notification-main" ref="main">
					<div class="resource-creation-wizard__form-notification-info-title-row --main">
						<BIcon :name="infoIcon"/>
						<div class="resource-creation-wizard__form-notification-info-title">
							{{ infoTitle }}
						</div>
						<Switcher
							v-hint="disableSwitcher && soonHint"
							class="resource-creation-wizard__form-notification-info-switcher"
							:data-id="'brcw-resource-notification-info-switcher-' + type"
							:model-value="checked"
							:disabled="disableSwitcher"
							@update:model-value="$emit('update:checked', $event)"
						/>
					</div>
					<AiBlock
						v-if="isAiCommunication"
						:checked="checked"
						:ordinal
					/>
					<MessageBlock
						v-else
						ref="messageBlock"
						:messenger="messenger"
						:messageTemplate="messageTemplate"
						:hasTemplate="hasTemplate"
						:checked="checked"
						:model="model"
						:currentTemplateType="resource[templateTypeField]"
						@updateChannel="handleChannelChange"
						@templateTypeSelected="handleTemplateTypeSelected"
					/>
					<Description :description="description" :helpDesk="helpDesk"/>
					<slot name="client"/>
					<CheckedForAll :type="type" :disabled="!checked"/>
				</div>
			</div>
			<ManagerNotification
				v-if="$slots.manager"
				:description="managerDescription"
				:text="model.managerNotification"
				:helpDesk="helpDesk"
				:scrollToCard="scrollToCard"
				ref="manager"
			>
				<slot name="manager"/>
			</ManagerNotification>
		</div>
	`
	};

	// @vue/component
	const BaseInfo = {
		name: 'ResourceNotificationCardBaseInfo',
		components: {
			ResourceNotification,
			ResourceNotificationTextRow,
			LabelDropdown,
			RichLoc: ui_vue3_components_richLoc.RichLoc
		},
		props: {
			/** @type {NotificationsModel} */
			model: {
				type: Object,
				required: true
			},
			ordinal: {
				type: Number,
				required: true
			},
			senderCanUse: {
				type: Boolean,
				required: true
			}
		},
		computed: {
			...ui_vue3_vuex.mapGetters({
				/** @type {ResourceModel} */
				resource: `${booking_const.Model.ResourceCreationWizard}/getResource`
			}),
			isInfoNotificationOn: {
				get() {
					return this.senderCanUse && this.resource.isInfoNotificationOn;
				},
				set(isInfoNotificationOn) {
					void this.$store.dispatch(`${booking_const.Model.ResourceCreationWizard}/updateResource`, {
						isInfoNotificationOn
					});
				}
			},
			infoNotificationDelay: {
				get() {
					return this.resource.infoNotificationDelay;
				},
				set(infoNotificationDelay) {
					void this.$store.dispatch(`${booking_const.Model.ResourceCreationWizard}/updateResource`, {
						infoNotificationDelay
					});
					this.$refs.card.$forceUpdate();
				}
			},
			locInfoTimeSend() {
				return this.loc('BRCW_NOTIFICATION_CARD_BASE_INFO_HELPER_TEXT_SECOND').replace('#time#', '[delay/]');
			},
			helpDesk() {
				return booking_const.HelpDesk.ResourceNotificationInfo;
			}
		},
		mounted() {
			if (booking_lib_ahaMoments.ahaMoments.shouldShow(booking_const.AhaMoment.MessageTemplate)) {
				setTimeout(() => this.showAhaMoment(), 500);
			}
		},
		methods: {
			async showAhaMoment() {
				if (!this.$refs.card) {
					return;
				}
				const target = this.$refs.card.getChooseTemplateButton();
				if (main_core.Type.isNull(target)) {
					return;
				}
				await booking_lib_ahaMoments.ahaMoments.showGuide({
					id: 'booking-message-template',
					title: this.loc('BOOKING_AHA_MESSAGE_TEMPLATE_TITLE'),
					text: this.loc('BOOKING_AHA_MESSAGE_TEMPLATE_TEXT'),
					article: booking_const.HelpDesk.AhaMessageTemplate,
					target: this.$refs.card.getChooseTemplateButton(),
					targetContainer: this.$root.$el.querySelector('.resource-creation-wizard__wrapper'),
					isPulsarTransparent: true
				});
				booking_lib_ahaMoments.ahaMoments.setShown(booking_const.AhaMoment.MessageTemplate);
			}
		},
		template: `
		<ResourceNotification
			v-model:checked="isInfoNotificationOn"
			:type="model.type"
			:ordinal
			:senderCanUse
			:title="loc('BRCW_NOTIFICATION_CARD_BASE_INFO_TITLE_MSGVER_1')"
			:description="loc('BRCW_NOTIFICATION_CARD_BASE_INFO_HELPER_TEXT_FIRST_MSGVER_2')"
			:helpDesk="helpDesk"
			ref="card"
		>
			<template #client>
				<ResourceNotificationTextRow icon="--clock-2">
					<RichLoc :text="locInfoTimeSend" :placeholder="'[delay/]'">
						<template #delay>
							<LabelDropdown v-model:value="infoNotificationDelay" :items="model.settings.notification.delayValues"/>
						</template>
					</RichLoc>
				</ResourceNotificationTextRow>
			</template>
		</ResourceNotification>
	`
	};

	// @vue/component
	const Confirmation = {
		name: 'ResourceNotificationCardConfirmation',
		components: {
			ResourceNotification,
			ResourceNotificationTextRow,
			LabelDropdown,
			RichLoc: ui_vue3_components_richLoc.RichLoc
		},
		props: {
			/** @type {NotificationsModel} */
			model: {
				type: Object,
				required: true
			},
			ordinal: {
				type: Number,
				required: true
			},
			senderCanUse: {
				type: Boolean,
				required: true
			}
		},
		setup() {
			return {
				HelpDesk: booking_const.HelpDesk,
				CardId: booking_component_cyclePopup.CardId
			};
		},
		computed: {
			...ui_vue3_vuex.mapGetters({
				/** @type {ResourceModel} */
				resource: `${booking_const.Model.ResourceCreationWizard}/getResource`,
				isAiCommunication: `${booking_const.Model.ResourceCreationWizard}/isAiCommunication`
			}),
			isConfirmationNotificationOn: {
				get() {
					return this.senderCanUse && this.resource.isConfirmationNotificationOn;
				},
				set(isConfirmationNotificationOn) {
					void this.$store.dispatch(`${booking_const.Model.ResourceCreationWizard}/updateResource`, {
						isConfirmationNotificationOn
					});
				}
			},
			confirmationNotificationDelay: {
				get() {
					return this.resource.confirmationNotificationDelay;
				},
				set(confirmationNotificationDelay) {
					void this.$store.dispatch(`${booking_const.Model.ResourceCreationWizard}/updateResource`, {
						confirmationNotificationDelay
					});
					this.$refs.card.$forceUpdate();
				}
			},
			confirmationNotificationRepetitions: {
				get() {
					return this.resource.confirmationNotificationRepetitions;
				},
				set(confirmationNotificationRepetitions) {
					void this.$store.dispatch(`${booking_const.Model.ResourceCreationWizard}/updateResource`, {
						confirmationNotificationRepetitions
					});
					this.$refs.card.$forceUpdate();
				}
			},
			confirmationNotificationRepetitionsInterval: {
				get() {
					return this.resource.confirmationNotificationRepetitionsInterval;
				},
				set(confirmationNotificationRepetitionsInterval) {
					void this.$store.dispatch(`${booking_const.Model.ResourceCreationWizard}/updateResource`, {
						confirmationNotificationRepetitionsInterval
					});
					this.$refs.card.$forceUpdate();
				}
			},
			confirmationCounterDelay: {
				get() {
					return this.resource.confirmationCounterDelay;
				},
				set(confirmationCounterDelay) {
					void this.$store.dispatch(`${booking_const.Model.ResourceCreationWizard}/updateResource`, {
						confirmationCounterDelay
					});
					this.$refs.card.$forceUpdate();
				}
			},
			locSendMessageBefore() {
				return this.isAiCommunication ? this.loc('BRCW_NOTIFICATION_CARD_CONFIRMATION_AI_HELPER_TEXT_SECOND').replace('#days_before#', '[delay/]') : this.loc('BRCW_NOTIFICATION_CARD_CONFIRMATION_HELPER_TEXT_SECOND').replace('#days_before#', '[delay/]');
			},
			locRetryMessage() {
				return this.isAiCommunication ? this.loc('BRCW_NOTIFICATION_CARD_CONFIRMATION_AI_HELPER_TEXT_THIRD').replace('#times#', '[repeat/]').replace('#time_delay#', '[repeatInterval/]') : this.loc('BRCW_NOTIFICATION_CARD_CONFIRMATION_HELPER_TEXT_THIRD').replace('#times#', '[repeat/]').replace('#time_delay#', '[repeatInterval/]');
			},
			locManagerRemindTime() {
				return this.loc('BRCW_NOTIFICATION_CARD_CONFIRMATION_MANAGER_REMIND_TIME').replace('#time#', '[delay/]');
			},
			locDescription() {
				return this.isAiCommunication ? this.loc('BRCW_NOTIFICATION_CARD_CONFIRMATION_AI_HELPER_TEXT_FIRST') : this.loc('BRCW_NOTIFICATION_CARD_CONFIRMATION_HELPER_TEXT_FIRST_MSGVER_2');
			}
		},
		template: `
		<ResourceNotification
			v-model:checked="isConfirmationNotificationOn"
			:type="model.type"
			:ordinal
			:senderCanUse
			:title="loc('BRCW_NOTIFICATION_CARD_CONFIRMATION_TITLE_MSGVER_2')"
			:description="locDescription"
			:helpDesk="HelpDesk.ResourceNotificationConfirmation"
			:managerDescription="loc('BRCW_NOTIFICATION_CARD_CONFIRMATION_MANAGER_HELPER')"
			:scrollToCard="CardId.Unconfirmed"
			ref="card"
		>
			<template #client>
				<ResourceNotificationTextRow icon="--clock-2">
					<RichLoc :text="locSendMessageBefore" :placeholder="'[delay/]'">
						<template #delay>
							<LabelDropdown v-model:value="confirmationNotificationDelay" :items="model.settings.notification.delayValues"/>
						</template>
					</RichLoc>
				</ResourceNotificationTextRow>
				<ResourceNotificationTextRow icon="--undo-1">
					<RichLoc :text="locRetryMessage" :placeholder="['[repeat/]', '[repeatInterval/]']">
						<template #repeat>
							<LabelDropdown v-model:value="confirmationNotificationRepetitions" :items="model.settings.notification.repeatValues"/>
						</template>
						<template #repeatInterval>
							<LabelDropdown v-model:value="confirmationNotificationRepetitionsInterval" :items="model.settings.notification.repeatIntervalValues"/>
						</template>
					</RichLoc>
				</ResourceNotificationTextRow>
			</template>
			<template #manager>
				<ResourceNotificationTextRow icon="--clock-2">
					<RichLoc :text="locManagerRemindTime" :placeholder="'[delay/]'">
						<template #delay>
							<LabelDropdown v-model:value="confirmationCounterDelay" :items="model.settings.counter.delayValues"/>
						</template>
					</RichLoc>
				</ResourceNotificationTextRow>
			</template>
		</ResourceNotification>
	`
	};

	// @vue/component
	const Reminder = {
		name: 'ResourceNotificationCardReminder',
		components: {
			ResourceNotification,
			ResourceNotificationTextRow,
			LabelDropdown,
			RichLoc: ui_vue3_components_richLoc.RichLoc
		},
		props: {
			/** @type {NotificationsModel} */
			model: {
				type: Object,
				required: true
			},
			ordinal: {
				type: Number,
				required: true
			},
			senderCanUse: {
				type: Boolean,
				required: true
			}
		},
		computed: {
			...ui_vue3_vuex.mapGetters({
				/** @type {ResourceModel} */
				resource: `${booking_const.Model.ResourceCreationWizard}/getResource`,
				isAiCommunication: `${booking_const.Model.ResourceCreationWizard}/isAiCommunication`
			}),
			isReminderNotificationOn: {
				get() {
					return this.senderCanUse && this.resource.isReminderNotificationOn;
				},
				set(isReminderNotificationOn) {
					void this.$store.dispatch(`${booking_const.Model.ResourceCreationWizard}/updateResource`, {
						isReminderNotificationOn
					});
				}
			},
			reminderNotificationDelay: {
				get() {
					return this.resource.reminderNotificationDelay;
				},
				set(reminderNotificationDelay) {
					void this.$store.dispatch(`${booking_const.Model.ResourceCreationWizard}/updateResource`, {
						reminderNotificationDelay
					});
					this.$refs.card.$forceUpdate();
				}
			},
			locSendReminderTime() {
				return this.isAiCommunication ? this.loc('BRCW_NOTIFICATION_CARD_REMINDER_AI_HELPER_TEXT_SECOND').replace('#time#', '[delay/]') : this.loc('BRCW_NOTIFICATION_CARD_REMINDER_HELPER_TEXT_SECOND').replace('#time#', '[delay/]');
			},
			helpDesk() {
				return booking_const.HelpDesk.ResourceNotificationReminder;
			},
			locDescription() {
				return this.isAiCommunication ? this.loc('BRCW_NOTIFICATION_CARD_REMINDER_AI_HELPER_TEXT_FIRST') : this.loc('BRCW_NOTIFICATION_CARD_REMINDER_HELPER_TEXT_FIRST_MSGVER_1');
			}
		},
		template: `
		<ResourceNotification
			v-model:checked="isReminderNotificationOn"
			:type="model.type"
			:ordinal
			:senderCanUse
			:title="loc('BRCW_NOTIFICATION_CARD_REMINDER_TITLE')"
			:description="locDescription"
			:helpDesk="helpDesk"
			ref="card"
		>
			<template #client>
				<ResourceNotificationTextRow icon="--clock-2">
					<RichLoc :text="locSendReminderTime" :placeholder="'[delay/]'">
						<template #delay>
							<LabelDropdown
								v-model:value="reminderNotificationDelay"
								:items="model.settings.notification.delayValues"
							/>
						</template>
					</RichLoc>
				</ResourceNotificationTextRow>
			</template>
		</ResourceNotification>
	`
	};

	// @vue/component
	const Feedback = {
		name: 'ResourceNotificationCardFeedback',
		components: {
			ResourceNotification,
			ResourceNotificationTextRow,
			LabelDropdown,
			RichLoc: ui_vue3_components_richLoc.RichLoc
		},
		props: {
			/** @type {NotificationsModel} */
			model: {
				type: Object,
				required: true
			},
			ordinal: {
				type: Number,
				required: true
			},
			senderCanUse: {
				type: Boolean,
				required: true
			}
		},
		data() {
			return {
				labelValue: this.model.settings.notification.delayValues[0].value
			};
		},
		computed: {
			...ui_vue3_vuex.mapGetters({
				/** @type {ResourceModel} */
				resource: `${booking_const.Model.ResourceCreationWizard}/getResource`
			}),
			isFeedbackNotificationOn: {
				get() {
					return false;
				},
				set(isFeedbackNotificationOn) {
					void this.$store.dispatch(`${booking_const.Model.ResourceCreationWizard}/updateResource`, {
						isFeedbackNotificationOn
					});
				}
			},
			locSendFeedbackTime() {
				return this.loc('BRCW_NOTIFICATION_CARD_FEEDBACK_HELPER_TEXT_SECOND').replace('#time#', '[delay/]');
			},
			helpDesk() {
				return booking_const.HelpDesk.ResourceNotificationFeedback;
			}
		},
		template: `
		<ResourceNotification
			v-model:checked="isFeedbackNotificationOn"
			:type="model.type"
			:ordinal
			:senderCanUse
			:title="loc('BRCW_NOTIFICATION_CARD_FEEDBACK_TITLE')"
			:description="loc('BRCW_NOTIFICATION_CARD_FEEDBACK_HELPER_TEXT_FIRST_MSGVER_2')"
			:helpDesk="helpDesk"
			:disabled="true"
		>
			<template #client>
				<ResourceNotificationTextRow icon="--clock-2">
					<RichLoc :text="locSendFeedbackTime" :placeholder="'[delay/]'">
						<template #delay>
							<LabelDropdown v-model:value="labelValue" :items="model.settings.notification.delayValues"/>
						</template>
					</RichLoc>
				</ResourceNotificationTextRow>
			</template>
		</ResourceNotification>
	`
	};

	// @vue/component
	const Late = {
		name: 'ResourceNotificationCardLate',
		components: {
			ResourceNotification,
			ResourceNotificationTextRow,
			LabelDropdown,
			RichLoc: ui_vue3_components_richLoc.RichLoc
		},
		props: {
			/** @type {NotificationsModel} */
			model: {
				type: Object,
				required: true
			},
			ordinal: {
				type: Number,
				required: true
			},
			senderCanUse: {
				type: Boolean,
				required: true
			}
		},
		setup() {
			return {
				HelpDesk: booking_const.HelpDesk,
				CardId: booking_component_cyclePopup.CardId
			};
		},
		computed: {
			...ui_vue3_vuex.mapGetters({
				/** @type {ResourceModel} */
				resource: `${booking_const.Model.ResourceCreationWizard}/getResource`,
				isAiCommunication: `${booking_const.Model.ResourceCreationWizard}/isAiCommunication`
			}),
			isDelayedNotificationOn: {
				get() {
					return this.senderCanUse && this.resource.isDelayedNotificationOn;
				},
				set(isDelayedNotificationOn) {
					void this.$store.dispatch(`${booking_const.Model.ResourceCreationWizard}/updateResource`, {
						isDelayedNotificationOn
					});
				}
			},
			delayedNotificationDelay: {
				get() {
					return this.resource.delayedNotificationDelay;
				},
				set(delayedNotificationDelay) {
					void this.$store.dispatch(`${booking_const.Model.ResourceCreationWizard}/updateResource`, {
						delayedNotificationDelay
					});
					this.$refs.card.$forceUpdate();
				}
			},
			delayedCounterDelay: {
				get() {
					return this.resource.delayedCounterDelay;
				},
				set(delayedCounterDelay) {
					void this.$store.dispatch(`${booking_const.Model.ResourceCreationWizard}/updateResource`, {
						delayedCounterDelay
					});
					this.$refs.card.$forceUpdate();
				}
			},
			locSendMessageAfter() {
				return this.isAiCommunication ? this.loc('BRCW_NOTIFICATION_CARD_LATE_AI_HELPER_TEXT_SECOND').replace('#time#', '[delay/]') : this.loc('BRCW_NOTIFICATION_CARD_LATE_HELPER_TEXT_SECOND_MSGVER_1').replace('#time#', '[delay/]');
			},
			locNotifyManagerIn() {
				return this.loc('BRCW_NOTIFICATION_CARD_LATE_MANAGER_NOTIFY_IN').replace('#time#', '[delay/]');
			},
			locDescription() {
				return this.isAiCommunication ? this.loc('BRCW_NOTIFICATION_CARD_LATE_AI_HELPER_TEXT_FIRST') : this.loc('BRCW_NOTIFICATION_CARD_LATE_HELPER_TEXT_FIRST_MSGVER_2');
			}
		},
		template: `
		<ResourceNotification
			v-model:checked="isDelayedNotificationOn"
			:type="model.type"
			:ordinal
			:senderCanUse
			:title="loc('BRCW_NOTIFICATION_CARD_LATE_TITLE_MSGVER_1')"
			:description="locDescription"
			:helpDesk="HelpDesk.ResourceNotificationLate"
			:managerDescription="loc('BRCW_NOTIFICATION_CARD_LATE_MANAGER_HELPER')"
			:scrollToCard="CardId.Late"
			ref="card"
		>
			<template #client>
				<ResourceNotificationTextRow icon="--clock-2">
					<RichLoc :text="locSendMessageAfter" :placeholder="'[delay/]'">
						<template #delay>
							<LabelDropdown v-model:value="delayedNotificationDelay" :items="model.settings.notification.delayValues"/>
						</template>
					</RichLoc>
				</ResourceNotificationTextRow>
			</template>
			<template #manager>
				<ResourceNotificationTextRow icon="--clock-2">
					<RichLoc :text="locNotifyManagerIn" :placeholder="'[delay/]'">
						<template #delay>
							<LabelDropdown v-model:value="delayedCounterDelay" :items="model.settings.counter.delayValues"/>
						</template>
					</RichLoc>
				</ResourceNotificationTextRow>
			</template>
		</ResourceNotification>
	`
	};

	// @vue/component
	const Cancellation = {
		name: 'ResourceNotificationCardCancellation',
		components: {
			ResourceNotification,
			ResourceNotificationTextRow,
			LabelDropdown,
			RichLoc: ui_vue3_components_richLoc.RichLoc
		},
		props: {
			/** @type {NotificationsModel} */
			model: {
				type: Object,
				required: true
			},
			ordinal: {
				type: Number,
				required: true
			},
			senderCanUse: {
				type: Boolean,
				required: true
			}
		},
		computed: {
			...ui_vue3_vuex.mapGetters({
				/** @type {ResourceModel} */
				resource: `${booking_const.Model.ResourceCreationWizard}/getResource`,
				isAiCommunication: `${booking_const.Model.ResourceCreationWizard}/isAiCommunication`
			}),
			isCancellationNotificationOn: {
				get() {
					return this.senderCanUse && this.resource.isCancellationNotificationOn;
				},
				set(isCancellationNotificationOn) {
					void this.$store.dispatch(`${booking_const.Model.ResourceCreationWizard}/updateResource`, {
						isCancellationNotificationOn
					});
				}
			},
			cancellationNotificationDelay: {
				get() {
					return this.resource.cancellationNotificationDelay;
				},
				set(cancellationNotificationDelay) {
					void this.$store.dispatch(`${booking_const.Model.ResourceCreationWizard}/updateResource`, {
						cancellationNotificationDelay
					});
					this.$refs.card.$forceUpdate();
				}
			},
			locSendCancellationTime() {
				return this.isAiCommunication ? this.loc('BRCW_NOTIFICATION_CARD_CANCELLATION_AI_HELPER_TEXT_SECOND').replace('#time#', '[delay/]') : this.loc('BRCW_NOTIFICATION_CARD_CANCELLATION_HELPER_TEXT_SECOND').replace('#time#', '[delay/]');
			},
			helpDesk() {
				return booking_const.HelpDesk.ResourceNotificationCancellation;
			},
			locDescription() {
				return this.isAiCommunication ? this.loc('BRCW_NOTIFICATION_CARD_CANCELLATION_AI_HELPER_TEXT_FIRST') : this.loc('BRCW_NOTIFICATION_CARD_CANCELLATION_HELPER_TEXT_FIRST');
			}
		},
		template: `
		<ResourceNotification
			v-model:checked="isCancellationNotificationOn"
			:type="model.type"
			:ordinal
			:senderCanUse
			:title="loc('BRCW_NOTIFICATION_CARD_CANCELLATION_TITLE')"
			:description="locDescription"
			:helpDesk="helpDesk"
			ref="card"
		>
			<template #client>
				<ResourceNotificationTextRow icon="--clock-2">
					<RichLoc :text="locSendCancellationTime" :placeholder="'[delay/]'">
						<template #delay>
							<LabelDropdown
								v-model:value="cancellationNotificationDelay"
								:items="model.settings.notification.delayValues"
							/>
						</template>
					</RichLoc>
				</ResourceNotificationTextRow>
			</template>
		</ResourceNotification>
	`
	};

	const {
		mapGetters: mapResourceGetters
	} = ui_vue3_vuex.createNamespacedHelpers('resource-creation-wizard');

	// @vue/component
	const TariffInfo = {
		name: 'TariffInfo',
		components: {
			UiResourceWizardItem: booking_component_uiResourceWizardItem.UiResourceWizardItem,
			UiAlerts: booking_component_uiAlerts.UiAlerts
		},
		setup() {
			return {
				AlertColor: booking_component_uiAlerts.AlertColor,
				AlertIcon: booking_component_uiAlerts.AlertIcon,
				AlertSize: booking_component_uiAlerts.AlertSize,
				Outline: ui_iconSet_api_core.Outline
			};
		},
		computed: {
			...mapResourceGetters({
				showLicenseWarning: 'showLicenseWarning'
			})
		},
		template: `
		<UiResourceWizardItem
			:title="loc('BRCW_NOTIFICATION_CARD_TARIFF_INFO_TITLE')"
			:iconType="Outline.NOTIFICATION"
			:description="loc('BRCW_NOTIFICATION_CARD_TARIFF_INFO_DESCRIPTION')"
			helpDeskType="TariffInfo"
		>
			<UiAlerts
				v-if="showLicenseWarning"
				:text="loc('BRCW_NOTIFICATION_CARD_TARIFF_INFO_ALERT')"
				:color="AlertColor.WARNING"
				:icon="AlertIcon.DANGER"
				:size="AlertSize.XS"
			/>
		</UiResourceWizardItem>
	`
	};

	// @vue/component
	const IconBlock = {
		name: 'IconBlock',
		components: {
			Icon: ui_iconSet_api_core.BIcon
		},
		props: {
			senderCode: {
				type: String,
				required: true
			},
			isActive: {
				type: Boolean,
				required: true
			}
		},
		setup() {
			return {
				Communication: booking_const.Communication,
				Outline: ui_iconSet_api_core.Outline
			};
		},
		computed: {
			iconColor() {
				return this.isActive ? 'var(--ui-color-accent-main-primary)' : 'var(--ui-color-base-4)';
			}
		},
		template: `
		<div v-if="senderCode ===  Communication.AiCall"
			class="resource-notification-card-communication-item-icon --ai_call"
		>
		</div>
		<div v-else class="resource-notification-card-communication-item-icon --bitrix" >
			<Icon
				:name="Outline.CHATS"
				:color="iconColor"
			/>
		</div>
	`
	};

	// @vue/component
	const MethodsCommunication = {
		name: 'MethodsCommunication',
		components: {
			UiResourceWizardItem: booking_component_uiResourceWizardItem.UiResourceWizardItem,
			Icon: ui_iconSet_api_core.BIcon,
			IconBlock
		},
		props: {
			senders: {
				type: Array,
				required: true
			}
		},
		setup() {
			return {
				Outline: ui_iconSet_api_core.Outline,
				Communication: booking_const.Communication
			};
		},
		computed: {
			...ui_vue3_vuex.mapGetters({
				resource: `${booking_const.Model.ResourceCreationWizard}/getResource`
			})
		},
		methods: {
			selectSender(code) {
				void this.$store.dispatch(`${booking_const.Model.ResourceCreationWizard}/updateResource`, {
					senderCode: code
				});
			},
			getTitle(code) {
				return code === booking_const.Communication.AiCall ? this.loc('BRCW_METHODS_COMMUNICATION_AI_TITLE') : this.loc('BRCW_METHODS_COMMUNICATION_TEXT_CHANNEL_TITLE');
			},
			getDescription(code) {
				return code === booking_const.Communication.AiCall ? this.loc('BRCW_METHODS_COMMUNICATION_AI_DESCRIPTION') : this.loc('BRCW_METHODS_COMMUNICATION_TEXT_CHANNEL_DESCRIPTION');
			}
		},
		template: `
		<UiResourceWizardItem
			:title="loc('BRCW_METHODS_COMMUNICATION_TITLE')"
			:iconType="Outline.SPEAKER"
			:description="loc('BRCW_METHODS_COMMUNICATION_DESCRIPTION')"
		>
			<div class="resource-notification-card-communication-box" >
				<div
					v-for="sender in senders"
					:key="sender.code"
					class="resource-notification-card-communication-item"
					:class="{ '--active': sender.code === resource.senderCode, '--ai-call': sender.code === Communication.AiCall }"
					:data-testid="'booking-resource-wizard-communication-item-' + sender.code"
					@click="selectSender(sender.code)"
				>
					<IconBlock
						:senderCode="sender.code"
						:isActive="sender.code === resource.senderCode"
					/>
					<div class="resource-notification-card-communication-item-content">
						<div class="resource-notification-card-communication-item-title">
							{{ getTitle(sender.code) }}
						</div>
						<div class="resource-notification-card-communication-item-description">
							{{ getDescription(sender.code) }}
						</div>
					</div>
				</div>
			</div>
		</UiResourceWizardItem>
	`
	};

	// @vue/component
	const AiSettings = {
		name: 'AiSettings',
		components: {
			UiResourceWizardItem: booking_component_uiResourceWizardItem.UiResourceWizardItem,
			UiButton: ui_vue3_components_button.Button
		},
		setup() {
			return {
				ButtonSize: ui_vue3_components_button.ButtonSize,
				ButtonColor: ui_vue3_components_button.ButtonColor,
				Outline: ui_iconSet_api_core.Outline
			};
		},
		data() {
			return {
				isLoading: false
			};
		},
		methods: {
			async launchAiAgent() {
				this.isLoading = true;
				try {
					const {
						errors
					} = await booking_feature_aiAgentLauncher.aiAgentLauncherFeature.launch();
					const isAccessDenied = errors.some(error => error.code === booking_feature_aiAgentLauncher.AiAgentErrorCode.START_ACCESS_DENIED);
					if (isAccessDenied) {
						ui_notificationManager.Notifier.notify({
							id: main_core.Text.getRandom(),
							text: this.loc('BRCW_METHODS_COMMUNICATION_AI_SETTINGS_ACCESS_DENIED')
						});
					}
				} finally {
					this.isLoading = false;
				}
			}
		},
		template: `
		<UiResourceWizardItem
			:title="loc('BRCW_METHODS_COMMUNICATION_AI_SETTINGS_TITLE')"
			:iconType="Outline.BITRIX_GPT"
		>
			<div class="resource-notification-card-ai-settings-card" data-testid="resource-wizard-ai-settings-card" >
				<div class="resource-notification-card-ai-settings-card-title">
					{{ loc('BRCW_METHODS_COMMUNICATION_AI_SETTINGS_SUBTITLE') }}
				</div>
				<div class="resource-notification-card-ai-settings-card-description">
					{{ loc('BRCW_METHODS_COMMUNICATION_AI_SETTINGS_DESCRIPTION') }}
				</div>
				<UiButton
					:text="loc('BRCW_METHODS_COMMUNICATION_AI_SETTINGS_BTN')"
					:size="ButtonSize.SMALL"
					:color="ButtonColor.PRIMARY"
					:loading="isLoading"
					:dataset="{ testid: 'resource-wizard-ai-settings-launch-btn' }"
					@click="launchAiAgent"
				/>
			</div>
		</UiResourceWizardItem>
	`
	};

	// @vue/component
	const ResourceNotificationCard = {
		name: 'ResourceNotificationCard',
		components: {
			TariffInfo,
			MethodsCommunication,
			AiSettings
		},
		computed: {
			...ui_vue3_vuex.mapGetters({
				notifications: `${booking_const.Model.Notifications}/get`,
				dictionary: `${booking_const.Model.Dictionary}/getNotifications`,
				senders: `${booking_const.Model.Notifications}/getSenders`,
				resource: `${booking_const.Model.ResourceCreationWizard}/getResource`,
				isAiCommunication: `${booking_const.Model.ResourceCreationWizard}/isAiCommunication`
			}),
			availableSenders() {
				return this.senders.filter(s => s.code !== booking_const.Communication.AiCall || s.canUse || s.code === this.resource.senderCode);
			},
			needShowSenderSelector() {
				return this.availableSenders.length > 1;
			},
			activeSender() {
				return this.senders.find(s => s.code === this.resource.senderCode) ?? this.senders[0] ?? null;
			},
			activeSenderCanUse() {
				return this.activeSender?.canUse ?? false;
			},
			supportedNotificationTypes() {
				if (!this.activeSender?.notifications) {
					return [];
				}
				return Object.values(this.activeSender.notifications).map(n => n.value);
			},
			notificationViews() {
				return this.notifications.filter(model => this.supportedNotificationTypes.includes(model.type)).map((model, index) => {
					const ordinal = index + 1;
					return {
						[this.dictionary.Info.value]: {
							view: BaseInfo,
							model,
							ordinal
						},
						[this.dictionary.Confirmation.value]: {
							view: Confirmation,
							model,
							ordinal
						},
						[this.dictionary.Reminder.value]: {
							view: Reminder,
							model,
							ordinal
						},
						[this.dictionary.Delayed.value]: {
							view: Late,
							model,
							ordinal
						},
						[this.dictionary.Feedback.value]: {
							view: Feedback,
							model,
							ordinal
						},
						[this.dictionary.Cancellation.value]: {
							view: Cancellation,
							model,
							ordinal
						}
					}[model.type] ?? {};
				});
			}
		},
		template: `
		<div class="resource-notification-card">
			<TariffInfo/>
			<template v-if="needShowSenderSelector" >
				<MethodsCommunication :senders="availableSenders"/>
				<template v-if="isAiCommunication">
					<AiSettings/>
				</template>
			</template>
			<slot v-for="notification of notificationViews" :key="notification.view">
				<component
					:is="notification.view"
					:model="notification.model"
					:ordinal="notification.ordinal"
					:senderCanUse="activeSenderCanUse"
					:data-id="'brcw-resource-notification-view-' + notification.view"
				/>
			</slot>
		</div>
	`
	};

	const App = {
		name: 'ResourceCreationWizardApp',
		components: {
			ResourceCreationWizardLayout,
			ResourceCreationWizardHeader,
			ResourceCreationWizardFooter,
			ResourceCategoryCard,
			ResourceSettingsCard,
			ResourceNotificationCard
		},
		data() {
			return {
				init: true
			};
		},
		computed: {
			...ui_vue3_vuex.mapState({
				step: state => state['resource-creation-wizard'].step,
				fetching: state => state['resource-creation-wizard'].fetching
			}),
			...ui_vue3_vuex.mapGetters('resource-creation-wizard', ['invalidCurrentCard']),
			currentView() {
				const step = this.step || 1;
				switch (step) {
					case 2:
						return 'ResourceSettingsCard';
					case 3:
						return 'ResourceNotificationCard';
					default:
						return 'ResourceCategoryCard';
				}
			}
		},
		async beforeMount() {
			await this.initApp();
		},
		methods: {
			...ui_vue3_vuex.mapActions('resource-creation-wizard', ['initState']),
			...ui_vue3_vuex.mapMutations('resource-creation-wizard', ['prevStep', 'updateFetching']),
			async initApp() {
				await this.initState();
				await this.loadWizardData();
				this.init = false;
			},
			async loadWizardData() {
				try {
					this.updateFetching(true);
					await booking_feature_resourceCreationWizard.resourceCreationWizardFeature.fetchData();
				} catch (error) {
					console.error('Loading wizard data error', error);
				} finally {
					this.updateFetching(false);
				}
			}
		},
		template: `
		<div id="booking-resource-creation-wizard" class="booking-resource-creation-wizard">
			<ResourceCreationWizardLayout :loading="fetching" :step>
				<template #header>
					<ResourceCreationWizardHeader/>
				</template>
				<template v-if="!init">
					<component :is="currentView"/>
				</template>
				<template #footer>
					<ResourceCreationWizardFooter :step/>
				</template>
			</ResourceCreationWizardLayout>
		</div>
	`
	};

	class ResourceCreationWizard {
		static #width = 600;
		#application = null;
		#createdResourceId = null;
		static makeName(resourceId = 'new') {
			return `booking:resource-creation-wizard:${resourceId || 'new'}`;
		}
		static #makeTitle(mode, resourceId) {
			if (mode === booking_model_resourceCreationWizard.WizardMode.Copy) {
				return main_core.Loc.getMessage('BRCW_TITLE_COPY');
			}
			if (mode !== booking_model_resourceCreationWizard.WizardMode.Edit) {
				return main_core.Loc.getMessage('BRCW_TITLE');
			}
			const resource = booking_core.Core.getStore()?.getters[`${booking_const.Model.Resources}/getById`]?.(resourceId);
			return main_core.Type.isStringFilled(resource?.name) ? resource.name : null;
		}
		#mountContent(container) {
			const application = ui_vue3.BitrixVue.createApp(App, booking_core.Core.getParams());
			application.mixin(booking_component_mixin_locMixin.locMixin);
			// @chef-ignore Vue3 plugin API, not browser .use()
			application.use(booking_core.Core.getStore());
			application.mount(container);
			this.#application = application;
		}
		async #initCore(variables) {
			try {
				await booking_core.Core.init();
				await booking_core.Core.addDynamicModule(booking_model_resourceCreationWizard.ResourceCreationWizardModel.create().setVariables(variables));
			} catch (error) {
				console.error('Init Resource creation wizard error', error);
			}
		}
		#makeContainer() {
			return main_core.Tag.render`
			<div id="booking-resource-creation-wizard-app" class="booking-resource-creation-wizard-app"></div>
		`;
		}
		open({
			mode = booking_model_resourceCreationWizard.WizardMode.Create,
			resourceId = null,
			sourceResourceId = null
		} = {}) {
			booking_lib_sidePanelInstance.SidePanelInstance.open(ResourceCreationWizard.makeName(resourceId), {
				width: ResourceCreationWizard.#width,
				title: ResourceCreationWizard.#makeTitle(mode, resourceId),
				cacheable: false,
				events: {
					onClose: this.closeSidePanel.bind(this),
					onCloseComplete: this.#announceCreatedResource.bind(this)
				},
				contentCallback: async () => {
					await this.#initCore({
						mode,
						resourceId,
						sourceResourceId
					});
					this.subscribe();
					const container = this.#makeContainer();
					this.#mountContent(container);
					return container;
				}
			});
		}
		async closeSidePanel() {
			this.unsubscribe();
			this.#application.unmount();
			this.#application = null;
			await booking_core.Core.removeDynamicModule(booking_const.Model.ResourceCreationWizard);
		}
		subscribe() {
			main_core.Event.EventEmitter.subscribe(booking_const.EventName.CloseWizard, this.close);
		}
		unsubscribe() {
			main_core.Event.EventEmitter.unsubscribe(booking_const.EventName.CloseWizard, this.close);
		}
		close = event => {
			this.#createdResourceId = event?.getData?.()?.createdResourceId ?? null;
			booking_lib_sidePanelInstance.SidePanelInstance.close();
		};
		#announceCreatedResource() {
			if (this.#createdResourceId === null) {
				return;
			}
			const id = this.#createdResourceId;
			this.#createdResourceId = null;
			main_core.Event.EventEmitter.emit(booking_const.EventName.ResourceCreated, {
				id
			});
		}
	}

	exports.ResourceCreationWizard = ResourceCreationWizard;

})(this.BX.Booking = this.BX.Booking || {}, BX, BX.Vue3, BX.Booking, BX.Booking.Const, BX.Booking.Component.Mixin, BX.Booking.Model, BX.Booking.Lib, BX.Vue3.Vuex, BX.Booking.Feature, BX, BX.Booking.Component, BX.UI.NotificationManager, BX.Crm.MessageSender, BX.Booking.Feature, BX.Booking.Feature, BX.Booking.Lib, BX.Booking.Component, BX.UI.IconSet, window, BX, window, BX.UI, BX.Booking.Lib, BX.UI.IconSet, BX.UI.Uploader, BX.UI.Vue3.Components, BX.UI.Notification, BX.Booking.Component, BX.UI.EntitySelector, BX.Booking.Lib, window, BX.Booking.Component, BX.Booking.Feature, BX.Booking.Component, BX.Booking.Lib, BX.Booking.Feature, BX.UI, BX.Vue3.Directives, BX.Booking.Lib, BX.Main, BX.Main, BX.Booking.Component, BX.Booking.Lib, BX.UI.Vue3.Components, window, BX.UI, BX.Booking.Component, BX.Booking.Component, BX.Booking.Component, BX.Vue3.Components, BX.Booking.Feature);
//# sourceMappingURL=resource-creation-wizard.bundle.js.map

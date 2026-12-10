/* eslint-disable */
this.BX = this.BX || {};
this.BX.Disk = this.BX.Disk || {};
(function (exports, main_core, main_popup, ui_vue3, ui_vue3_components_button, ui_system_alert_vue, ui_system_alert, ui_iconSet_api_core, ui_entitySelector) {
	'use strict';

	const CompactChatCreationAvailability = {
		available: 'available',
		unavailable: 'unavailable',
		unknown: 'unknown'
	};
	const CompactChatCreationErrorCode = {
		unavailable: 'unavailable',
		busy: 'busy'
	};
	class CompactChatCreationError extends Error {
		code;
		constructor(code) {
			super(`Compact chat creation is ${code}`);
			this.name = 'CompactChatCreationError';
			this.code = code;
		}
	}

	function mapAddChatResponse(data) {
		if (!main_core.Type.isPlainObject(data)) {
			return null;
		}
		const chatId = toPositiveInteger(data.chatId);
		if (chatId === null) {
			return null;
		}
		const dialogId = `chat${chatId}`;
		if (Object.hasOwn(data, 'dialogId') && data.dialogId !== dialogId) {
			return null;
		}
		return {
			dialogId,
			chatId
		};
	}
	function mapConfigToCreatePermission(config) {
		const preloaded = field(config, 'preloadedEntities');
		const currentUserId = field(field(preloaded, 'legacyCurrentUser'), 'id');
		const users = field(preloaded, 'users');
		if (!isPositiveInteger(currentUserId) || !(main_core.Type.isArray(users) || main_core.Type.isPlainObject(users))) {
			return null;
		}
		const currentUser = Object.values(users).find(user => field(user, 'id') === currentUserId);
		const userType = field(currentUser, 'type');
		if (!main_core.Type.isStringFilled(userType)) {
			return null;
		}
		const byUserType = field(field(config, 'permissions'), 'byUserType');
		if (!main_core.Type.isPlainObject(byUserType) || !Object.hasOwn(byUserType, userType)) {
			return null;
		}
		const createChat = field(byUserType[userType], 'createChat');
		return main_core.Type.isBoolean(createChat) ? createChat : null;
	}
	function field(value, name) {
		return main_core.Type.isPlainObject(value) && Object.hasOwn(value, name) ? value[name] : undefined;
	}
	function isPositiveInteger(value) {
		return Number.isSafeInteger(value) && value > 0;
	}
	function toPositiveInteger(value) {
		if (isPositiveInteger(value)) {
			return value;
		}
		if (main_core.Type.isString(value) && /^[1-9]\d*$/.test(value) && isPositiveInteger(Number(value))) {
			return Number(value);
		}
		return null;
	}

	const MessengerErrorReason = {
		accessDenied: 'accessDenied',
		failed: 'failed',
		unknownOutcome: 'unknownOutcome'
	};
	class MessengerServiceError extends Error {
		reason;
		constructor(reason) {
			super(`Chat was not created: ${reason}`);
			this.name = 'MessengerServiceError';
			this.reason = reason;
		}
	}
	async function loadV2Enabled() {
		const exports = await loadImPublic();
		if (exports === null) {
			return null;
		}
		const messenger = exports.Messenger;
		if (main_core.Type.isNil(messenger)) {
			return false;
		}
		return main_core.Type.isBoolean(messenger.v2enabled) ? messenger.v2enabled : null;
	}
	async function addChat(fields) {
		const response = await requestAddChat({
			fields: {
				type: 'CHAT',
				title: fields.title,
				users: fields.users
			}
		});
		const chat = mapAddChatResponse(main_core.Type.isPlainObject(response) ? response.data : null);
		if (chat === null) {
			throw new MessengerServiceError(MessengerErrorReason.unknownOutcome);
		}
		return chat;
	}
	async function fetchCreateChatPermission() {
		const data = {
			deviceType: 'browser'
		};
		try {
			const response = await main_core.ajax.runAction('im.v2.Application.config', {
				data
			});
			return mapConfigToCreatePermission(main_core.Type.isPlainObject(response) ? response.data : null);
		} catch {
			return null;
		}
	}
	async function loadImPublic() {
		try {
			return await main_core.Runtime.loadExtension('im.public');
		} catch {
			return null;
		}
	}
	async function requestAddChat(data) {
		try {
			return await main_core.ajax.runAction('im.v2.Chat.add', {
				data
			});
		} catch (rejection) {
			throw new MessengerServiceError(reasonOfRejection(rejection));
		}
	}
	function reasonOfRejection(rejection) {
		const errors = main_core.Type.isPlainObject(rejection) && main_core.Type.isArrayFilled(rejection.errors) ? rejection.errors : [];
		const codes = errors.map(error => main_core.Type.isPlainObject(error) ? error.code : null);
		if (codes.length === 0 || codes.includes('NETWORK_ERROR')) {
			return MessengerErrorReason.unknownOutcome;
		}
		return codes.includes('ACCESS_DENIED') ? MessengerErrorReason.accessDenied : MessengerErrorReason.failed;
	}

	async function isChatCreationEnabled() {
		return (await loadV2Enabled()) === true;
	}
	async function createChat(draft, provider = null) {
		const title = draft.title.trim();
		if (!main_core.Type.isStringFilled(title)) {
			throw new MessengerServiceError(MessengerErrorReason.failed);
		}
		const users = [...new Set(draft.userIds)].filter(id => Number.isSafeInteger(id) && id > 0);
		if (!main_core.Type.isFunction(provider)) {
			return addChat({
				title,
				users
			});
		}
		const chat = await provider({
			title,
			userIds: users
		});
		if (!isCreatedChat(chat)) {
			throw new MessengerServiceError(MessengerErrorReason.unknownOutcome);
		}
		return {
			dialogId: chat.dialogId,
			chatId: chat.chatId
		};
	}
	function isCreatedChat(chat) {
		if (!main_core.Type.isPlainObject(chat)) {
			return false;
		}
		const chatId = chat.chatId;
		return Number.isSafeInteger(chatId) && chatId > 0 && chat.dialogId === `chat${chatId}`;
	}
	function isAccessDenied(error) {
		return error instanceof MessengerServiceError && error.reason === MessengerErrorReason.accessDenied;
	}

	const TestId = {
		dialog: 'disk-compact-chat-creation-dialog',
		title: 'disk-compact-chat-creation-title',
		members: 'disk-compact-chat-creation-members',
		create: 'disk-compact-chat-creation-create',
		cancel: 'disk-compact-chat-creation-cancel',
		close: 'disk-compact-chat-creation-close',
		error: 'disk-compact-chat-creation-error'
	};
	const USER_ENTITY = 'user';
	const DiskCompactChatCreationApp = ui_vue3.defineComponent({
		name: 'DiskCompactChatCreationApp',
		components: {
			UiButton: ui_vue3_components_button.Button,
			Alert: ui_system_alert_vue.Alert
		},
		props: {
			view: {
				type: Object,
				required: true
			},
			currentUserId: {
				type: Number,
				required: true
			},
			onSubmit: {
				type: Function,
				required: true
			},
			onDismiss: {
				type: Function,
				required: true
			}
		},
		expose: ['focusTitle', 'isInOpenSelector'],
		setup() {
			return {
				TestId,
				AirButtonStyle: ui_vue3_components_button.AirButtonStyle,
				ButtonSize: ui_vue3_components_button.ButtonSize,
				AlertDesign: ui_system_alert.AlertDesign,
				Outline: ui_iconSet_api_core.Outline,
				memberSelectorChatType: USER_ENTITY
			};
		},
		data() {
			return {
				title: '',
				userIds: []
			};
		},
		computed: {
			currentUser() {
				return this.currentUserId > 0 ? [[USER_ENTITY, this.currentUserId]] : [];
			},
			hasTitle() {
				return this.title.trim() !== '';
			},
			canSubmit() {
				return this.hasTitle && this.userIds.length > 0 && !this.view.creationBlocked;
			},
			errorText() {
				if (this.view.error === null) {
					return '';
				}
				if (this.view.error === 'partial') {
					return this.loc('DISK_COMPACT_CHAT_CREATION_ERROR_PARTIAL');
				}
				return this.view.error === 'accessDenied' ? this.loc('DISK_COMPACT_CHAT_CREATION_ERROR_ACCESS_DENIED') : this.loc('DISK_COMPACT_CHAT_CREATION_ERROR_COMMON');
			}
		},
		watch: {
			'view.submitting': function (submitting) {
				const titleInput = this.titleInput();
				if (titleInput) {
					titleInput.readOnly = submitting;
				}
				const tagSelector = this.membersDialog()?.getTagSelector();
				if (submitting) {
					tagSelector?.lock();
				} else {
					tagSelector?.unlock();
				}
			}
		},
		mounted() {
			const titleInput = this.titleInput();
			titleInput?.setAttribute('data-testid', TestId.title);
			titleInput?.setAttribute('data-autofocus', '');
			titleInput?.setAttribute('aria-label', this.loc('DISK_COMPACT_CHAT_CREATION_NAME_PLACEHOLDER'));
			this.$el.querySelector(`[data-testid="${TestId.close}"]`)?.setAttribute('aria-label', this.loc('DISK_COMPACT_CHAT_CREATION_CLOSE_ARIA'));
		},
		methods: {
			loc(code) {
				return main_core.Loc.getMessage(code) ?? '';
			},
			titleInput() {
				return this.$refs.titleField.querySelector('input');
			},
			focusTitle() {
				this.titleInput()?.focus();
			},
			membersDialog() {
				const members = this.$refs.members;
				if (!members) {
					return null;
				}
				return ui_entitySelector.Dialog.getInstances().find(dialog => {
					const tagSelector = dialog.getTagSelector();
					return tagSelector !== null && members.contains(tagSelector.getOuterContainer());
				}) ?? null;
			},
			isInOpenSelector(target) {
				const members = this.$refs.members;
				const dialog = this.membersDialog();
				return dialog?.isOpen() === true && target instanceof Node && (members.contains(target) || dialog.getContainer().contains(target));
			},
			handleMembersChange(members) {
				this.userIds = members.filter(([entityId]) => entityId === USER_ENTITY).map(([, id]) => Number(id)).filter(id => id !== this.currentUserId);
			},
			handleEnter(event) {
				if (event.isComposing || event.keyCode === 229) {
					return;
				}
				this.handleSubmit();
			},
			handleSubmit() {
				if (this.view.submitting || !this.canSubmit) {
					return;
				}
				this.onSubmit({
					title: this.title,
					userIds: [...this.userIds]
				});
			}
		},
		template: `
		<div
			class="disk-compact-chat-creation"
			:data-testid="TestId.dialog"
		>
			<div ref="titleField" class="disk-compact-chat-creation__title" @keydown.enter="handleEnter">
				<TitleInput v-model="title" :placeholder="loc('DISK_COMPACT_CHAT_CREATION_NAME_PLACEHOLDER')"/>
			</div>
			<div
				ref="members"
				class="disk-compact-chat-creation__members"
				role="group"
				:aria-label="loc('DISK_COMPACT_CHAT_CREATION_USERS_LABEL')"
				:data-testid="TestId.members"
			>
				<ChatMembersSelector
					:chatType="memberSelectorChatType"
					:chatMembers="currentUser"
					:undeselectedItems="currentUser"
					@membersChange="handleMembersChange"
				/>
			</div>
			<Alert
				v-if="errorText"
				:design="AlertDesign.tintedAlert"
				role="alert"
				:data-testid="TestId.error"
			>{{ errorText }}</Alert>
			<div class="disk-compact-chat-creation__footer">
				<UiButton
					:text="loc('DISK_COMPACT_CHAT_CREATION_CREATE')"
					:style="AirButtonStyle.FILLED"
					:size="ButtonSize.LARGE"
					:disabled="!canSubmit"
					:loading="view.submitting"
					:dataset="{ testid: TestId.create }"
					@click="handleSubmit"
				/>
				<UiButton
					:text="loc('DISK_COMPACT_CHAT_CREATION_CANCEL')"
					:style="AirButtonStyle.PLAIN"
					:size="ButtonSize.LARGE"
					:disabled="view.submitting"
					:dataset="{ testid: TestId.cancel }"
					@click="onDismiss"
				/>
			</div>
			<UiButton
				class="disk-compact-chat-creation__close"
				:style="AirButtonStyle.PLAIN"
				:size="ButtonSize.LARGE"
				:leftIcon="Outline.CROSS_L"
				:disabled="view.submitting"
				:dataset="{ testid: TestId.close }"
				@click="onDismiss"
			/>
			<div class="disk-compact-chat-creation__status" role="status">
				{{ view.submitting ? loc('DISK_COMPACT_CHAT_CREATION_PENDING_ARIA') : '' }}
			</div>
		</div>
	`
	});

	const FORM_ELEMENTS_EXTENSION = 'im.v2.component.content.chat-forms.elements';
	const APPLICATION_CORE_EXTENSION = 'im.v2.application.core';
	async function loadFormElements() {
		try {
			const elements = await main_core.Runtime.loadExtension(FORM_ELEMENTS_EXTENSION);
			const {
				Core
			} = await main_core.Runtime.loadExtension(APPLICATION_CORE_EXTENSION);
			const {
				TitleInput,
				ChatMembersSelector
			} = elements;
			if (!main_core.Type.isObject(TitleInput) || !main_core.Type.isObject(ChatMembersSelector) || !main_core.Type.isFunction(Core?.ready)) {
				return null;
			}
			await Core.ready();
			return {
				TitleInput: TitleInput,
				ChatMembersSelector: ChatMembersSelector
			};
		} catch {
			return null;
		}
	}

	let isSlotTaken = false;
	async function openCompactChatCreation(options) {
		if (isSlotTaken) {
			throw new CompactChatCreationError(CompactChatCreationErrorCode.busy);
		}
		isSlotTaken = true;
		try {
			const elements = (await isChatCreationEnabled()) ? await loadFormElements() : null;
			if (elements === null) {
				throw new CompactChatCreationError(CompactChatCreationErrorCode.unavailable);
			}
			const dialog = new CompactChatCreationDialog(options, elements, () => {
				isSlotTaken = false;
			});
			dialog.show();
			return {
				close: () => dialog.close()
			};
		} catch (error) {
			isSlotTaken = false;
			throw error;
		}
	}
	class CompactChatCreationDialog {
		#options;
		#elements;
		#releaseSlot;
		#state = 'idle';
		#closeRequested = false;
		#closing = null;
		#resolveClosing = () => {};
		#view = ui_vue3.reactive({
			submitting: false,
			creationBlocked: false,
			error: null
		});
		#popup = null;
		#app = null;
		#form = null;
		#returnFocusTo = null;
		#keyTarget = null;
		#isEscKeyUpAwaited = false;
		constructor(options, elements, releaseSlot) {
			this.#options = options;
			this.#elements = elements;
			this.#releaseSlot = releaseSlot;
		}
		show() {
			this.#returnFocusTo = document.activeElement instanceof HTMLElement ? document.activeElement : null;
			const content = main_core.Tag.render`<div></div>`;
			try {
				this.#app = ui_vue3.BitrixVue.createApp(DiskCompactChatCreationApp, {
					view: this.#view,
					currentUserId: Number(main_core.Loc.getMessage('USER_ID')),
					onSubmit: draft => this.#submit(draft),
					onDismiss: () => this.#dismiss()
				});
				this.#app.component('TitleInput', this.#elements.TitleInput);
				this.#app.component('ChatMembersSelector', this.#elements.ChatMembersSelector);
				this.#form = this.#app.mount(content);
				this.#popup = new main_popup.Popup({
					className: 'disk-compact-chat-creation-popup',
					content,
					width: 580,
					padding: 0,
					borderRadius: '16px',
					overlay: true,
					focusTrap: {
						looped: true
					},
					closeIcon: false,
					closeByEsc: false,
					autoHide: false,
					cacheable: false,
					ariaLabel: main_core.Loc.getMessage('DISK_COMPACT_CHAT_CREATION_TITLE') ?? ''
				});
				const keyTarget = this.#popup.getPopupContainer().ownerDocument.defaultView ?? window;
				main_core.Event.bind(keyTarget, 'keydown', this.#handleKeyDown, true);
				main_core.Event.bind(keyTarget, 'keyup', this.#handleKeyUp, true);
				this.#keyTarget = keyTarget;
				this.#popup.show();
				this.#form.focusTitle();
			} catch (error) {
				this.#destroy();
				throw error;
			}
		}
		close() {
			if (this.#closing === null) {
				this.#closing = new Promise(resolve => {
					this.#resolveClosing = resolve;
				});
				if (this.#state === 'idle') {
					this.#finish(null);
				} else if (this.#state === 'submitting') {
					this.#closeRequested = true;
				} else {
					this.#resolveClosing();
				}
			}
			return this.#closing;
		}
		async #submit(draft) {
			if (this.#state !== 'idle' || this.#view.creationBlocked) {
				return;
			}
			this.#form?.focusTitle();
			this.#state = 'submitting';
			this.#view.submitting = true;
			this.#view.error = null;
			try {
				this.#finish(await createChat(draft, this.#options.createChat ?? null));
			} catch (error) {
				if (this.#closeRequested) {
					this.#finish(null);
					return;
				}
				this.#state = 'idle';
				this.#view.submitting = false;
				this.#view.creationBlocked = error instanceof Error && error.reason === 'partial';
				this.#view.error = this.#view.creationBlocked ? 'partial' : isAccessDenied(error) ? 'accessDenied' : 'common';
				if (!this.#popup?.getPopupContainer().contains(document.activeElement)) {
					this.#form?.focusTitle();
				}
			}
		}
		#dismiss() {
			if (this.#state === 'idle') {
				this.#finish(null);
			}
		}
		#handleKeyDown = event => {
			if (this.#state === 'closed') {
				if (!event.repeat) {
					this.#unbindKeys();
				}
				return;
			}
			if (!this.#isOwnEscape(event)) {
				return;
			}
			event.stopPropagation();
			this.#isEscKeyUpAwaited = this.#state === 'idle';
			this.#dismiss();
		};
		#handleKeyUp = event => {
			if (!this.#isOwnEscape(event)) {
				return;
			}
			event.stopPropagation();
			if (this.#state === 'closed') {
				this.#unbindKeys();
			}
		};
		#isOwnEscape(event) {
			return event.key === 'Escape' && !this.#form?.isInOpenSelector(event.target);
		}
		#unbindKeys() {
			if (this.#keyTarget) {
				main_core.Event.unbind(this.#keyTarget, 'keydown', this.#handleKeyDown, true);
				main_core.Event.unbind(this.#keyTarget, 'keyup', this.#handleKeyUp, true);
				this.#keyTarget = null;
			}
		}
		#finish(chat) {
			if (this.#state === 'closed') {
				return;
			}
			this.#state = 'closed';
			this.#destroy();
			if (this.#returnFocusTo?.isConnected) {
				this.#returnFocusTo.focus();
			}
			this.#releaseSlot();
			try {
				if (chat === null) {
					this.#options.onCancel();
				} else {
					this.#options.onCreate(chat);
				}
			} catch (error) {
				setTimeout(() => {
					throw error;
				});
			}
			this.#resolveClosing();
		}
		#destroy() {
			if (!this.#isEscKeyUpAwaited) {
				this.#unbindKeys();
			}
			this.#app?.unmount();
			this.#popup?.destroy();
			this.#app = null;
			this.#form = null;
			this.#popup = null;
		}
	}

	async function checkCompactChatCreationAvailability() {
		const v2Enabled = await loadV2Enabled();
		if (v2Enabled !== true) {
			return v2Enabled === false ? CompactChatCreationAvailability.unavailable : CompactChatCreationAvailability.unknown;
		}
		const canCreate = await fetchCreateChatPermission();
		if (canCreate === null) {
			return CompactChatCreationAvailability.unknown;
		}
		return canCreate ? CompactChatCreationAvailability.available : CompactChatCreationAvailability.unavailable;
	}

	exports.CompactChatCreationAvailability = CompactChatCreationAvailability;
	exports.CompactChatCreationError = CompactChatCreationError;
	exports.CompactChatCreationErrorCode = CompactChatCreationErrorCode;
	exports.checkCompactChatCreationAvailability = checkCompactChatCreationAvailability;
	exports.openCompactChatCreation = openCompactChatCreation;

})(this.BX.Disk.CompactChatCreation = this.BX.Disk.CompactChatCreation || {}, BX, BX.Main, BX.Vue3, BX.Vue3.Components, BX.UI.System.Alert.Vue, BX.UI.System.Alert, BX.UI.IconSet, BX.UI.EntitySelector);
//# sourceMappingURL=compact-chat-creation.bundle.js.map

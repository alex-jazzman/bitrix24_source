/* eslint-disable */
this.BX = this.BX || {};
this.BX.Note = this.BX.Note || {};
this.BX.Note.Permissions = this.BX.Note.Permissions || {};
(function (exports, ui_designTokens, ui_designTokens_air, ui_iconSet_outline, main_core, ui_a11y, clipboard, ui_datePicker, ui_iconSet_api_vue, ui_notification, ui_switcher, ui_system_input_vue, ui_system_typography_vue, ui_vue3, ui_vue3_components_button, ui_vue3_pinia, note_ui_notify, note_ui_themeContext, note_client) {
	'use strict';

	const PasswordDraftMode = Object.freeze({
		Untouched: 'untouched',
		Cleared: 'cleared',
		Value: 'value',
		Written: 'written'
	});
	const ExternalAccessErrorCode = Object.freeze({
		Forbidden: 'NOTE_EXTERNAL_ACCESS_FORBIDDEN',
		InvalidExpires: 'NOTE_EXTERNAL_ACCESS_INVALID_EXPIRES'
	});
	const WriteState = Object.freeze({
		Idle: 'idle',
		Writing: 'writing',
		Saved: 'saved',
		Failed: 'failed'
	});

	function mapDtoToModel(dto) {
		return {
			isEnabled: dto?.isEnabled === true,
			url: dto?.url ?? null,
			expiresAt: dto?.expiresAt ?? null,
			hasPassword: dto?.hasPassword === true
		};
	}

	const ACTION = Object.freeze({
		Get: 'note.infrastructure.ExternalAccessController.get',
		Save: 'note.infrastructure.ExternalAccessController.save'
	});
	function toError(error) {
		return error instanceof Error ? error : new Error(String(error));
	}
	class ExternalAccessService {
		static async get(collectionId) {
			try {
				const dto = await note_client.getNoteClient().run(ACTION.Get, {
					collectionId
				});
				return [null, mapDtoToModel(dto)];
			} catch (error) {
				return [toError(error), null];
			}
		}
		static async save(collectionId, fields) {
			try {
				const dto = await note_client.getNoteClient().run(ACTION.Save, {
					collectionId,
					...fields
				});
				return [null, mapDtoToModel(dto)];
			} catch (error) {
				return [toError(error), null];
			}
		}
	}

	function emptyState() {
		return {
			isEnabled: false,
			url: null,
			expiresAt: null,
			hasPassword: false
		};
	}
	function emptyPassword() {
		return {
			mode: PasswordDraftMode.Untouched,
			value: ''
		};
	}
	function draftFrom(confirmed) {
		return {
			expiresAt: confirmed.expiresAt,
			password: emptyPassword()
		};
	}
	const useNoteExternalAccessStore = ui_vue3_pinia.defineStore('noteExternalAccess', {
		state: () => {
			const confirmed = emptyState();
			return {
				collectionId: null,
				confirmed,
				draft: draftFrom(confirmed),
				isLoading: false,
				isSaving: false,
				isToggling: false,
				loadError: null,
				saveError: null,
				expiresError: null,
				closeRequested: false,
				writeState: WriteState.Idle
			};
		},
		getters: {
			isDirty: state => state.draft.password.mode === PasswordDraftMode.Value,
			canCopy() {
				return main_core.Type.isStringFilled(this.confirmed.url);
			}
		},
		actions: {
			confirm(state, writtenField = null) {
				const previous = this.confirmed;
				this.confirmed = state;
				if (writtenField === 'password') {
					const written = this.draft.password.value;
					this.draft.password = written === '' ? emptyPassword() : {
						mode: PasswordDraftMode.Written,
						value: written
					};
				} else if (this.draft.password.mode === PasswordDraftMode.Untouched) {
					this.draft.password = emptyPassword();
				}
				const keepsExpiresAt = writtenField !== 'expiresAt' && this.draft.expiresAt !== previous.expiresAt;
				if (!keepsExpiresAt) {
					this.draft.expiresAt = state.expiresAt;
				}
				this.expiresError = null;
				this.saveError = null;
			},
			beginWrite() {
				this.writeState = WriteState.Writing;
				this.saveError = null;
				this.expiresError = null;
			},
			commitWrite() {
				this.writeState = WriteState.Saved;
			},
			failWrite() {
				this.writeState = WriteState.Failed;
			},
			setExpiresAt(value) {
				this.draft.expiresAt = main_core.Type.isStringFilled(value) ? value : null;
				this.expiresError = null;
			},
			rollbackExpiresAt() {
				this.draft.expiresAt = this.confirmed.expiresAt;
			},
			setPassword(value) {
				const password = String(value ?? '');
				this.draft.password = password === '' ? {
					mode: PasswordDraftMode.Cleared,
					value: ''
				} : {
					mode: PasswordDraftMode.Value,
					value: password
				};
			}
		}
	});

	function getMessage$1(code) {
		return main_core.Loc.getMessage(code) || '';
	}
	function getLoadErrorMessage(error) {
		const codes = error instanceof note_client.NoteRequestError ? error.codes : [];
		return codes.includes(ExternalAccessErrorCode.Forbidden) ? getMessage$1('NOTE_SHARE_POPUP_ERROR_FORBIDDEN') : getMessage$1('NOTE_SHARE_POPUP_ERROR_GENERAL');
	}
	class LoadExternalAccess {
		static async execute(collectionId) {
			const store = useNoteExternalAccessStore();
			store.collectionId = collectionId;
			store.loadError = null;
			store.isLoading = true;
			const [error, state] = await ExternalAccessService.get(collectionId);
			store.isLoading = false;
			if (error) {
				store.loadError = getLoadErrorMessage(error);
				return [error, null];
			}
			store.confirm(state);
			return [null, state];
		}
	}

	const pending = new WeakMap();
	function inTurn(holder, operation) {
		const previous = pending.get(holder);
		const result = previous === undefined ? operation() : previous.then(operation, operation);
		const settled = result.then(() => null, () => null);
		pending.set(holder, settled);
		void settled.then(() => {
			if (pending.get(holder) === settled) {
				pending.delete(holder);
			}
		});
		return result;
	}

	function getMessage(code) {
		return main_core.Loc.getMessage(code) || '';
	}
	function refusalOf(error) {
		const codes = error instanceof note_client.NoteRequestError ? error.codes : [];
		if (codes.includes(ExternalAccessErrorCode.Forbidden)) {
			return {
				saveError: getMessage('NOTE_SHARE_POPUP_ERROR_FORBIDDEN'),
				expiresError: null,
				closeRequested: true
			};
		}
		if (codes.includes(ExternalAccessErrorCode.InvalidExpires)) {
			return {
				saveError: null,
				expiresError: getMessage('NOTE_SHARE_POPUP_EXPIRES_PAST'),
				closeRequested: false
			};
		}
		return {
			saveError: getMessage('NOTE_SHARE_POPUP_ERROR_GENERAL'),
			expiresError: null,
			closeRequested: false
		};
	}

	class ToggleExternalAccess {
		static async execute(isEnabled) {
			const store = useNoteExternalAccessStore();
			const collectionId = Number(store.collectionId);
			if (!collectionId) {
				return [new Error('note.permissions.internal.public-tab: nothing to switch without a knowledge base'), null];
			}
			if (store.isToggling) {
				return [null, null];
			}
			store.isToggling = true;
			try {
				return await inTurn(store, () => ToggleExternalAccess.#send(collectionId, isEnabled));
			} finally {
				store.isToggling = false;
			}
		}
		static async #send(collectionId, isEnabled) {
			const store = useNoteExternalAccessStore();
			store.beginWrite();
			const [error, state] = await ExternalAccessService.save(collectionId, {
				isEnabled
			});
			if (error) {
				const refusal = refusalOf(error);
				store.saveError = refusal.saveError;
				store.expiresError = refusal.expiresError;
				store.closeRequested = refusal.closeRequested;
				store.failWrite();
				return [error, null];
			}
			store.confirm(state);
			store.commitWrite();
			return [null, state];
		}
	}

	function createDeferredWrite(delay, write) {
		let timer = null;
		let scheduled = null;
		function take() {
			if (timer !== null) {
				clearTimeout(timer);
				timer = null;
			}
			const taken = scheduled;
			scheduled = null;
			return taken;
		}
		return {
			schedule(payload) {
				take();
				scheduled = {
					payload
				};
				timer = setTimeout(() => {
					const due = take();
					if (due !== null) {
						void write(due.payload);
					}
				}, delay);
			},
			async flush() {
				const due = take();
				if (due === null) {
					return;
				}
				await write(due.payload);
			},
			cancel() {
				take();
			}
		};
	}

	const FIELD_WRITE_DELAY = 400;
	const NOTIFICATION_HIDE_DELAY$1 = 3000;
	class WriteExternalAccess {
		static #deferred = createDeferredWrite(FIELD_WRITE_DELAY, ({
			field,
			value
		}) => WriteExternalAccess.#write(field, value));
		static deferred(field, value) {
			WriteExternalAccess.#deferred.schedule({
				field,
				value
			});
		}
		static now(field, value) {
			if (field === 'expiresAt') {
				WriteExternalAccess.cancel();
			}
			return WriteExternalAccess.#write(field, value);
		}
		static flush() {
			return WriteExternalAccess.#deferred.flush();
		}
		static cancel() {
			WriteExternalAccess.#deferred.cancel();
		}
		static async #write(field, value) {
			const store = useNoteExternalAccessStore();
			const collectionId = Number(store.collectionId);
			if (!collectionId) {
				return [new Error('note.permissions.internal.public-tab: nothing to write without a knowledge base'), null];
			}
			store.isSaving = true;
			try {
				return await inTurn(store, () => WriteExternalAccess.#send(collectionId, field, value));
			} finally {
				store.isSaving = false;
			}
		}
		static async #send(collectionId, field, value) {
			const store = useNoteExternalAccessStore();
			store.beginWrite();
			const [error, state] = await ExternalAccessService.save(collectionId, {
				isEnabled: store.confirmed.isEnabled,
				[field]: value ?? ''
			});
			if (error) {
				const refusal = refusalOf(error);
				store.saveError = refusal.saveError;
				store.expiresError = refusal.expiresError;
				store.closeRequested = refusal.closeRequested;
				store.failWrite();
				if (refusal.saveError !== null) {
					note_ui_notify.notifyError({
						content: refusal.saveError,
						position: ui_notification.Position.TOP_RIGHT,
						autoHideDelay: NOTIFICATION_HIDE_DELAY$1
					});
				}
				if (field === 'expiresAt') {
					store.rollbackExpiresAt();
				}
				return [error, null];
			}
			store.confirm(state, field);
			store.commitWrite();
			return [null, state];
		}
	}

	const PASSWORD_MASK = '••••••••';
	const PASSWORD_LENGTH = 12;
	const PASSWORD_CHARSET = 'abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';
	const NOTIFICATION_HIDE_DELAY = 3000;
	const keyboardButtons = new WeakSet();
	const TOGGLE_LABEL_ID = 'note-public-tab-toggle-label';
	const EXPIRES_ERROR_ID = 'note-public-tab-expires-error';
	const NotePublicTab = ui_vue3.defineComponent({
		name: 'NotePublicTab',
		components: {
			BIcon: ui_iconSet_api_vue.BIcon,
			BInput: ui_system_input_vue.BInput,
			TextMd: ui_system_typography_vue.TextMd,
			TextSm: ui_system_typography_vue.TextSm,
			UiButton: ui_vue3_components_button.Button
		},
		props: {
			collectionId: {
				type: Number,
				required: true
			}
		},
		emits: ['update:loading', 'update:busy', 'close'],
		expose: ['copy', 'flush'],
		setup() {
			return {
				AirButtonStyle: ui_vue3_components_button.AirButtonStyle,
				ButtonSize: ui_vue3_components_button.ButtonSize,
				InputDesign: ui_system_input_vue.InputDesign,
				InputSize: ui_system_input_vue.InputSize,
				Outline: ui_iconSet_api_vue.Outline,
				TOGGLE_LABEL_ID
			};
		},
		data() {
			return {
				switcher: null,
				datePicker: null
			};
		},
		computed: {
			...ui_vue3_pinia.mapState(useNoteExternalAccessStore, ['confirmed', 'draft', 'isLoading', 'isToggling', 'loadError', 'expiresError', 'canCopy', 'isDirty']),
			isEnabled() {
				return this.confirmed.isEnabled;
			},
			isBusy() {
				return this.isLoading || this.isToggling;
			},
			canPressCopy() {
				return this.canCopy && !this.isToggling;
			},
			liveMessage() {
				return this.loadError ?? this.expiresErrorText;
			},
			leadText() {
				return this.isEnabled ? this.loc('NOTE_SHARE_POPUP_TOGGLE_HINT_ON') : this.loc('NOTE_SHARE_POPUP_TOGGLE_HINT_OFF');
			},
			expiresAt() {
				return this.draft.expiresAt;
			},
			expiresText() {
				return this.formatDate(this.expiresAt);
			},
			expiresErrorText() {
				if (this.expiresError !== null) {
					return this.expiresError;
				}
				return this.isExpired ? this.loc('NOTE_SHARE_POPUP_EXPIRES_EXPIRED') : '';
			},
			isExpired() {
				const expiresAt = this.confirmed.expiresAt;
				return this.confirmed.isEnabled && main_core.Type.isStringFilled(expiresAt) && expiresAt < this.todayYmd();
			},
			passwordValue() {
				return this.draft.password.value;
			},
			hasPasswordToClear() {
				if (this.passwordValue !== '') {
					return true;
				}
				return this.draft.password.mode === PasswordDraftMode.Untouched && this.confirmed.hasPassword;
			},
			passwordPlaceholder() {
				const hasStoredPassword = this.passwordValue === '' && this.hasPasswordToClear;
				return hasStoredPassword ? PASSWORD_MASK : this.loc('NOTE_SHARE_POPUP_PASSWORD_PLACEHOLDER');
			}
		},
		watch: {
			isEnabled() {
				this.syncSwitcher();
			},
			expiresAt(value) {
				this.showInCalendar(value);
			},
			isLoading(value, previous) {
				this.$emit('update:loading', value);
				if (previous && !value && this.loadError === null) {
					ui_a11y.LiveAnnouncer.announce(this.loc('NOTE_SHARE_POPUP_LOADED'));
				}
			},
			isBusy(value) {
				this.$emit('update:busy', value);
			}
		},
		created() {
			void LoadExternalAccess.execute(this.collectionId);
		},
		mounted() {
			this.createSwitcher();
			this.createDatePicker();
			this.restoreFieldA11y();
		},
		updated() {
			this.restoreFieldA11y();
		},
		beforeUnmount() {
			void WriteExternalAccess.flush();
			this.switcher?.destroy();
			this.switcher = null;
			this.datePicker?.destroy?.();
			this.datePicker = null;
		},
		methods: {
			...ui_vue3_pinia.mapActions(useNoteExternalAccessStore, ['setExpiresAt', 'setPassword']),
			reportWrite() {
				if (useNoteExternalAccessStore().closeRequested) {
					this.$emit('close');
				}
			},
			createSwitcher() {
				const switcher = ui_vue3.markRaw(new ui_switcher.Switcher({
					checked: this.isEnabled,
					useAirDesign: true,
					size: ui_switcher.SwitcherSize.medium,
					handlers: {
						toggled: this.handleToggled
					}
				}));
				this.switcher = switcher;
				const node = switcher.getNode();
				main_core.Dom.attr(node, {
					role: 'switch',
					tabindex: '0',
					'aria-labelledby': TOGGLE_LABEL_ID
				});
				main_core.Event.bind(node, 'keydown', this.handleSwitcherKeydown);
				this.syncSwitcherState();
				switcher.renderTo(this.$refs.switcherHolder);
			},
			createDatePicker() {
				const datePicker = ui_vue3.markRaw(new ui_datePicker.DatePicker({
					targetNode: this.$refs.expiresField,
					selectionMode: 'single',
					minDate: this.todayUtc(),
					popupOptions: {
						className: note_ui_themeContext.NOTE_DATE_PICKER_POPUP_CLASS
					}
				}));
				this.datePicker = datePicker;
				datePicker.subscribe(ui_datePicker.DatePickerEvent.SELECT, this.handleDateSelected);
				this.showInCalendar(this.expiresAt);
			},
			async handleToggled() {
				const isEnabled = this.switcher?.isChecked() === true;
				this.syncSwitcherState();
				const store = useNoteExternalAccessStore();
				const [error, state] = await ToggleExternalAccess.execute(isEnabled);
				this.syncSwitcher();
				if (error !== null) {
					this.notifyError(store.saveError ?? '');
					if (store.closeRequested) {
						this.$emit('close');
					}
					return;
				}
				if (state !== null) {
					ui_a11y.LiveAnnouncer.announce(this.loc(state.isEnabled ? 'NOTE_SHARE_POPUP_ENABLED' : 'NOTE_SHARE_POPUP_DISABLED'));
				}
			},
			handleSwitcherKeydown(event) {
				if (event.key !== 'Enter' && event.key !== ' ') {
					return;
				}
				event.preventDefault();
				this.switcher?.toggle();
			},
			syncSwitcher() {
				this.switcher?.check(this.isEnabled, false);
				this.syncSwitcherState();
			},
			syncSwitcherState() {
				const node = this.switcher?.getNode();
				if (node) {
					main_core.Dom.attr(node, 'aria-checked', this.switcher?.isChecked() ? 'true' : 'false');
				}
			},
			restoreFieldA11y() {
				const expires = this.$refs.expiresField;
				const password = this.$refs.passwordField;
				if (expires) {
					const value = expires.querySelector('.ui-system-input-value');
					main_core.Dom.attr(value, 'tabindex', '-1');
					const hasError = this.expiresErrorText !== '';
					const errorLabel = expires.querySelector('.ui-system-input-label.--error');
					main_core.Dom.attr(errorLabel, 'id', EXPIRES_ERROR_ID);
					main_core.Dom.attr(value, {
						'aria-invalid': hasError ? 'true' : null,
						'aria-describedby': hasError ? EXPIRES_ERROR_ID : null
					});
					const icon = expires.querySelector('.ui-system-input-icon');
					this.makeKeyboardButton(icon, this.loc('NOTE_SHARE_POPUP_EXPIRES_OPEN'), this.handleExpiresClick);
					main_core.Dom.attr(icon, 'aria-haspopup', 'dialog');
					this.makeKeyboardButton(expires.querySelector('.ui-system-input-cross'), this.loc('NOTE_SHARE_POPUP_EXPIRES_CLEAR'));
				}
				if (password) {
					this.makeKeyboardButton(password.querySelector('.ui-system-input-cross'), this.loc('NOTE_SHARE_POPUP_PASSWORD_CLEAR'));
				}
			},
			makeKeyboardButton(node, label, action) {
				if (node === null) {
					return;
				}
				main_core.Dom.attr(node, {
					role: 'button',
					tabindex: '0',
					'aria-label': label
				});
				if (keyboardButtons.has(node)) {
					return;
				}
				keyboardButtons.add(node);
				main_core.Event.bind(node, 'keydown', event => {
					if (event.key !== 'Enter' && event.key !== ' ') {
						return;
					}
					event.preventDefault();
					if (action === undefined) {
						node.click();
						return;
					}
					action();
				});
			},
			handleExpiresClick() {
				const datePicker = this.datePicker;
				if (!datePicker) {
					return;
				}
				datePicker.setMinDate(this.todayUtc());
				const popup = datePicker.getPopup();
				popup.setBindElement(this.$refs.expiresField);
				popup.setDesignSystemContext(note_ui_themeContext.NoteThemeContext.getDesignSystemContext());
				datePicker.show();
			},
			handleDateSelected(event) {
				const date = event.getData()?.date ?? null;
				if (!date) {
					return;
				}
				const ymd = this.toYmd(date.getUTCFullYear(), date.getUTCMonth() + 1, date.getUTCDate());
				this.setExpiresAt(ymd);
				WriteExternalAccess.deferred('expiresAt', ymd);
			},
			async handleExpiresClear() {
				this.setExpiresAt(null);
				await WriteExternalAccess.now('expiresAt', null);
				this.reportWrite();
			},
			async handlePasswordGenerate() {
				this.setPassword(this.generatePassword());
				await WriteExternalAccess.now('password', this.passwordValue);
				this.reportWrite();
			},
			async handlePasswordSave() {
				if (!this.isDirty) {
					return;
				}
				await WriteExternalAccess.now('password', this.passwordValue);
				this.reportWrite();
			},
			async handlePasswordClear() {
				this.setPassword('');
				await WriteExternalAccess.now('password', '');
				this.reportWrite();
			},
			flush() {
				return WriteExternalAccess.flush();
			},
			async copy() {
				if (!this.canCopy) {
					return;
				}
				const isCopied = await this.copyToClipboard(String(this.confirmed.url));
				if (isCopied) {
					this.notify(this.loc('NOTE_SHARE_POPUP_COPIED'));
					return;
				}
				this.notifyError(this.loc('NOTE_SHARE_POPUP_COPY_FAILED'));
			},
			async copyToClipboard(url) {
				try {
					await navigator.clipboard.writeText(url);
					return true;
				} catch {
					const legacyClipboard = BX.clipboard;
					return legacyClipboard?.copy(url) === true;
				}
			},
			notify(content) {
				this.showNotification(content, note_ui_notify.notify);
			},
			notifyError(content) {
				this.showNotification(content, note_ui_notify.notifyError);
			},
			showNotification(content, notifier) {
				if (!main_core.Type.isStringFilled(content)) {
					return;
				}
				notifier({
					content,
					position: ui_notification.Position.TOP_RIGHT,
					autoHideDelay: NOTIFICATION_HIDE_DELAY
				});
			},
			showInCalendar(ymd) {
				const datePicker = this.datePicker;
				if (!datePicker) {
					return;
				}
				datePicker.deselectAll({
					emitEvents: false
				});
				if (!main_core.Type.isStringFilled(ymd)) {
					datePicker.setViewDate(this.todayUtc());
					return;
				}
				const [year, month, day] = ymd.split('-').map(Number);
				const date = ui_datePicker.createUtcDate(year, month - 1, day);
				datePicker.selectDate(date, {
					emitEvents: false
				});
				datePicker.setViewDate(date);
			},
			todayUtc() {
				const now = new Date();
				return ui_datePicker.createUtcDate(now.getFullYear(), now.getMonth(), now.getDate());
			},
			todayYmd() {
				const now = new Date();
				return this.toYmd(now.getFullYear(), now.getMonth() + 1, now.getDate());
			},
			toYmd(year, month, day) {
				return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
			},
			formatDate(ymd) {
				if (!main_core.Type.isStringFilled(ymd)) {
					return '';
				}
				const [year, month, day] = ymd.split('-').map(Number);
				const date = new Date(Date.UTC(year, month - 1, day));
				return date.toLocaleString(main_core.Loc.getMessage('LANGUAGE_ID') || 'ru', {
					day: 'numeric',
					month: 'long',
					year: 'numeric',
					timeZone: 'UTC'
				});
			},
			generatePassword() {
				const values = new Uint32Array(PASSWORD_LENGTH);
				crypto.getRandomValues(values);
				return [...values].map(value => PASSWORD_CHARSET[value % PASSWORD_CHARSET.length]).join('');
			}
		},
		template: `
		<div class="note-public-tab" data-testid="note-public-tab" :aria-busy="isBusy ? 'true' : null">
			<span
				class="note-public-tab__visually-hidden"
				aria-live="polite"
				data-testid="note-public-tab-live"
			>{{ liveMessage }}</span>

			<TextSm
				v-show="!isLoading && loadError !== null"
				tag="div"
				className="note-public-tab__load-error"
				data-testid="note-public-tab-load-error"
			>
				{{ loadError }}
			</TextSm>

			<div v-show="!isLoading && loadError === null" class="note-public-tab__body">
				<div class="note-public-tab__card">
					<div class="note-public-tab__toggle-section">
						<div class="note-public-tab__toggle-row" data-testid="note-share-popup-toggle">
							<div ref="switcherHolder" class="note-public-tab__toggle-control"></div>
							<TextMd accent className="note-public-tab__toggle-label" :id="TOGGLE_LABEL_ID">
								{{ loc('NOTE_SHARE_POPUP_TOGGLE_LABEL') }}
							</TextMd>
						</div>
					</div>

					<div class="note-public-tab__card-body">
						<TextSm className="note-public-tab__lead">{{ leadText }}</TextSm>

						<div v-show="isEnabled" class="note-public-tab__fields" data-testid="note-public-tab-fields">
							<div ref="expiresField" class="note-public-tab__field" data-testid="note-share-popup-expires">
								<BInput
									:modelValue="expiresText"
									:label="loc('NOTE_SHARE_POPUP_EXPIRES_LABEL')"
									:ariaLabel="loc('NOTE_SHARE_POPUP_EXPIRES_LABEL')"
									:placeholder="loc('NOTE_SHARE_POPUP_EXPIRES_PLACEHOLDER')"
									:size="InputSize.Md"
									:design="InputDesign.Grey"
									:icon="Outline.CALENDAR_WITH_SLOTS"
									:withClear="expiresAt !== null"
									:error="expiresErrorText"
									clickable
									dropdown
									stretched
									@click="handleExpiresClick"
									@clear="handleExpiresClear"
								/>
							</div>

							<div class="note-public-tab__field --with-action" data-testid="note-share-popup-password">
								<div class="note-public-tab__field-row">
									<div
										ref="passwordField"
										class="note-public-tab__field-input"
										:class="{ '--empty-password': passwordValue === '' }"
									>
										<BInput
											:modelValue="passwordValue"
											:label="loc('NOTE_SHARE_POPUP_PASSWORD_LABEL')"
											:ariaLabel="loc('NOTE_SHARE_POPUP_PASSWORD_LABEL')"
											:placeholder="passwordPlaceholder"
											:size="InputSize.Md"
											:design="InputDesign.Grey"
											:withClear="hasPasswordToClear"
											:copyable="passwordValue !== ''"
											type="password"
											stretched
											@update:modelValue="setPassword"
											@blur="handlePasswordSave"
											@keyup.enter="handlePasswordSave"
											@clear="handlePasswordClear"
										/>
									</div>
									<button
										type="button"
										class="note-public-tab__generate-btn --ui-hoverable"
										:title="loc('NOTE_SHARE_POPUP_PASSWORD_GENERATE_HINT')"
										:aria-label="loc('NOTE_SHARE_POPUP_PASSWORD_GENERATE_HINT')"
										data-testid="note-share-popup-password-generate"
										@click="handlePasswordGenerate"
									>
										<BIcon :name="Outline.KEY"/>
									</button>
								</div>
							</div>
						</div>
					</div>
				</div>

				<div v-show="isEnabled" class="note-public-tab__copy-row" data-testid="note-public-tab-copy-row">
					<UiButton
						:text="loc('NOTE_SHARE_POPUP_COPY')"
						:size="ButtonSize.MEDIUM"
						:style="AirButtonStyle.FILLED"
						:leftIcon="Outline.LINK"
						:disabled="!canPressCopy"
						:dataset="{ testid: 'note-share-popup-copy' }"
						@click="copy"
					/>
				</div>
			</div>
		</div>
	`
	});

	exports.LoadExternalAccess = LoadExternalAccess;
	exports.NotePublicTab = NotePublicTab;
	exports.ToggleExternalAccess = ToggleExternalAccess;
	exports.WriteExternalAccess = WriteExternalAccess;
	exports.useNoteExternalAccessStore = useNoteExternalAccessStore;

})(this.BX.Note.Permissions.PublicTab = this.BX.Note.Permissions.PublicTab || {}, window, window, window, BX, BX.UI.Accessibility, BX, BX.UI.DatePicker, BX.UI.IconSet, BX.UI.Notification, BX.UI, BX.UI.System.Input.Vue, BX.UI.System.Typography.Vue, BX.Vue3, BX.Vue3.Components, BX.Vue3.Pinia, BX.Note.Ui, BX.Note.Ui, BX.Note);
//# sourceMappingURL=public-tab.bundle.js.map

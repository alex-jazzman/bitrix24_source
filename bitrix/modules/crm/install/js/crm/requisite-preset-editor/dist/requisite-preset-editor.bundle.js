/* eslint-disable */
this.BX = this.BX || {};
(function (exports, ui_vue3, ui_system_dialog, main_core, main_popup, ui_buttons, ui_system_input_vue, ui_system_radiobutton, ui_system_checkbox, ui_vue3_components_button, ui_system_typography_vue, ui_entitySelector) {
	'use strict';

	const KEY$1 = 'CRM_REQUISITE_PRESET_EDITOR_';
	const SORT_PATTERN = /^-?(?:0|[1-9]\d*)$/;
	function validate(values) {
		const errors = {};
		const name = main_core.Type.isString(values.name) ? values.name.trim() : '';
		const nameLength = [...name].length;
		if (nameLength === 0 || nameLength > 255) {
			errors.name = main_core.Loc.getMessage(`${KEY$1}NAME_ERROR`) ?? '';
		}
		if (!main_core.Type.isBoolean(values.active)) {
			errors.active = main_core.Loc.getMessage(`${KEY$1}ACTIVE_ERROR`) ?? '';
		}
		const sort = main_core.Type.isString(values.sort) ? values.sort.trim() : '';
		const number = Number(sort);
		if (!SORT_PATTERN.test(sort) || !Number.isInteger(number) || number < -2147483648 || number > 2_147_483_647) {
			errors.sort = main_core.Loc.getMessage(`${KEY$1}SORT_ERROR`) ?? '';
		}
		return errors;
	}

	const KEY = 'CRM_REQUISITE_PRESET_EDITOR_';
	const EditorForm = {
		name: 'RequisitePresetEditorForm',
		components: {
			BInput: ui_system_input_vue.BInput,
			RadioButton: ui_system_radiobutton.Vue.RadioButton,
			Checkbox: ui_system_checkbox.Vue.Checkbox,
			Button: ui_vue3_components_button.Button,
			TextSm: ui_system_typography_vue.TextSm
		},
		props: {
			mode: {
				type: String,
				required: true
			},
			data: {
				type: Object,
				required: true
			},
			pending: {
				type: Boolean,
				default: false
			},
			instanceId: {
				type: String,
				required: true
			}
		},
		emits: ['submit'],
		data() {
			const preset = this.mode === 'edit' ? this.data.preset : null;
			return {
				AirButtonStyle: ui_vue3_components_button.AirButtonStyle,
				ButtonSize: ui_vue3_components_button.ButtonSize,
				InputDesign: ui_system_input_vue.InputDesign,
				InputSize: ui_system_input_vue.InputSize,
				name: preset?.name ?? this.data.defaults.name,
				active: (preset?.active ?? this.data.defaults.active) === 'Y',
				sort: String(preset?.sort ?? this.data.defaults.sort),
				source: 'blank',
				sampleId: 0,
				sampleTitle: '',
				errors: {}
			};
		},
		computed: {
			sampleGroups() {
				return this.data.sampleGroups;
			}
		},
		mounted() {
			this.syncAccessibility();
		},
		updated() {
			this.syncAccessibility();
		},
		beforeUnmount() {
			this.dialog?.destroy();
		},
		methods: {
			syncAccessibility() {
				for (const field of ['name', 'sort']) {
					const input = this.$refs[field]?.$el?.querySelector('input');
					if (!input) {
						continue;
					}
					input.id = `${this.instanceId}-${field}-input`;
					if (field === 'name') {
						input.setAttribute('aria-required', 'true');
					}
					input.setAttribute('aria-invalid', this.errors[field] ? 'true' : 'false');
					if (this.errors[field]) {
						const error = this.$refs[field].$el.querySelector('.ui-system-input-label.--error');
						error.id = `${this.instanceId}-${field}-error`;
						error.setAttribute('role', 'alert');
						input.setAttribute('aria-describedby', `${this.instanceId}-${field}-error`);
					} else {
						input.removeAttribute('aria-describedby');
					}
				}
				this.syncSampleAccessibility();
			},
			syncSampleAccessibility() {
				const sampleButton = this.$refs.sampleControl?.querySelector('button');
				if (sampleButton) {
					sampleButton.setAttribute('aria-label', this.sampleTitle ? main_core.Loc.getMessage(`${KEY}ARIA_SAMPLE_SELECTED`, {
						'#NAME#': this.sampleTitle
					}) ?? '' : this.loc('ARIA_SAMPLE'));
					sampleButton.setAttribute('aria-haspopup', 'dialog');
					sampleButton.setAttribute('aria-expanded', this.dialog?.isOpen() ? 'true' : 'false');
				}
			},
			loc(key) {
				return main_core.Loc.getMessage(`${KEY}${key}`) ?? '';
			},
			focusName() {
				this.$refs.name?.focus();
			},
			selectSample() {
				if (this.pending) {
					return;
				}
				if (!this.dialog) {
					const sampleButton = this.$refs.sampleControl?.querySelector('button');
					if (!sampleButton) {
						return;
					}
					const groups = this.sampleGroups;
					this.dialog = new ui_entitySelector.Dialog({
						targetNode: sampleButton,
						multiple: false,
						dropdownMode: true,
						enableSearch: true,
						showAvatars: false,
						width: 400,
						height: 360,
						items: groups.map((group, index) => ({
							id: group.countryId,
							entityId: 'crm-requisite-preset-sample-country',
							tabs: 'recents',
							title: group.title,
							searchable: false,
							saveable: false,
							nodeOptions: {
								open: index === 0
							},
							children: group.items.map(item => ({
								id: item.id,
								entityId: 'crm-requisite-preset-sample',
								title: item.title,
								saveable: false
							}))
						})),
						events: {
							onShow: () => sampleButton.setAttribute('aria-expanded', 'true'),
							onHide: () => sampleButton.setAttribute('aria-expanded', 'false'),
							'Item:onSelect': event => {
								const item = event.getData().item;
								this.sampleId = Number(item.getId());
								this.sampleTitle = item.getTitle();
								this.name = item.getTitle();
								this.errors.name = '';
							}
						}
					});
				}
				this.dialog.show();
			},
			clearSample() {
				this.sampleId = 0;
				this.sampleTitle = '';
				this.name = '';
				this.dialog?.deselectAll();
				this.$nextTick(() => this.focusName());
			},
			submit() {
				if (this.pending) {
					return;
				}
				const values = {
					name: this.name.trim(),
					active: this.active,
					sort: this.sort.trim(),
					source: this.source,
					sampleId: this.source === 'sample' ? this.sampleId : 0
				};
				this.errors = validate(values);
				const firstError = Object.keys(this.errors)[0];
				if (firstError) {
					this.$nextTick(() => this.$refs[firstError]?.focus());
					return;
				}
				this.$emit('submit', values);
			}
		},
		template: `
		<form class="crm-requisite-preset-editor" @submit.prevent="submit">
			<div v-if="mode === 'create'" class="crm-requisite-preset-editor__source">
				<div class="crm-requisite-preset-editor__choice">
					<RadioButton :id="instanceId + '-blank'" :model-value="source === 'blank'"
					:group="instanceId + '-source'" :disabled="pending"
					data-testid="crm-config-preset-dialog-create-new"
					@update:model-value="source = 'blank'" />
					<TextSm tag="label" :for="instanceId + '-blank'">{{ loc('BLANK') }}</TextSm>
				</div>
				<div class="crm-requisite-preset-editor__choice">
					<RadioButton :id="instanceId + '-sample-source'" :model-value="source === 'sample'"
					:group="instanceId + '-source'" :disabled="pending"
					data-testid="crm-config-preset-dialog-from-sample"
					@update:model-value="source = 'sample'" />
					<TextSm tag="label" :for="instanceId + '-sample-source'">{{ loc('SAMPLE') }}</TextSm>
				</div>
				<div v-if="source === 'sample'" class="crm-requisite-preset-editor__sample">
					<TextSm tag="label" :for="instanceId + '-sample'">{{ loc('SAMPLE_LABEL') }}</TextSm>
					<div class="crm-requisite-preset-editor__sample-actions" ref="sampleControl">
						<Button :id="instanceId + '-sample'" :text="sampleTitle || loc('SAMPLE_PLACEHOLDER')"
							:size="ButtonSize.MEDIUM" :style="AirButtonStyle.OUTLINE" :disabled="pending"
							:dataset="{ testid: 'crm-config-preset-dialog-sample-select' }"
							@click="selectSample" />
						<Button v-if="sampleId" :text="loc('CLEAR_SAMPLE')" :size="ButtonSize.MEDIUM"
							:style="AirButtonStyle.PLAIN_ACCENT" :disabled="pending" @click="clearSample" />
					</div>
				</div>
			</div>
			<BInput ref="name" v-model="name"
				:label="loc('NAME')" :aria-label="loc('NAME')" required stretched
				:size="InputSize.Lg" :design="InputDesign.Grey"
				:error="errors.name || ''" :readonly="pending"
				@input="errors.name = ''"
				data-testid="crm-config-preset-dialog-name" />
			<BInput ref="sort" v-model="sort" type="text"
				:label="loc('SORT')" :aria-label="loc('SORT')" stretched
				:size="InputSize.Lg" :design="InputDesign.Grey"
				:error="errors.sort || ''" :readonly="pending"
				@input="errors.sort = ''"
				data-testid="crm-config-preset-dialog-sort" />
			<div class="crm-requisite-preset-editor__choice">
				<Checkbox :id="instanceId + '-active'" ref="active" v-model="active" :disabled="pending"
					data-testid="crm-config-preset-dialog-active" />
				<TextSm tag="label" :for="instanceId + '-active'">{{ loc('ACTIVE') }}</TextSm>
			</div>
		</form>
	`
	};

	let nextId = 0;
	class RequisitePresetEditor {
		static open(options) {
			if (options.mode !== 'create' && options.mode !== 'edit') {
				throw new TypeError('Invalid editor mode');
			}
			if (options.mode === 'edit' && !options.data.preset) {
				throw new TypeError('Edit requires preset data');
			}
			const instanceId = `crm-requisite-preset-editor-${++nextId}`;
			const initiator = document.activeElement instanceof HTMLElement ? document.activeElement : null;
			const mountPoint = document.createElement('div');
			const state = ui_vue3.ref({
				pending: false
			});
			let closed = false;
			let app = null;
			let dialogContainer = null;
			let closeButton = null;
			let resizeObserver = null;
			let submitForm = null;
			const trapFocus = event => {
				if (event.key === 'Escape') {
					if (!state.value.pending) {
						event.preventDefault();
						finish({
							reason: 'cancel'
						});
					}
					return;
				}
				if (event.key !== 'Tab' || !dialogContainer) {
					return;
				}
				const focusable = [...dialogContainer.querySelectorAll('button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])')];
				if (focusable.length === 0) {
					return;
				}
				const first = focusable[0];
				const last = focusable[focusable.length - 1];
				if (event.shiftKey && document.activeElement === first) {
					event.preventDefault();
					last.focus();
				} else if (!event.shiftKey && document.activeElement === last) {
					event.preventDefault();
					first.focus();
				}
			};
			const finish = (result, force = false, hideDialog = true) => {
				if (closed || state.value.pending && !force) {
					return;
				}
				closed = true;
				resizeObserver?.disconnect();
				if (dialogContainer) {
					main_core.Event.unbind(dialogContainer, 'keydown', trapFocus);
				}
				if (hideDialog) {
					dialog.hide();
				}
				app?.unmount();
				mountPoint.remove();
				if (initiator?.isConnected) {
					initiator.focus();
				}
				options.onClose?.(result);
			};
			const saveButton = new ui_buttons.Button({
				text: main_core.Loc.getMessage('CRM_REQUISITE_PRESET_EDITOR_SAVE') ?? '',
				size: ui_buttons.ButtonSize.LARGE,
				style: ui_buttons.AirButtonStyle.FILLED,
				useAirDesign: true,
				dataset: {
					testid: 'crm-config-preset-dialog-submit'
				},
				onclick: () => {
					submitForm?.();
					return {};
				}
			});
			const cancelButton = new ui_buttons.Button({
				text: main_core.Loc.getMessage('CRM_REQUISITE_PRESET_EDITOR_CANCEL') ?? '',
				size: ui_buttons.ButtonSize.LARGE,
				style: ui_buttons.AirButtonStyle.OUTLINE,
				useAirDesign: true,
				dataset: {
					testid: 'crm-config-preset-dialog-cancel'
				},
				onclick: () => {
					finish({
						reason: 'cancel'
					});
					return {};
				}
			});
			const save = async values => {
				if (closed || state.value.pending) {
					return;
				}
				state.value.pending = true;
				saveButton.setWaiting(true);
				cancelButton.setDisabled(true);
				if (closeButton) {
					closeButton.disabled = true;
				}
				try {
					await options.onSave(values);
					finish({
						reason: 'saved'
					}, true);
				} catch (error) {
					finish({
						reason: 'failed',
						error
					}, true);
				}
			};
			const root = {
				components: {
					EditorForm
				},
				setup: () => ({
					state
				}),
				mounted() {
					submitForm = () => this.$refs.form?.submit();
					this.$nextTick(() => this.$refs.form?.focusName());
				},
				methods: {
					onSubmit(values) {
						void save(values);
					}
				},
				template: `
				<EditorForm ref="form" :mode="mode" :data="data" :pending="state.pending"
					:instance-id="instanceId" @submit="onSubmit" />
			`,
				data: () => ({
					instanceId,
					mode: options.mode,
					data: options.data
				})
			};
			const title = main_core.Loc.getMessage(options.mode === 'create' ? 'CRM_REQUISITE_PRESET_EDITOR_CREATE_TITLE' : 'CRM_REQUISITE_PRESET_EDITOR_EDIT_TITLE') ?? '';
			const dialog = new ui_system_dialog.Dialog({
				title,
				content: mountPoint,
				width: 430,
				centerButtons: [saveButton, cancelButton],
				hasOverlay: true,
				closeByEsc: false,
				closeByClickOutside: false,
				events: {
					onShow: () => {
						dialogContainer = mountPoint.closest('.ui-system-dialog');
						if (dialogContainer) {
							dialogContainer.setAttribute('role', 'dialog');
							dialogContainer.setAttribute('aria-modal', 'true');
							dialogContainer.setAttribute('aria-label', title);
							main_core.Event.bind(dialogContainer, 'keydown', trapFocus);
							const popup = main_popup.PopupManager.getPopups().find(item => item.getPopupContainer() === dialogContainer);
							if (popup && main_core.Type.isFunction(window.ResizeObserver)) {
								resizeObserver = new ResizeObserver(() => popup.adjustPosition());
								resizeObserver.observe(mountPoint);
							}
							closeButton = dialogContainer.querySelector('.ui-system-dialog__header-close-btn');
							closeButton?.setAttribute('aria-label', main_core.Loc.getMessage('CRM_REQUISITE_PRESET_EDITOR_ARIA_CLOSE') ?? '');
						}
					},
					onAfterShow: () => {},
					onHide: () => finish({
						reason: 'cancel'
					}, false, false),
					onAfterHide: () => {}
				}
			});
			app = ui_vue3.BitrixVue.createApp(root);
			app.mount(mountPoint);
			dialog.show();
			return {
				close: () => finish({
					reason: 'cancel'
				}),
				destroy: () => finish({
					reason: 'cancel'
				}, true)
			};
		}
	}

	exports.RequisitePresetEditor = RequisitePresetEditor;

})(this.BX.Crm = this.BX.Crm || {}, BX.Vue3, BX.UI.System, BX, BX.Main, BX.UI, BX.UI.System.Input.Vue, BX.UI.System.RadioButton, BX.UI.System.Checkbox, BX.Vue3.Components, BX.UI.System.Typography.Vue, BX.UI.EntitySelector);
//# sourceMappingURL=requisite-preset-editor.bundle.js.map

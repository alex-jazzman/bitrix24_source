/* eslint-disable */
this.BX = this.BX || {};
this.BX.Crm = this.BX.Crm || {};
this.BX.Crm.Settings = this.BX.Crm.Settings || {};
this.BX.Crm.Settings.Location = this.BX.Crm.Settings.Location || {};
(function (exports, main_core, ui_vue3, ui_designTokens, ui_designTokens_air, main_sidepanel, ui_iconSet_api_core, ui_iconSet_api_vue, ui_iconSet_outline, ui_system_input_vue, ui_system_menu_vue, ui_system_alert, ui_system_typography_vue, ui_vue3_components_button) {
	'use strict';

	function requiresApplyNavigation(draft) {
		return !draft.id || draft.external.some(row => row.id && row.removed || !row.id && !row.removed);
	}

	let nextListboxId = 0;
	function saleRegistry() {
		return window.BX;
	}
	class NativeParentSelector {
		#container;
		#selector;
		#controlId;
		#input;
		#clear;
		#pane;
		#variants;
		#listboxId;
		#observer;
		#nativeEvents = [];
		#isOpen = false;
		#onClearKeydown = event => {
			if (event.key !== 'Enter' && event.key !== ' ') {
				return;
			}
			event.preventDefault();
			this.#clear.click();
			this.#input.focus();
		};
		#onInputKeydown = event => {
			if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
				this.#syncOptions();
			}
		};
		constructor(host, options, onChange) {
			const container = document.getElementById(options.containerId);
			const registry = saleRegistry();
			const initialize = registry?.locationsDeferred?.[options.controlId];
			if (!container || !initialize) {
				throw new Error('Sale location selector is unavailable');
			}
			host.append(container);
			container.hidden = false;
			delete registry.locationsDeferred?.[options.controlId];
			initialize();
			const selector = registry.locationSelectors?.[options.controlId];
			if (!selector) {
				throw new Error('Sale location selector did not initialize');
			}
			this.#container = container;
			this.#selector = selector;
			this.#controlId = options.controlId;
			const input = container.querySelector('.bx-ui-sls-fake');
			const clear = container.querySelector('.bx-ui-sls-clear');
			const pane = container.querySelector('.bx-ui-sls-pane');
			const variants = container.querySelector('.bx-ui-sls-variants');
			if (!input || !clear || !pane || !variants) {
				throw new Error('Sale location selector controls are unavailable');
			}
			this.#input = input;
			this.#clear = clear;
			this.#pane = pane;
			this.#variants = variants;
			this.#listboxId = `crm-location-parent-listbox-${++nextListboxId}`;
			container.querySelector('.bx-ui-sls-route')?.setAttribute('aria-hidden', 'true');
			clear.setAttribute('role', 'button');
			clear.setAttribute('aria-label', clear.title);
			clear.tabIndex = 0;
			main_core.Event.bind(clear, 'keydown', this.#onClearKeydown);
			variants.id = this.#listboxId;
			variants.setAttribute('role', 'listbox');
			input.setAttribute('role', 'combobox');
			input.setAttribute('aria-autocomplete', 'list');
			input.setAttribute('aria-controls', this.#listboxId);
			input.setAttribute('aria-expanded', 'false');
			main_core.Event.bind(input, 'keydown', this.#onInputKeydown);
			const sync = () => onChange(String(selector.getValue() || '0'));
			this.#bindNative('after-select-item', sync);
			this.#bindNative('after-deselect-item', sync);
			this.#bindNative('after-page-display', () => this.#syncOptions());
			this.#bindNative('after-popup-toggled', open => {
				this.#isOpen = open === true;
				this.#syncOptions();
			});
			this.#observer = new MutationObserver(() => this.#syncOptions());
			this.#observer.observe(variants, {
				childList: true
			});
			this.#syncOptions();
		}
		destroy() {
			this.#observer.disconnect();
			main_core.Event.unbind(this.#clear, 'keydown', this.#onClearKeydown);
			main_core.Event.unbind(this.#input, 'keydown', this.#onInputKeydown);
			const registry = saleRegistry();
			for (const {
				name,
				callback
			} of this.#nativeEvents) {
				registry.removeCustomEvent(this.#selector, `bx-ui-sls-${name}`, callback);
			}
			this.#selector.hideDropdown();
			this.#selector.remove();
			if (registry?.locationSelectors?.[this.#controlId] === this.#selector) {
				delete registry.locationSelectors[this.#controlId];
			}
			this.#container.remove();
		}
		#bindNative(name, callback) {
			this.#selector.bindEvent(name, callback);
			this.#nativeEvents.push({
				name,
				callback
			});
		}
		#syncOptions() {
			const options = this.#variants.querySelectorAll('.bx-ui-sls-variant');
			let active = null;
			let index = 0;
			for (const option of options) {
				option.setAttribute('id', `${this.#listboxId}-option-${index++}`);
				option.setAttribute('role', 'option');
				const selected = this.#isOpen && main_core.Dom.hasClass(option, 'bx-ui-sls-variant-active');
				option.setAttribute('aria-selected', selected ? 'true' : 'false');
				if (selected) {
					active = option;
				}
			}
			this.#input.setAttribute('aria-expanded', this.#isOpen ? 'true' : 'false');
			if (this.#isOpen && active !== null && this.#pane.contains(active)) {
				this.#input.setAttribute('aria-activedescendant', active.id);
			} else {
				this.#input.removeAttribute('aria-activedescendant');
			}
		}
	}

	const simpleFields = new Set(['code', 'sort', 'parentId', 'typeId', 'latitude', 'longitude', 'names']);
	function buildSavePayload(draft) {
		return {
			...(draft.id ? {
				id: draft.id
			} : {}),
			fields: {
				...draft.fields,
				sort: String(draft.fields.sort).trim() || '100'
			},
			names: draft.names,
			external: draft.external.filter(row => row.id || !row.removed).map(row => ({
				...row
			}))
		};
	}
	class LocationSaveError extends Error {
		fieldErrors;
		generalErrors;
		constructor(errors) {
			super('Location save failed');
			this.fieldErrors = {};
			this.generalErrors = [];
			for (const error of errors) {
				const field = error.customData?.field;
				if (field && (simpleFields.has(field) || /^names\.[\w-]+\.name$/.test(field) || /^external\.[\w-]+\.(?:serviceId|xmlId)$/.test(field))) {
					this.fieldErrors[field] = error.message ?? '';
				} else {
					this.generalErrors.push(error.message ?? '');
				}
			}
		}
	}
	async function saveLocation(draft) {
		const payload = buildSavePayload(draft);
		try {
			const response = await main_core.ajax.runComponentAction('bitrix:crm.settings.location.details', 'save', {
				mode: 'class',
				json: payload
			});
			if (response.errors?.length) {
				throw new LocationSaveError(response.errors);
			}
			if (!response.data?.id || !response.data.editUrl) {
				throw new LocationSaveError([]);
			}
			return response.data;
		} catch (error) {
			if (error instanceof LocationSaveError) {
				throw error;
			}
			const actionErrors = error?.errors;
			throw new LocationSaveError(Array.isArray(actionErrors) ? actionErrors : []);
		}
	}

	function createDraft(bootstrap) {
		return {
			id: bootstrap.id,
			fields: {
				...bootstrap.fields,
				sort: String(bootstrap.fields.sort ?? '100')
			},
			names: Object.fromEntries(Object.entries(bootstrap.names).map(([language, name]) => [language, {
				...name
			}])),
			external: bootstrap.external.map(row => ({
				...row
			}))
		};
	}
	function validateDraft(draft) {
		const errors = {};
		const message = key => main_core.Loc.getMessage(`CRM_LOCATION_DETAILS_${key}`) ?? '';
		if (draft.fields.code.trim() === '') {
			errors.code = message('ERROR_REQUIRED');
		}
		if (String(draft.fields.typeId).trim() === '' || Number(draft.fields.typeId) <= 0) {
			errors.typeId = message('ERROR_REQUIRED');
		}
		const sort = String(draft.fields.sort ?? '').trim();
		if (sort !== '' && !/^(0|[1-9]\d*)$/.test(sort)) {
			errors.sort = message('ERROR_SORT');
		}
		for (const [field, limit] of [['latitude', 90], ['longitude', 180]]) {
			const value = String(draft.fields[field] ?? '').trim();
			if (value !== '' && (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(value) || Math.abs(Number(value)) > limit)) {
				errors[field] = message(`ERROR_${field.toUpperCase()}`);
			}
		}
		if (!Object.values(draft.names).some(name => name.name.trim() !== '')) {
			errors.names = message('ERROR_NAMES');
		}
		for (const row of draft.external) {
			if (row.removed) {
				continue;
			}
			if (String(row.serviceId).trim() === '') {
				errors[`external.${row.key}.serviceId`] = message('ERROR_REQUIRED');
			}
			if (row.xmlId.trim() === '') {
				errors[`external.${row.key}.xmlId`] = message('ERROR_REQUIRED');
			}
		}
		return errors;
	}
	function errorTab(field) {
		return field.startsWith('external.') ? 'external' : 'parameters';
	}

	let nextExternalKey = 0;
	let nextMenuId = 0;
	const EditorApp = ui_vue3.defineComponent({
		name: 'CrmSettingsLocationDetailsEditor',
		components: {
			BIcon: ui_iconSet_api_vue.BIcon,
			BInput: ui_system_input_vue.BInput,
			BMenu: ui_system_menu_vue.BMenu,
			Alert: ui_system_alert.Vue.Alert,
			HeadlineLg: ui_system_typography_vue.HeadlineLg,
			HeadlineSm: ui_system_typography_vue.HeadlineSm,
			TextSm: ui_system_typography_vue.TextSm,
			UiButton: ui_vue3_components_button.Button
		},
		props: {
			bootstrap: {
				type: Object,
				required: true
			},
			selector: {
				type: Object,
				required: true
			}
		},
		setup() {
			return {
				AirButtonStyle: ui_vue3_components_button.AirButtonStyle,
				AlertDesign: ui_system_alert.AlertDesign,
				ButtonSize: ui_vue3_components_button.ButtonSize,
				InputDesign: ui_system_input_vue.InputDesign,
				Outline: ui_iconSet_api_core.Outline
			};
		},
		data() {
			const bootstrap = this.bootstrap;
			return {
				draft: createDraft({
					id: bootstrap.id,
					fields: {
						code: String(bootstrap.fields.code ?? ''),
						sort: String(bootstrap.fields.sort ?? '100'),
						parentId: String(bootstrap.fields.parentId ?? ''),
						typeId: String(bootstrap.fields.typeId ?? ''),
						latitude: String(bootstrap.fields.latitude ?? ''),
						longitude: String(bootstrap.fields.longitude ?? '')
					},
					names: bootstrap.names,
					external: bootstrap.external.map(row => ({
						id: row.id,
						key: `saved-${row.id}`,
						serviceId: String(row.serviceId),
						xmlId: row.xmlId
					}))
				}),
				tab: 'parameters',
				errors: {},
				generalError: '',
				pending: '',
				attempted: false,
				menu: null,
				parentSelector: null
			};
		},
		computed: {
			visibleExternal() {
				return this.draft.external.filter(row => !row.removed);
			},
			selectedTypeTitle() {
				return this.bootstrap.typeOptions.find(type => String(type.id) === this.draft.fields.typeId)?.title ?? this.loc('TYPE_NOT_SELECTED');
			},
			menuOptions() {
				const isType = this.menu?.kind === 'type';
				const options = isType ? [{
					id: 0,
					title: this.loc('TYPE_NOT_SELECTED')
				}, ...this.bootstrap.typeOptions] : this.bootstrap.serviceOptions;
				const bindElement = this.resolveMenuTrigger(isType ? 'typeField' : `service-${this.menu?.key}`);
				const menuId = this.menu?.id ?? '';
				return {
					id: menuId,
					bindElement,
					role: 'listbox',
					items: options.map(option => ({
						id: String(option.id),
						dataset: {
							optionId: String(option.id)
						},
						title: 'title' in option ? option.title : option.code,
						onClick: () => this.handleSelectOption(String(option.id))
					})),
					closeOnItemClick: true,
					events: {
						onAfterShow: () => {
							this.prepareOptionsListbox(menuId, bindElement);
							this.focusFirstOption(menuId);
						},
						onClose: () => this.closeOptionsListbox(menuId),
						onDestroy: () => this.closeOptionsListbox(menuId)
					}
				};
			}
		},
		mounted() {
			const host = this.$refs.parentField;
			if (host) {
				this.parentSelector = ui_vue3.markRaw(new NativeParentSelector(host, this.selector, id => {
					this.draft.fields.parentId = id;
					this.revalidate();
				}));
			}
			this.syncControls();
		},
		updated() {
			this.syncControls();
		},
		beforeUnmount() {
			this.parentSelector?.destroy();
		},
		methods: {
			loc(key) {
				return main_core.Loc.getMessage(`CRM_LOCATION_DETAILS_${key}`) ?? '';
			},
			locWith(key, replacements) {
				return main_core.Loc.getMessage(`CRM_LOCATION_DETAILS_${key}`, replacements) ?? '';
			},
			fieldError(key) {
				return this.errors[key] ?? '';
			},
			serviceTitle(serviceId) {
				return this.bootstrap.serviceOptions.find(option => String(option.id) === serviceId)?.code ?? '';
			},
			handleFieldChange(key, value) {
				this.draft.fields[key] = value;
				this.revalidate();
			},
			handleNameChange(language, field, value) {
				this.draft.names[language][field] = value;
				this.revalidate();
			},
			handleExternalChange(row, value) {
				const draftRow = this.draft.external.find(item => item.key === row.key);
				if (draftRow) {
					draftRow.xmlId = value;
				}
				this.revalidate();
			},
			revalidate() {
				if (this.attempted) {
					this.errors = validateDraft(this.draft);
				}
			},
			selectTab(tab) {
				this.tab = tab;
				this.menu = null;
			},
			async handleTabKeydown(event) {
				const active = event.target.closest('[role="tab"]');
				if (!active) {
					return;
				}
				let next = null;
				switch (event.key) {
					case 'ArrowRight':
					case 'ArrowLeft':
						next = this.tab === 'parameters' ? 'external' : 'parameters';
						break;
					case 'Home':
						next = 'parameters';
						break;
					case 'End':
						next = 'external';
						break;
					default:
						return;
				}
				event.preventDefault();
				this.selectTab(next);
				await this.$nextTick();
				this.$refs[next === 'parameters' ? 'parametersTab' : 'externalTab']?.querySelector('button')?.focus({
					preventScroll: true
				});
			},
			showMenu(kind, key) {
				nextMenuId += 1;
				this.menu = this.menu?.kind === kind && this.menu.key === key ? null : {
					kind,
					key,
					id: `crm-location-details-options-menu-${nextMenuId}`
				};
			},
			resolveMenuTrigger(ref) {
				const value = this.$refs[ref];
				return (Array.isArray(value) ? value[0] : value) ?? null;
			},
			menuTrigger() {
				if (!this.menu) {
					return null;
				}
				const ref = this.menu.kind === 'type' ? 'typeField' : `service-${this.menu.key}`;
				return this.resolveMenuTrigger(ref);
			},
			dismissOptionsListbox() {
				const trigger = this.menuTrigger();
				this.menu = null;
				this.$nextTick(() => trigger?.focus({
					preventScroll: true
				}));
			},
			prepareOptionsListbox(menuId, trigger) {
				const container = document.getElementById(menuId);
				trigger?.setAttribute('aria-haspopup', 'listbox');
				const selected = this.menu?.kind === 'type' ? this.draft.fields.typeId : this.draft.external.find(row => row.key === this.menu?.key)?.serviceId;
				for (const option of container?.querySelectorAll('.ui-popup-menu-item-action') ?? []) {
					option.setAttribute('role', 'option');
					option.setAttribute('aria-selected', String(option.dataset.optionId === selected));
				}
				if (container) {
					main_core.Event.bind(container, 'keydown', this.handleOptionsKeydown, true);
				}
			},
			focusFirstOption(menuId) {
				document.getElementById(menuId)?.querySelector('[role="option"]')?.focus({
					preventScroll: true
				});
			},
			closeOptionsListbox(menuId) {
				const container = document.getElementById(menuId);
				if (container) {
					main_core.Event.unbind(container, 'keydown', this.handleOptionsKeydown, true);
				}
				if (this.menu?.id === menuId) {
					this.menu = null;
				}
			},
			handleOptionsKeydown(event) {
				const container = event.currentTarget;
				const options = [...(container?.querySelectorAll('[role="option"]') ?? [])];
				if (options.length === 0) {
					return;
				}
				const current = options.indexOf(document.activeElement);
				let next = current;
				switch (event.key) {
					case 'ArrowDown':
						next = (current + 1) % options.length;
						break;
					case 'ArrowUp':
						next = (current - 1 + options.length) % options.length;
						break;
					case 'Home':
						next = 0;
						break;
					case 'End':
						next = options.length - 1;
						break;
					case 'PageUp':
						next = 0;
						break;
					case 'PageDown':
						next = options.length - 1;
						break;
					case 'Enter':
					case ' ':
						event.preventDefault();
						event.stopImmediatePropagation();
						options[current]?.click();
						return;
					case 'Escape':
						event.preventDefault();
						event.stopImmediatePropagation();
						this.dismissOptionsListbox();
						return;
					default:
						return;
				}
				event.preventDefault();
				event.stopImmediatePropagation();
				options[next]?.focus({
					preventScroll: true
				});
			},
			handleSelectOption(value) {
				const trigger = this.menuTrigger();
				if (this.menu?.kind === 'type') {
					this.draft.fields.typeId = value;
				} else if (this.menu?.kind === 'service') {
					const row = this.draft.external.find(item => item.key === this.menu?.key);
					if (row) {
						row.serviceId = value;
					}
				}
				this.menu = null;
				this.revalidate();
				this.$nextTick(() => trigger?.focus({
					preventScroll: true
				}));
			},
			addExternal() {
				if (this.bootstrap.serviceOptions.length === 0) {
					return;
				}
				nextExternalKey += 1;
				this.draft.external.push({
					key: `new-${nextExternalKey}`,
					serviceId: '',
					xmlId: ''
				});
				this.revalidate();
			},
			async deleteExternal(row) {
				const visible = this.visibleExternal;
				const position = visible.findIndex(item => item.key === row.key);
				const focusKey = visible[position + 1]?.key ?? visible[position - 1]?.key;
				if (row.id) {
					const draftRow = this.draft.external.find(item => item.key === row.key);
					if (draftRow) {
						draftRow.removed = true;
					}
				} else {
					this.draft.external = this.draft.external.filter(item => item !== row);
				}
				this.revalidate();
				await this.$nextTick();
				const nextTrigger = [...this.$el.querySelectorAll('.crm-location-details__select-trigger[data-external-key]')].find(element => element.dataset.externalKey === focusKey);
				const addButton = this.$el.querySelector('[data-testid="location-external-add"]');
				(nextTrigger ?? addButton)?.focus({
					preventScroll: true
				});
			},
			syncControls() {
				for (const wrapper of this.$el.querySelectorAll('[data-field-key]')) {
					const key = wrapper.dataset.fieldKey ?? '';
					const selectTrigger = wrapper.querySelector('.crm-location-details__select-trigger');
					const input = wrapper.querySelector(key === 'parentId' ? '.bx-sls input.bx-ui-sls-fake' : 'input, textarea');
					if (input) {
						if (selectTrigger) {
							input.tabIndex = -1;
							input.setAttribute('aria-hidden', 'true');
							input.removeAttribute('data-testid');
						}
						const label = wrapper.querySelector('.ui-system-input-label:not(.--error)')?.textContent?.trim();
						const language = wrapper.closest('.crm-location-details__language')?.querySelector('.crm-location-details__language-title')?.textContent?.trim();
						if (label) {
							input.setAttribute('aria-label', language ? this.locWith('ARIA_NAME_LANGUAGE', {
								'#LANGUAGE#': language
							}) : label);
						}
						if (key === 'parentId') {
							input.id = 'crm-location-parent-input';
						}
						let marker = `location-field-${key.toLowerCase()}`;
						if (key.startsWith('names.')) {
							marker = `location-field-name-${key.split('.')[1]}`;
						} else if (key.startsWith('external.')) {
							marker = key.endsWith('serviceId') ? 'location-external-service' : 'location-external-code';
						} else if (key === 'typeId') {
							marker = 'location-field-type';
						}
						if (!selectTrigger && key !== 'parentId') {
							input.dataset.testid = marker;
						}
						if (!selectTrigger) {
							input.setAttribute('aria-invalid', this.errors[key] ? 'true' : 'false');
						}
					}
					selectTrigger?.setAttribute('aria-invalid', this.errors[key] ? 'true' : 'false');
					const error = wrapper.querySelector('.ui-system-input-label.--error');
					if (error) {
						error.id = `crm-location-error-${key.replaceAll('.', '-')}`;
						(selectTrigger ?? input)?.setAttribute('aria-describedby', error.id);
						error.dataset.testid = key.startsWith('external.') ? `location-external-${key.endsWith('serviceId') ? 'service' : 'code'}-error` : `location-field-${key === 'typeId' ? 'type' : key}-error`;
					} else {
						(selectTrigger ?? input)?.removeAttribute('aria-describedby');
					}
				}
				for (const [tab, ref] of [['parameters', 'parametersTab'], ['external', 'externalTab']]) {
					const button = this.$refs[ref]?.querySelector('button');
					button?.setAttribute('role', 'tab');
					button?.setAttribute('id', `crm-location-tab-${tab}`);
					button?.setAttribute('aria-controls', `crm-location-panel-${tab}`);
					button?.setAttribute('aria-selected', String(this.tab === tab));
					if (button) {
						button.tabIndex = this.tab === tab ? 0 : -1;
					}
				}
			},
			async revealFirstError() {
				const fields = Object.keys(this.errors);
				const first = fields.find(field => errorTab(field) !== this.tab) ?? fields[0];
				if (!first) {
					return;
				}
				this.tab = errorTab(first);
				await this.$nextTick();
				const key = first === 'names' ? 'names' : first;
				const wrapper = [...this.$el.querySelectorAll('[data-field-key]')].find(element => element.dataset.fieldKey === key);
				wrapper?.scrollIntoView({
					block: 'nearest'
				});
				wrapper?.querySelector('.crm-location-details__select-trigger, .bx-ui-sls-fake, input, button')?.focus({
					preventScroll: true
				});
			},
			async submit(action) {
				if (this.pending) {
					return;
				}
				this.attempted = true;
				this.errors = validateDraft(this.draft);
				this.generalError = '';
				if (Object.keys(this.errors).length > 0) {
					await this.revealFirstError();
					return;
				}
				this.pending = action;
				try {
					const navigateAfterApply = requiresApplyNavigation(this.draft);
					const result = await saveLocation(this.draft);
					this.draft.id = result.id;
					this.draft.fields.sort = String(this.draft.fields.sort).trim() || '100';
					const slider = main_sidepanel.SidePanel.Instance.getSliderByWindow(window);
					slider?.getData().set('changed', true);
					if (action === 'save') {
						if (slider) {
							slider.close();
						} else {
							window.location.assign(this.returnUrl());
						}
					} else if (navigateAfterApply) {
						const url = new URL(result.editUrl, window.location.href);
						if (url.origin === window.location.origin) {
							for (const parameter of ['IFRAME', 'IFRAME_TYPE']) {
								const value = new URLSearchParams(window.location.search).get(parameter);
								if (value) {
									url.searchParams.set(parameter, value);
								}
							}
							window.location.assign(url.toString());
						}
					}
				} catch (error) {
					if (error instanceof LocationSaveError) {
						this.errors = error.fieldErrors;
						this.generalError = error.generalErrors.join(' ') || this.loc('ERROR_SAVE');
						if (Object.keys(this.errors).length > 0) {
							await this.revealFirstError();
						}
					} else {
						this.generalError = this.loc('ERROR_SAVE');
					}
				} finally {
					this.pending = '';
				}
			},
			returnUrl() {
				const value = this.bootstrap.urls.returnUrl || this.bootstrap.urls.listUrl;
				const url = new URL(value, window.location.href);
				return url.origin === window.location.origin ? url.toString() : this.bootstrap.urls.listUrl;
			},
			cancel() {
				if (this.pending) {
					return;
				}
				const slider = main_sidepanel.SidePanel.Instance.getSliderByWindow(window);
				if (slider) {
					slider.close();
				} else {
					window.location.assign(this.returnUrl());
				}
			}
		},
		template: `
		<main class="crm-location-details --ui-context-content-light" data-testid="location-details"
			:data-mode="draft.id ? 'edit' : 'add'">
			<div class="crm-location-details__shell">
				<header class="crm-location-details__header">
					<HeadlineLg tag="h1">{{ loc(draft.id ? 'TITLE_EDIT' : 'TITLE_ADD') }}</HeadlineLg>
				</header>
				<nav class="crm-location-details__tabs" role="tablist" :aria-label="loc('ARIA_TABS')"
					@keydown="handleTabKeydown">
					<span ref="parametersTab"><UiButton :text="loc('TAB_PARAMETERS')" :size="ButtonSize.SMALL"
						:style="tab === 'parameters' ? AirButtonStyle.SELECTION : AirButtonStyle.PLAIN_NO_ACCENT"
						:dataset="{ testid: 'location-tab-parameters' }" @click="selectTab('parameters')"/></span>
					<span ref="externalTab"><UiButton :text="loc('TAB_EXTERNAL')" :size="ButtonSize.SMALL"
						:style="tab === 'external' ? AirButtonStyle.SELECTION : AirButtonStyle.PLAIN_NO_ACCENT"
						:dataset="{ testid: 'location-tab-external' }" @click="selectTab('external')"/></span>
				</nav>
				<div class="crm-location-details__card">
					<div class="crm-location-details__content" data-testid="location-details-content">
						<div v-show="tab === 'parameters'" id="crm-location-panel-parameters" role="tabpanel"
							aria-labelledby="crm-location-tab-parameters" tabindex="0">
							<section class="crm-location-details__section">
								<HeadlineSm tag="h2" accent>{{ loc('SECTION_MAIN') }}</HeadlineSm>
								<div class="crm-location-details__grid">
					<BInput :model-value="draft.id ? String(draft.id) : ''"
						:label="loc('FIELD_ID')" :aria-label="loc('FIELD_ID')"
						:design="InputDesign.Disabled" readonly/>
									<div data-field-key="code"><BInput :model-value="draft.fields.code"
										:label="loc('FIELD_CODE')" :error="fieldError('code')" required stretched
										@update:model-value="handleFieldChange('code', $event)"/></div>
									<div data-field-key="sort"><BInput :model-value="draft.fields.sort"
										:label="loc('FIELD_SORT')" :error="fieldError('sort')" stretched
										@update:model-value="handleFieldChange('sort', $event)"/></div>
									<div class="crm-location-details__parent" data-field-key="parentId">
										<label class="ui-system-input-label" for="crm-location-parent-input">
											{{ loc('FIELD_PARENT') }}
										</label>
										<div ref="parentField" class="crm-location-details__parent-native"
											data-testid="location-field-parent"></div>
										<div v-if="fieldError('parentId')" class="ui-system-input-label --error">
											{{ fieldError('parentId') }}
										</div>
									</div>
									<div data-field-key="typeId" class="crm-location-details__select-field">
										<BInput :model-value="selectedTypeTitle" :label="loc('FIELD_TYPE')"
											:error="fieldError('typeId')" required dropdown clickable stretched/>
										<button ref="typeField" type="button" class="crm-location-details__select-trigger"
											data-testid="location-field-type"
											:aria-label="selectedTypeTitle
												? locWith('ARIA_TYPE_VALUE', { '#VALUE#': selectedTypeTitle }) : loc('FIELD_TYPE')"
											aria-haspopup="listbox" :aria-expanded="String(menu?.kind === 'type')"
											:aria-controls="menu?.kind === 'type' ? menu.id : null"
											@click="showMenu('type')"></button>
										<BMenu v-if="menu?.kind === 'type'" :options="menuOptions"/>
									</div>
								</div>
							</section>
							<section class="crm-location-details__section">
								<HeadlineSm tag="h2" accent>{{ loc('SECTION_GEO') }}</HeadlineSm>
								<div class="crm-location-details__grid">
									<div data-field-key="latitude"><BInput :model-value="draft.fields.latitude"
										:label="loc('FIELD_LATITUDE')" :error="fieldError('latitude')" stretched
										@update:model-value="handleFieldChange('latitude', $event)"/></div>
									<div data-field-key="longitude"><BInput :model-value="draft.fields.longitude"
										:label="loc('FIELD_LONGITUDE')" :error="fieldError('longitude')" stretched
										@update:model-value="handleFieldChange('longitude', $event)"/></div>
								</div>
							</section>
							<section class="crm-location-details__section" data-field-key="names"
								aria-labelledby="crm-location-names-title"
								:aria-describedby="fieldError('names') ? 'crm-location-names-description' : null">
								<HeadlineSm id="crm-location-names-title" tag="h2" accent>{{ loc('SECTION_NAMES') }}</HeadlineSm>
								<div v-if="fieldError('names')" id="crm-location-names-description" role="alert"
									class="crm-location-details__names-message crm-location-details__names-alert"
									data-testid="location-field-names-error">
									<BIcon class="crm-location-details__alert-icon" :name="Outline.ALERT" :size="20"
										color="var(--ui-color-accent-main-alert)" aria-hidden="true"/>
									<Alert :design="AlertDesign.tintedAlert" class="crm-location-details__alert">
										<TextSm class="crm-location-details__alert-text">{{ fieldError('names') }}</TextSm>
									</Alert>
								</div>
								<div v-for="language in bootstrap.languages" :key="language.id" class="crm-location-details__language">
									<TextSm tag="div" class="crm-location-details__language-title">{{ language.title }}</TextSm>
									<div class="crm-location-details__grid">
										<div :data-field-key="'names.' + language.id + '.name'"><BInput
											:model-value="draft.names[String(language.id)]?.name || ''" :label="loc('FIELD_NAME')"
											:error="fieldError('names.' + language.id + '.name')" stretched
											@update:model-value="handleNameChange(String(language.id), 'name', $event)"/></div>
						<BInput :model-value="draft.names[String(language.id)]?.shortName || ''"
							:label="loc('FIELD_SHORT_NAME')"
							:aria-label="locWith('ARIA_SHORT_NAME_LANGUAGE', { '#LANGUAGE#': language.title })" stretched
											@update:model-value="handleNameChange(String(language.id), 'shortName', $event)"/>
									</div>
								</div>
							</section>
						</div>
						<div v-show="tab === 'external'" id="crm-location-panel-external" role="tabpanel"
							aria-labelledby="crm-location-tab-external" tabindex="0">
							<section class="crm-location-details__section">
								<HeadlineSm tag="h2" accent>{{ loc('SECTION_EXTERNAL') }}</HeadlineSm>
								<TextSm v-if="visibleExternal.length === 0" tag="p" class="crm-location-details__empty">
									{{ loc(bootstrap.serviceOptions.length ? 'EXTERNAL_EMPTY' : 'EXTERNAL_UNAVAILABLE') }}
								</TextSm>
								<div v-for="row in visibleExternal" :key="row.key" class="crm-location-details__external-row"
									data-testid="location-external-row">
									<div :data-field-key="'external.' + row.key + '.serviceId'"
										class="crm-location-details__select-field">
										<BInput :model-value="serviceTitle(row.serviceId)" :label="loc('FIELD_SERVICE')"
											:error="fieldError('external.' + row.key + '.serviceId')" clickable dropdown stretched/>
										<button :ref="'service-' + row.key" type="button"
											class="crm-location-details__select-trigger" :data-external-key="row.key"
											data-testid="location-external-service"
											:aria-label="serviceTitle(row.serviceId)
												? locWith('ARIA_SERVICE_VALUE', { '#VALUE#': serviceTitle(row.serviceId) })
												: loc('FIELD_SERVICE')"
											aria-haspopup="listbox"
											:aria-expanded="String(menu?.kind === 'service' && menu.key === row.key)"
											:aria-controls="menu?.kind === 'service' && menu.key === row.key ? menu.id : null"
											@click="showMenu('service', row.key)"></button>
										<BMenu v-if="menu?.kind === 'service' && menu.key === row.key"
											:options="menuOptions"/></div>
									<div :data-field-key="'external.' + row.key + '.xmlId'"><BInput
										:model-value="row.xmlId" :label="loc('FIELD_EXTERNAL_CODE')"
										:error="fieldError('external.' + row.key + '.xmlId')" stretched
										@update:model-value="handleExternalChange(row, $event)"/></div>
									<UiButton :text="loc('DELETE')" :left-icon="Outline.TRASHCAN" :size="ButtonSize.SMALL"
										:style="AirButtonStyle.PLAIN_NO_ACCENT" :dataset="{ testid: 'location-external-delete' }"
										@click="deleteExternal(row)"/>
								</div>
								<UiButton :text="loc('ADD')" :left-icon="Outline.PLUS_M"
									:style="AirButtonStyle.OUTLINE_ACCENT_2" :disabled="bootstrap.serviceOptions.length === 0"
									:dataset="{ testid: 'location-external-add' }" @click="addExternal"/>
							</section>
						</div>
					</div>
				</div>
			</div>
			<footer class="crm-location-details__footer">
				<div class="crm-location-details__actions">
					<UiButton :text="loc('SAVE')" :style="AirButtonStyle.FILLED" :loading="pending === 'save'"
						:disabled="Boolean(pending)" :dataset="{ testid: 'location-action-save' }" @click="submit('save')"/>
					<UiButton :text="loc('CANCEL')" :style="AirButtonStyle.PLAIN_NO_ACCENT" :disabled="Boolean(pending)"
						:dataset="{ testid: 'location-action-cancel' }" @click="cancel"/>
				</div>
				<div class="crm-location-details__footer-right">
					<TextSm v-if="generalError" tag="div" class="crm-location-details__error"
						role="alert" data-testid="location-details-error">{{ generalError }}</TextSm>
					<UiButton :text="loc('APPLY')" :style="AirButtonStyle.OUTLINE_ACCENT_2"
						:loading="pending === 'apply'" :disabled="Boolean(pending)"
						:dataset="{ testid: 'location-action-apply' }" @click="submit('apply')"/>
				</div>
			</footer>
		</main>
	`
	});

	function mount(container, bootstrap, selector) {
		const updateHeight = () => {
			main_core.Dom.style(container, 'height', `${Math.max(0, window.innerHeight - container.getBoundingClientRect().top)}px`);
		};
		updateHeight();
		main_core.Event.bind(window, 'resize', updateHeight);
		ui_vue3.BitrixVue.createApp(EditorApp, {
			bootstrap,
			selector
		}).mount(container);
	}

	exports.mount = mount;

})(this.BX.Crm.Settings.Location.Details = this.BX.Crm.Settings.Location.Details || {}, BX, BX.Vue3, window, window, BX.SidePanel, BX.UI.IconSet, BX.UI.IconSet, window, BX.UI.System.Input.Vue, BX.UI.System.Menu, BX.UI.System.Alert, BX.UI.System.Typography.Vue, BX.Vue3.Components);
//# sourceMappingURL=details.bundle.js.map

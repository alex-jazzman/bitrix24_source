/* eslint-disable */
this.BX = this.BX || {};
(function (exports, ui_vue3, ui_vue3_mixins_locMixin, main_core, ui_a11y, ui_system_alert, ui_system_alert_vue, ui_system_checkbox_vue, ui_system_label, ui_system_label_vue, ui_system_skeleton_vue, ui_system_typography_vue, ui_vue3_components_button, ui_buttons_icons, ui_system_chip_vue, ui_system_input_vue, ui_system_menu_vue, ui_iconSet_api_vue, ui_iconSet_outline, ui_vue3_components_avatar, ui_buttons, ui_system_dialog, ui_system_typography, ui_system_radiobutton_vue, ui_system_checkbox, ui_system_radiobutton, main_core_events, main_sidepanel, ui_notification) {
	'use strict';

	const GLOBAL_PREFIX$1 = 'global';
	const FormatChips = ui_vue3.defineComponent({
		name: 'DiskRestrictionsSettingsFormatChips',
		components: {
			Chip: ui_system_chip_vue.Chip
		},
		props: {
			policy: {
				type: Object,
				required: true
			},
			testIdPrefix: {
				type: String,
				default: GLOBAL_PREFIX$1
			},
			idPrefix: {
				type: String,
				default: GLOBAL_PREFIX$1
			},
			disabled: {
				type: Boolean,
				default: false
			}
		},
		setup() {
			return {
				ChipDesign: ui_system_chip_vue.ChipDesign,
				ChipSize: ui_system_chip_vue.ChipSize
			};
		},
		data() {
			return {
				chipElements: ui_vue3.markRaw(new Map())
			};
		},
		computed: {
			listId() {
				return `disk-restrictions-settings-formats-${this.idPrefix}-chips`;
			}
		},
		methods: {
			testId(name) {
				return this.testIdPrefix === GLOBAL_PREFIX$1 ? `disk-restrictions-formats-${name}` : `disk-restrictions-formats-${this.testIdPrefix}-${name}`;
			},
			chipLabel(extension) {
				return main_core.Loc.getMessage('DISK_RESTRICTIONS_SETTINGS_FORMATS_CHIP_ARIA', {
					'#EXTENSION#': extension
				}) ?? '';
			},
			handleKeydown(extension, event) {
				if (this.disabled || event.key !== 'Delete' && event.key !== 'Backspace') {
					return;
				}
				event.preventDefault();
				this.handleClear(extension);
			},
			handleClear(extension) {
				const heldFocus = this.holdsFocus(extension);
				const successor = this.successorOf(extension);
				this.policy.removeExtension(extension);
				ui_a11y.LiveAnnouncer.announce(main_core.Loc.getMessage('DISK_RESTRICTIONS_SETTINGS_FORMATS_REMOVED_ANNOUNCE', {
					'#ITEM#': extension
				}) ?? '');
				if (heldFocus && successor !== null) {
					this.moveFocusTo(successor);
				}
			},
			rememberChip(extension, chip) {
				const element = chip?.$el;
				if (element instanceof HTMLElement) {
					this.chipElements.set(extension, element);
					return;
				}
				this.chipElements.delete(extension);
			},
			holdsFocus(extension) {
				const chip = this.chipElements.get(extension);
				return chip !== undefined && chip.contains(document.activeElement);
			},
			successorOf(extension) {
				const index = this.policy.extensions.indexOf(extension);
				if (index < 0) {
					return null;
				}
				return this.policy.extensions[index + 1] ?? this.policy.extensions[index - 1] ?? null;
			},
			moveFocusTo(extension) {
				void this.$nextTick(() => {
					this.chipElements.get(extension)?.focus();
				});
			}
		},
		template: `
		<div
			class="disk-restrictions-settings-format-chips"
			:class="{ '--empty': policy.extensions.length === 0 }"
			:id="listId"
			role="list"
			:data-testid="testId('chips-box')"
		>
			<Chip
				v-for="extension in policy.extensions"
				:key="extension"
				:ref="(chip) => rememberChip(extension, chip)"
				:text="extension"
				:design="disabled ? ChipDesign.Disabled : ChipDesign.Tinted"
				:size="ChipSize.Md"
				:withClear="!disabled"
				role="listitem"
				:aria-label="chipLabel(extension)"
				:data-testid="testId('chip-' + extension)"
				@clear="handleClear(extension)"
				@keydown="handleKeydown(extension, $event)"
			/>
		</div>
	`
	});

	class FormatPolicy {
		snapshot = null;
		extensions = [];
		presets = [];
		blockNoExtension = false;
		presetMap = [];
		manualExtensions = [];
		setPresetMap(presetMap) {
			this.presetMap = presetMap;
		}
		applySnapshot(snapshot) {
			const known = snapshot.presets.filter(presetId => findPreset(this.presetMap, presetId) !== null);
			const presets = keepPresetsStillInList(this.presetMap, known, snapshot.extensions);
			this.snapshot = {
				...snapshot,
				presets
			};
			this.extensions = [...snapshot.extensions];
			this.presets = [...presets];
			this.blockNoExtension = snapshot.blockNoExtension;
			this.manualExtensions = [];
		}
		setBlockNoExtension(value) {
			this.blockNoExtension = value;
		}
		addExtensions(rawExtensions) {
			const extensions = rawExtensions.map(rawExtension => normalizeExtension(rawExtension)).filter(extension => extension !== '');
			if (extensions.length === 0) {
				return;
			}
			this.extensions = mergeUnique(this.extensions, extensions);
			this.manualExtensions = mergeUnique(this.manualExtensions, extensions);
		}
		removeExtension(rawExtension) {
			const extension = normalizeExtension(rawExtension);
			this.extensions = this.extensions.filter(item => item !== extension);
			this.manualExtensions = this.manualExtensions.filter(item => item !== extension);
			this.presets = keepPresetsStillInList(this.presetMap, this.presets, this.extensions);
		}
		selectPreset(presetId) {
			if (this.presets.includes(presetId) || findPreset(this.presetMap, presetId) === null) {
				return;
			}
			this.presets = [...this.presets, presetId];
			this.extensions = mergeUnique(this.extensions, getPresetExtensions(this.presetMap, presetId));
		}
		deselectPreset(presetId) {
			if (!this.presets.includes(presetId)) {
				return;
			}
			this.presets = this.presets.filter(item => item !== presetId);
			const kept = new Set(this.manualExtensions);
			this.presets.forEach(id => {
				getPresetExtensions(this.presetMap, id).forEach(extension => kept.add(extension));
			});
			const removed = new Set(getPresetExtensions(this.presetMap, presetId).filter(extension => !kept.has(extension)));
			this.extensions = this.extensions.filter(extension => !removed.has(extension));
		}
		isDirty() {
			if (this.snapshot === null) {
				return false;
			}
			return !holdsSameItems$1(this.extensions, this.snapshot.extensions) || !holdsSameItems$1(this.presets, this.snapshot.presets) || this.blockNoExtension !== this.snapshot.blockNoExtension;
		}
		isEmpty() {
			return this.extensions.length === 0 && !this.blockNoExtension;
		}
	}
	function normalizeExtension(rawExtension) {
		return rawExtension.trim().toLowerCase().replace(/^\.+/, '');
	}
	function findPreset(presetMap, presetId) {
		return presetMap.find(preset => preset.id === presetId) ?? null;
	}
	function getPresetExtensions(presetMap, presetId) {
		return (findPreset(presetMap, presetId)?.extensions ?? []).map(extension => normalizeExtension(extension));
	}
	function keepPresetsStillInList(presetMap, presets, extensions) {
		const list = new Set(extensions);
		const kept = presets.filter(presetId => getPresetExtensions(presetMap, presetId).some(extension => list.has(extension)));
		return kept.length === presets.length ? presets : kept;
	}
	function mergeUnique(list, added) {
		const merged = [...list];
		added.forEach(item => {
			if (!merged.includes(item)) {
				merged.push(item);
			}
		});
		return merged.length === list.length ? list : merged;
	}
	function holdsSameItems$1(left, right) {
		if (left.length !== right.length) {
			return false;
		}
		const known = new Set(right);
		return left.every(item => known.has(item));
	}

	function parseExtensionList(rawExtensions) {
		return rawExtensions.split(',').map(rawExtension => normalizeExtension(rawExtension)).filter(extension => extension !== '');
	}

	const PRESET_PREVIEW_LIMIT = 5;
	const PRESET_SEPARATOR = ' \u00B7 ';
	const GLOBAL_PREFIX = 'global';
	const FormatInput = ui_vue3.defineComponent({
		name: 'DiskRestrictionsSettingsFormatInput',
		components: {
			BInput: ui_system_input_vue.BInput,
			BMenu: ui_system_menu_vue.BMenu
		},
		props: {
			policy: {
				type: Object,
				required: true
			},
			hintId: {
				type: String,
				default: ''
			},
			testIdPrefix: {
				type: String,
				default: GLOBAL_PREFIX
			},
			idPrefix: {
				type: String,
				default: GLOBAL_PREFIX
			},
			disabled: {
				type: Boolean,
				default: false
			}
		},
		setup() {
			return {
				InputDesign: ui_system_input_vue.InputDesign
			};
		},
		data() {
			return {
				value: '',
				isMenuShown: false,
				isMenuOpenedByKeyboard: false,
				isMenuPointerDown: false,
				menuId: newMenuId(this.idPrefix)
			};
		},
		computed: {
			menuOptions() {
				this.getField();
				const inputWrapper = this.getInputWrapper();
				return {
					bindElement: inputWrapper ?? undefined,
					width: this.isMenuShown ? inputWrapper?.offsetWidth : undefined,
					ariaLabel: main_core.Loc.getMessage('DISK_RESTRICTIONS_SETTINGS_FORMATS_PRESETS_ARIA') ?? '',
					focusTrap: this.isMenuOpenedByKeyboard ? undefined : false,
					items: this.presetItems
				};
			},
			presetItems() {
				return this.policy.presetMap.map(preset => {
					const composition = this.describeComposition(preset);
					const title = preset.title === '' ? composition : preset.title;
					return {
						id: preset.id,
						dataset: {
							testid: this.testId(`preset-${preset.id}`)
						},
						title,
						subtitle: title === composition ? '' : composition,
						isSelected: this.policy.presets.includes(preset.id),
						onClick: () => this.togglePreset(preset.id)
					};
				});
			}
		},
		watch: {
			isMenuShown() {
				this.syncListState();
			}
		},
		mounted() {
			const field = this.getField();
			if (field !== null && this.hintId !== '') {
				field.setAttribute('aria-describedby', this.hintId);
			}
			this.syncListState();
			main_core.Event.bind(document, 'pointerdown', this.handleDocumentPointerDown);
		},
		unmounted() {
			main_core.Event.unbind(document, 'pointerdown', this.handleDocumentPointerDown);
		},
		updated() {
			this.syncListState();
		},
		methods: {
			testId(name) {
				return formatsTestId(this.testIdPrefix, name);
			},
			getInputWrapper() {
				return this.$refs.input?.$el ?? null;
			},
			getField() {
				return this.getInputWrapper()?.querySelector('input') ?? null;
			},
			syncListState() {
				const field = this.getField();
				if (field === null) {
					return;
				}
				const inputWrapper = this.getInputWrapper();
				inputWrapper?.removeAttribute('aria-haspopup');
				inputWrapper?.removeAttribute('aria-expanded');
				inputWrapper?.removeAttribute('aria-controls');
				field.setAttribute('role', 'combobox');
				field.setAttribute('aria-haspopup', 'menu');
				field.setAttribute('aria-expanded', this.isMenuShown ? 'true' : 'false');
				if (this.isMenuShown) {
					field.setAttribute('aria-controls', this.menuId);
					return;
				}
				field.removeAttribute('aria-controls');
			},
			describeComposition(preset) {
				const shown = preset.extensions.slice(0, PRESET_PREVIEW_LIMIT).join(PRESET_SEPARATOR);
				const rest = preset.extensions.length - PRESET_PREVIEW_LIMIT;
				if (rest <= 0) {
					return shown;
				}
				return main_core.Loc.getMessage('DISK_RESTRICTIONS_SETTINGS_FORMATS_PRESET_MORE', {
					'#EXTENSIONS#': shown,
					'#COUNT#': String(rest)
				}) ?? '';
			},
			togglePreset(presetId) {
				if (this.policy.presets.includes(presetId)) {
					this.policy.deselectPreset(presetId);
				} else {
					this.policy.selectPreset(presetId);
				}
				this.hideMenu();
			},
			handleValueChange(value) {
				const lastSeparator = value.lastIndexOf(',');
				this.addExtensions(parseExtensionList(value.slice(0, lastSeparator + 1)));
				this.value = normalizeExtension(value.slice(lastSeparator + 1));
				if (value.trim() !== '') {
					this.hideMenu();
				}
			},
			addExtensions(rawExtensions) {
				if (rawExtensions.length === 0) {
					return;
				}
				const known = new Set(this.policy.extensions);
				this.policy.addExtensions(rawExtensions);
				const added = this.policy.extensions.filter(extension => !known.has(extension));
				if (added.length === 0) {
					return;
				}
				ui_a11y.LiveAnnouncer.announce(main_core.Loc.getMessage('DISK_RESTRICTIONS_SETTINGS_FORMATS_ADDED_ANNOUNCE', {
					'#ITEMS#': added.join(', ')
				}) ?? '');
			},
			handleInput(event) {
				const field = event.target;
				if (field.value !== this.value) {
					field.value = this.value;
				}
			},
			handleKeydown(event) {
				if (this.disabled) {
					return;
				}
				if (event.key === 'Enter') {
					this.commitValue();
					return;
				}
				if (event.key !== 'ArrowDown') {
					return;
				}
				event.preventDefault();
				if (this.isMenuShown && !this.isMenuOpenedByKeyboard) {
					this.reopenMenuForKeyboard();
					return;
				}
				this.isMenuOpenedByKeyboard = true;
				this.isMenuShown = true;
			},
			reopenMenuForKeyboard() {
				this.isMenuShown = false;
				void this.$nextTick(() => {
					this.menuId = newMenuId(this.idPrefix);
					this.isMenuOpenedByKeyboard = true;
					this.isMenuShown = true;
				});
			},
			handlePaste(event) {
				const pasted = event.clipboardData?.getData('text') ?? '';
				if (!pasted.includes(',')) {
					return;
				}
				event.preventDefault();
				this.addExtensions(parseExtensionList(this.value + pasted));
				this.value = '';
				this.hideMenu();
			},
			handleClick() {
				if (this.disabled) {
					return;
				}
				this.isMenuOpenedByKeyboard = false;
				this.isMenuShown = true;
			},
			handleMenuClose() {
				this.hideMenu();
			},
			handleDocumentPointerDown(event) {
				const menu = document.getElementById(this.menuId);
				this.isMenuPointerDown = this.isMenuShown && menu !== null && main_core.Type.isDomNode(event.target) && menu.contains(event.target);
			},
			hideMenu() {
				this.isMenuShown = false;
				this.isMenuOpenedByKeyboard = false;
				this.isMenuPointerDown = false;
			},
			handleBlur() {
				if (this.isMenuOpenedByKeyboard) {
					return;
				}
				const shouldHideMenu = !this.isMenuPointerDown;
				this.isMenuPointerDown = false;
				this.commitValue(shouldHideMenu);
			},
			commitValue(shouldHideMenu = true) {
				const hasValue = this.value.trim() !== '';
				this.addExtensions(parseExtensionList(this.value));
				this.value = '';
				if (hasValue && shouldHideMenu) {
					this.hideMenu();
				}
			}
		},
		template: `
		<BInput
			ref="input"
			:modelValue="value"
			:ariaLabel="loc('DISK_RESTRICTIONS_SETTINGS_FORMATS_INPUT_LABEL')"
			:placeholder="loc('DISK_RESTRICTIONS_SETTINGS_FORMATS_INPUT_PLACEHOLDER')"
			:active="isMenuShown"
			:design="disabled ? InputDesign.Disabled : InputDesign.Grey"
			dropdown
			stretched
			:data-testid="testId('input-field')"
			@update:modelValue="handleValueChange"
			@input="handleInput"
			@click="handleClick"
			@keydown="handleKeydown"
			@paste="handlePaste"
			@blur="handleBlur"
		/>
		<BMenu v-if="isMenuShown" :id="menuId" :options="menuOptions" @close="handleMenuClose"/>
	`
	});
	function newMenuId(idPrefix) {
		return `disk-restrictions-settings-formats-${idPrefix}-menu-${main_core.Text.getRandom(8).toLowerCase()}`;
	}
	function formatsTestId(prefix, name) {
		return prefix === GLOBAL_PREFIX ? `disk-restrictions-formats-${name}` : `disk-restrictions-formats-${prefix}-${name}`;
	}

	class FormatRule {
		id = null;
		addressee = null;
		mode = 'append';
		includeNested = false;
		extensions = [];
		presets = [];
		blockNoExtension = false;
		savedAt = 0;
		stored = null;
		static fromData(data) {
			const rule = new FormatRule();
			rule.id = data.id;
			rule.addressee = data.addressee === null ? null : {
				...data.addressee
			};
			rule.mode = data.mode;
			rule.includeNested = data.includeNested;
			rule.extensions = [...data.extensions];
			rule.presets = [...data.presets];
			rule.blockNoExtension = data.blockNoExtension;
			rule.savedAt = data.savedAt;
			rule.stored = rule.toData();
			return rule;
		}
		setAddressee(addressee) {
			this.addressee = addressee;
		}
		setMode(mode) {
			this.mode = mode;
		}
		setIncludeNested(value) {
			this.includeNested = value;
		}
		setBlockNoExtension(value) {
			this.blockNoExtension = value;
		}
		isEmpty() {
			return this.extensions.length === 0 && !this.blockNoExtension;
		}
		isEmptyReplace() {
			return this.mode === 'replace' && this.isEmpty();
		}
		canSave() {
			if (this.addressee === null) {
				return {
					ok: false,
					reason: 'no-addressee'
				};
			}
			if (this.mode === 'append' && this.isEmpty()) {
				return {
					ok: false,
					reason: 'empty-append'
				};
			}
			return {
				ok: true
			};
		}
		breakdown(global) {
			const usesGlobal = this.mode === 'append';
			const fromGlobal = usesGlobal ? [...global.extensions] : [];
			const own = [...this.extensions];
			const noExtensionFromGlobal = usesGlobal && global.blockNoExtension;
			return {
				fromGlobal,
				own,
				total: [...new Set([...fromGlobal, ...own])],
				noExtension: {
					fromGlobal: noExtensionFromGlobal,
					own: this.blockNoExtension,
					total: noExtensionFromGlobal || this.blockNoExtension
				}
			};
		}
		isDirty() {
			const current = this.toData();
			if (this.stored === null) {
				return current.addressee !== null || current.mode !== 'append' || current.includeNested || current.presets.length > 0 || !this.isEmpty();
			}
			return current.mode !== this.stored.mode || current.includeNested !== this.stored.includeNested || current.blockNoExtension !== this.stored.blockNoExtension || !holdsSameItems(current.extensions, this.stored.extensions) || !holdsSameItems(current.presets, this.stored.presets);
		}
		toDraft(confirmEmptyReplace = false) {
			if (this.addressee === null) {
				throw new Error('A rule without an addressee cannot be saved');
			}
			return {
				id: this.id,
				addressee: {
					type: this.addressee.type,
					id: this.addressee.id
				},
				includeNested: this.includeNested,
				mode: this.mode,
				extensions: [...this.extensions],
				presets: [...this.presets],
				blockNoExtension: this.blockNoExtension,
				confirmEmptyReplace
			};
		}
		toData() {
			return {
				id: this.id,
				addressee: this.addressee === null ? null : {
					...this.addressee
				},
				mode: this.mode,
				includeNested: this.includeNested,
				extensions: [...this.extensions],
				presets: [...this.presets],
				blockNoExtension: this.blockNoExtension,
				savedAt: this.savedAt
			};
		}
	}
	function holdsSameItems(left, right) {
		if (left.length !== right.length) {
			return false;
		}
		const known = new Set(right);
		return left.every(item => known.has(item));
	}

	const ADDRESSEE_TYPES = ['user', 'department', 'team'];
	const LEVELS = ['user', 'team', 'department', 'global'];
	const UNKNOWN_ADDRESSEE_TYPE = 'department';
	function mapRuleToModel(dto) {
		return FormatRule.fromData({
			id: dto.id,
			addressee: mapAddresseeToModel(dto.addressee),
			mode: mapModeToModel(dto.mode),
			includeNested: dto.addressee.includeNested === true,
			extensions: [...dto.extensions],
			presets: [...dto.presets],
			blockNoExtension: dto.blockNoExtension === true,
			savedAt: dto.savedAt
		});
	}
	function mapDraftToDto$1(draft) {
		const dto = {
			addressee: {
				type: draft.addressee.type,
				id: draft.addressee.id,
				includeNested: draft.includeNested
			},
			mode: draft.mode,
			extensions: [...draft.extensions],
			presets: [...draft.presets],
			blockNoExtension: draft.blockNoExtension,
			confirmEmptyReplace: draft.confirmEmptyReplace
		};
		if (draft.id !== null) {
			dto.id = draft.id;
		}
		return dto;
	}
	function mapEffectivePolicyToModel(dto) {
		return {
			extensions: [...dto.extensions],
			blockNoExtension: dto.blockNoExtension === true,
			level: LEVELS.find(level => level === dto.level) ?? 'global',
			usesGlobal: dto.usesGlobal === true,
			sources: dto.sources.map(source => mapSourceToModel(source)).filter(source => source !== null)
		};
	}
	function mapFailureToModel(code, message, dto) {
		const failure = {
			code,
			message,
			rejectedExtensions: [...(dto.extensions ?? [])],
			rejectedPresets: [...(dto.presets ?? [])]
		};
		if (main_core.Type.isInteger(dto.ruleId)) {
			failure.ruleId = dto.ruleId;
		}
		if (main_core.Type.isStringFilled(dto.reason)) {
			failure.reason = dto.reason;
		}
		if (main_core.Type.isInteger(dto.limit)) {
			failure.limit = dto.limit;
		}
		return failure;
	}
	function mapAddresseeToModel(dto) {
		const type = ADDRESSEE_TYPES.find(known => known === dto.type) ?? null;
		return {
			type: type ?? UNKNOWN_ADDRESSEE_TYPE,
			id: dto.id,
			title: dto.title,
			avatar: main_core.Type.isStringFilled(dto.avatar) ? dto.avatar : null,
			isAvailable: type !== null && dto.isAvailable === true
		};
	}
	function mapModeToModel(dto) {
		return dto === 'replace' ? 'replace' : 'append';
	}
	function mapSourceToModel(dto) {
		if (dto.kind === 'global') {
			return {
				kind: 'global'
			};
		}
		if (dto.kind !== 'rule' || !main_core.Type.isInteger(dto.ruleId) || !main_core.Type.isPlainObject(dto.addressee)) {
			return null;
		}
		return {
			kind: 'rule',
			ruleId: dto.ruleId,
			addressee: mapAddresseeToModel(dto.addressee),
			includeNested: dto.addressee.includeNested === true,
			mode: mapModeToModel(dto.mode)
		};
	}

	const ACTION_PREFIX = 'disk.api.restrictions.formatRule';
	const FormatRuleErrorCode = Object.freeze({
		Transport: 'transport',
		AlreadyExists: 'FORMAT_RULE_ALREADY_EXISTS',
		EmptyAppend: 'FORMAT_RULE_EMPTY_APPEND',
		EmptyReplaceUnconfirmed: 'FORMAT_RULE_EMPTY_REPLACE_UNCONFIRMED',
		LimitExceeded: 'FORMAT_RULE_LIMIT_EXCEEDED',
		AddresseeInvalid: 'FORMAT_RULE_ADDRESSEE_INVALID',
		NotFound: 'FORMAT_RULE_NOT_FOUND',
		ModeInvalid: 'FORMAT_RULE_MODE_INVALID',
		UserNotFound: 'FORMAT_RULE_USER_NOT_FOUND',
		InvalidPage: 'INVALID_PAGE',
		InvalidExtensions: 'INVALID_EXTENSIONS',
		PolicyTooLarge: 'POLICY_TOO_LARGE',
		InvalidPresets: 'INVALID_PRESETS',
		Unavailable: 'RESTRICTIONS_UNAVAILABLE',
		AccessDenied: 'ACCESS_DENIED'
	});
	class FormatRuleRequestError extends Error {
		failure;
		constructor(failure) {
			super(failure.message);
			this.name = 'FormatRuleRequestError';
			this.failure = failure;
		}
		get code() {
			return this.failure.code;
		}
	}
	function toRequestError$2(failure) {
		const errors = main_core.Type.isPlainObject(failure) ? failure.errors : null;
		if (main_core.Type.isArray(errors) && errors.length > 0) {
			const error = errors[0];
			if (main_core.Type.isStringFilled(error.code)) {
				return new FormatRuleRequestError(mapFailureToModel(error.code, main_core.Type.isStringFilled(error.message) ? error.message : '', main_core.Type.isPlainObject(error.customData) ? error.customData : {}));
			}
		}
		return createTransportError();
	}
	function createTransportError() {
		return new FormatRuleRequestError(mapFailureToModel(FormatRuleErrorCode.Transport, '', {}));
	}
	function assertSucceeded(response) {
		if (!main_core.Type.isPlainObject(response) || response.status !== 'success') {
			throw createTransportError();
		}
	}
	function assertSuccess$2(response) {
		assertSucceeded(response);
		if (!main_core.Type.isPlainObject(response.data)) {
			throw createTransportError();
		}
		return response.data;
	}
	async function read(action, parameters) {
		const response = await main_core.ajax.runAction(`${ACTION_PREFIX}.${action}`, {
			method: 'GET',
			getParameters: parameters
		}).catch(failure => {
			throw toRequestError$2(failure);
		});
		return assertSuccess$2(response);
	}
	async function write(action, data) {
		return main_core.ajax.runAction(`${ACTION_PREFIX}.${action}`, {
			data
		}).catch(failure => {
			throw toRequestError$2(failure);
		});
	}
	const formatRulesService = Object.freeze({
		async list(offset, limit) {
			const answer = await read('list', {
				offset,
				limit
			});
			return {
				items: answer.items.map(rule => mapRuleToModel(rule)),
				total: answer.total
			};
		},
		async get(id) {
			const answer = await read('get', {
				id
			});
			return mapRuleToModel(answer.rule);
		},
		async save(draft) {
			const response = await write('save', {
				rule: mapDraftToDto$1(draft)
			});
			return mapRuleToModel(assertSuccess$2(response).rule);
		},
		async remove(id) {
			assertSucceeded(await write('delete', {
				id
			}));
		},
		async getEffectivePolicy(userId) {
			const answer = await read('getEffectivePolicy', {
				userId
			});
			return mapEffectivePolicyToModel(answer);
		}
	});

	async function loadFormatRulePage(page, pageSize, service = formatRulesService) {
		try {
			return [null, await service.list((page - 1) * pageSize, pageSize)];
		} catch (error) {
			return [resolveMessage(error, 'DISK_RESTRICTIONS_SETTINGS_RULES_LOAD_ERROR'), null];
		}
	}
	async function loadFormatRule(ruleId, service = formatRulesService) {
		try {
			return [null, await service.get(ruleId)];
		} catch (error) {
			return [resolveMessage(error, 'DISK_RESTRICTIONS_SETTINGS_RULES_LOAD_ERROR'), null];
		}
	}
	function resolveMessage(error, fallback) {
		if (error instanceof FormatRuleRequestError && error.message !== '') {
			return error.message;
		}
		return main_core.Loc.getMessage(fallback) ?? '';
	}

	async function removeFormatRule(ruleId, service = formatRulesService) {
		try {
			await service.remove(ruleId);
			return null;
		} catch (error) {
			if (!(error instanceof FormatRuleRequestError)) {
				return localMessage$2();
			}
			if (error.code === FormatRuleErrorCode.NotFound) {
				return null;
			}
			return error.message === '' ? localMessage$2() : error.message;
		}
	}
	function localMessage$2() {
		return main_core.Loc.getMessage('DISK_RESTRICTIONS_SETTINGS_RULE_DELETE_ERROR') ?? '';
	}

	const CONFIRM_DIALOG_WIDTH = 420;
	class ConfirmDialog {
		#dialog = null;
		ask(question) {
			if (this.#dialog !== null) {
				return Promise.resolve(false);
			}
			return new Promise(resolve => {
				let isConfirmed = false;
				const opener = document.activeElement;
				const confirm = this.#button(question.confirm, ui_buttons.AirButtonStyle.FILLED_ALERT, ui_buttons.ButtonIcon.CHECK, () => {
					isConfirmed = true;
					this.#dialog?.hide();
				});
				const cancel = this.#button(question.cancel, ui_buttons.AirButtonStyle.OUTLINE, ui_buttons.ButtonIcon.CANCEL, () => {
					this.#dialog?.hide();
				});
				const dialogOptions = {
					title: question.title,
					width: CONFIRM_DIALOG_WIDTH,
					content: main_core.Dom.create('div', {
						attrs: {
							'data-testid': question.box
						},
						children: [ui_system_typography.Text.render(question.message, {
							size: 'md'
						})]
					}),
					hasOverlay: true,
					closeByClickOutside: false,
					centerButtons: [confirm, cancel]
				};
				const dialog = new ui_system_dialog.Dialog(dialogOptions);
				dialog.subscribe('onHide', () => {
					this.#dialog = null;
					returnFocus(question.focusBack?.(isConfirmed) ?? opener);
					resolve(isConfirmed);
				});
				this.#dialog = dialog;
				dialog.show();
				cancel.getContainer().focus();
			});
		}
		destroy() {
			this.#dialog?.hide();
			this.#dialog = null;
		}
		#button(action, style, icon, onPress) {
			const button = new ui_buttons.Button({
				text: action.text,
				useAirDesign: true,
				style,
				collapsedIcon: icon,
				onclick: () => {
					onPress();
					return {};
				}
			});
			main_core.Dom.attr(button.getContainer(), 'data-testid', action.testId);
			return button;
		}
	}
	function returnFocus(target) {
		if (target instanceof HTMLElement && document.contains(target)) {
			target.focus();
		}
	}

	class FormatRuleList {
		items = [];
		total = 0;
		limit = 0;
		applyPage(page) {
			this.items = [...page.items];
			this.total = page.total;
		}
		setLimit(limit) {
			this.limit = limit;
		}
		isLimitReached() {
			return this.total >= this.limit;
		}
		findByAddressee(type, id) {
			return this.items.find(rule => rule.addressee?.type === type && rule.addressee?.id === id) ?? null;
		}
		replace(rule) {
			const index = this.items.findIndex(item => item.id === rule.id);
			if (index === -1) {
				return;
			}
			this.items = this.items.map((item, position) => position === index ? rule : item);
		}
		remove(id) {
			const items = this.items.filter(rule => rule.id !== id);
			if (items.length === this.items.length) {
				return;
			}
			this.items = items;
			this.total = Math.max(0, this.total - 1);
		}
	}

	async function loadEffectivePolicy(userId, service = formatRulesService) {
		try {
			return [null, await service.getEffectivePolicy(userId)];
		} catch (error) {
			if (error instanceof FormatRuleRequestError && error.message !== '') {
				return [error.message, null];
			}
			return [main_core.Loc.getMessage('DISK_RESTRICTIONS_SETTINGS_EFFECTIVE_LOAD_ERROR') ?? '', null];
		}
	}

	const QUOTA_SNAPSHOT_ENTITY = 'disk-quota-department-snapshot';
	const USER_ENTITY = 'user';
	const DEPARTMENT_ENTITY = 'department';
	const NODE_ENTITY = 'structure-node';
	const TEAM_NODE_TYPE = 'team';
	const FLAT_POSTFIX = ':F';
	function selectorEntities(availability) {
		const entities = [{
			id: USER_ENTITY,
			options: {
				intranetUsersOnly: false,
				emailUsers: false,
				inviteEmployeeLink: false,
				inviteGuestLink: false
			}
		}];
		if (availability.departmentsAvailable) {
			entities.push({
				id: DEPARTMENT_ENTITY,
				options: {
					selectMode: 'departmentsOnly',
					allowFlatDepartments: true,
					allowSelectRootDepartment: true
				}
			});
		}
		if (availability.teamsAvailable) {
			entities.push({
				id: NODE_ENTITY,
				options: {
					selectMode: 'departmentsOnly',
					includedNodeEntityTypes: [TEAM_NODE_TYPE],
					useMultipleTabs: true
				}
			});
		}
		return entities;
	}
	function quotaSelectorEntities(departmentsAvailable) {
		const [userEntity] = selectorEntities({
			departmentsAvailable: false,
			teamsAvailable: false
		});
		if (!departmentsAvailable) {
			return [userEntity];
		}
		return [userEntity, {
			id: DEPARTMENT_ENTITY,
			options: {
				selectMode: 'usersAndDepartments',
				allowFlatDepartments: true,
				allowSelectRootDepartment: true
			}
		}];
	}
	function toQuotaAddressee(item) {
		const entityId = item.getEntityId();
		if (entityId === QUOTA_SNAPSHOT_ENTITY) {
			return {
				type: 'department-snapshot',
				id: String(item.getId()),
				includeNested: Boolean(item.getCustomData().get('includeNested')),
				title: item.getTitle(),
				avatar: null,
				isAvailable: true
			};
		}
		if (entityId !== USER_ENTITY && entityId !== DEPARTMENT_ENTITY) {
			return null;
		}
		return toAddressee(item);
	}
	function toQuotaPreselected(addressee) {
		return addressee.type === 'department-snapshot' ? [QUOTA_SNAPSHOT_ENTITY, addressee.id] : toPreselected(addressee);
	}
	function toAddressee(item) {
		const entityId = item.getEntityId();
		if (entityId === USER_ENTITY) {
			const id = toWholeId(item.getId());
			const avatar = item.getAvatar();
			return id === null ? null : {
				type: 'user',
				id,
				includeNested: false,
				title: item.getTitle(),
				avatar: main_core.Type.isStringFilled(avatar) ? avatar : null,
				isAvailable: true
			};
		}
		if (entityId === DEPARTMENT_ENTITY) {
			return toScopedAddressee(item, 'department');
		}
		if (entityId === NODE_ENTITY && item.getCustomData().get('nodeEntityType') === TEAM_NODE_TYPE) {
			return toScopedAddressee(item, 'team');
		}
		return null;
	}
	function toPreselected(addressee) {
		if (addressee.type === 'user') {
			return [USER_ENTITY, addressee.id];
		}
		const entityId = addressee.type === 'team' ? NODE_ENTITY : DEPARTMENT_ENTITY;
		return addressee.includeNested === false ? [entityId, `${addressee.id}${FLAT_POSTFIX}`] : [entityId, addressee.id];
	}
	function toScopedAddressee(item, type) {
		const rawId = String(item.getId());
		const isFlat = rawId.endsWith(FLAT_POSTFIX);
		const id = toWholeId(isFlat ? rawId.slice(0, -FLAT_POSTFIX.length) : item.getId());
		return id === null ? null : {
			type,
			id,
			includeNested: !isFlat,
			title: item.getTitle(),
			avatar: null,
			isAvailable: true
		};
	}
	function toWholeId(id) {
		const value = main_core.Type.isNumber(id) ? id : /^\d+$/.test(String(id)) ? Number(id) : Number.NaN;
		return Number.isInteger(value) && value > 0 ? value : null;
	}

	const SELECTOR_EXTENSION$1 = 'ui.entity-selector';
	const SELECTOR_CONTEXT$1 = 'DISK_RESTRICTIONS_FORMAT_RULE';
	const AddresseeSelector = ui_vue3.defineComponent({
		name: 'DiskRestrictionsSettingsAddresseeSelector',
		components: {
			BInput: ui_system_input_vue.BInput
		},
		props: {
			modelValue: {
				type: Object,
				default: null
			},
			departmentsAvailable: {
				type: Boolean,
				required: true
			},
			teamsAvailable: {
				type: Boolean,
				default: false
			},
			disabled: {
				type: Boolean,
				default: false
			},
			inputId: {
				type: String,
				default: ''
			},
			describedBy: {
				type: String,
				default: ''
			},
			invalid: {
				type: Boolean,
				default: false
			}
		},
		emits: ['update:modelValue'],
		setup() {
			return {
				InputSize: ui_system_input_vue.InputSize,
				selector: null,
				selectorLoading: null,
				selectorId: `disk-restrictions-format-rule-addressee-${main_core.Text.getRandom(8).toLowerCase()}`
			};
		},
		computed: {
			title() {
				return this.modelValue?.title ?? '';
			}
		},
		mounted() {
			this.syncFieldState();
		},
		updated() {
			this.syncFieldState();
		},
		beforeUnmount() {
			this.selector?.destroy();
			this.selector = null;
		},
		methods: {
			async handlePick() {
				if (this.disabled) {
					return;
				}
				const field = this.fieldNode();
				if (field === null) {
					return;
				}
				if (this.selector === null) {
					await this.buildSelector(field);
				}
				this.selector?.show();
			},
			async buildSelector(field) {
				try {
					this.selectorLoading ??= main_core.Runtime.loadExtension(SELECTOR_EXTENSION$1);
					const {
						Dialog
					} = await this.selectorLoading;
					if (!document.contains(field)) {
						return;
					}
					this.selector ??= new Dialog({
						id: this.selectorId,
						context: SELECTOR_CONTEXT$1,
						targetNode: field,
						entities: selectorEntities({
							departmentsAvailable: this.departmentsAvailable,
							teamsAvailable: this.teamsAvailable
						}),
						preselectedItems: this.modelValue === null ? [] : [toPreselected(this.modelValue)],
						multiple: false,
						dropdownMode: !this.departmentsAvailable && !this.teamsAvailable,
						hideOnSelect: true,
						enableSearch: true,
						showAvatars: true,
						events: {
							'Item:onSelect': event => {
								this.applyItem(event.getData().item);
							},
							onHide: () => {
								this.focus();
							}
						}
					});
				} catch {
					this.selectorLoading = null;
				}
			},
			applyItem(item) {
				const selected = toAddressee(item);
				if (selected === null) {
					return;
				}
				this.$emit('update:modelValue', {
					type: selected.type,
					id: selected.id,
					title: selected.title,
					avatar: selected.avatar,
					isAvailable: selected.isAvailable
				});
			},
			focus() {
				this.fieldInput()?.focus();
			},
			fieldNode() {
				const field = this.$refs.field;
				return main_core.Type.isElementNode(field) ? field : null;
			},
			fieldInput() {
				return this.fieldNode()?.querySelector('input') ?? null;
			},
			syncFieldState() {
				const input = this.fieldInput();
				main_core.Dom.attr(input, 'id', this.inputId === '' ? null : this.inputId);
				main_core.Dom.attr(input, 'aria-haspopup', this.disabled ? null : 'dialog');
				main_core.Dom.attr(input, 'aria-invalid', this.invalid ? 'true' : null);
				main_core.Dom.attr(input, 'aria-describedby', this.describedBy === '' ? null : this.describedBy);
			}
		},
		template: `
		<div ref="field" class="disk-restrictions-settings-addressee-selector">
			<BInput
				:modelValue="title"
				:size="InputSize.Md"
				:placeholder="loc('DISK_RESTRICTIONS_SETTINGS_RULE_ADDRESSEE_PLACEHOLDER')"
				:disabled="disabled"
				readonly
				:dropdown="!disabled"
				stretched
				data-testid="disk-restrictions-rule-addressee-field"
				@click="handlePick"
				@keydown.enter="handlePick"
				@keydown.space.prevent="handlePick"
			/>
		</div>
	`
	});

	const DIALOG_WIDTH$1 = 560;
	const USER_INPUT_ID = 'disk-restrictions-effective-user-input';
	const LEVEL_PHRASES = {
		user: 'DISK_RESTRICTIONS_SETTINGS_EFFECTIVE_LEVEL_USER',
		team: 'DISK_RESTRICTIONS_SETTINGS_EFFECTIVE_LEVEL_TEAM',
		department: 'DISK_RESTRICTIONS_SETTINGS_EFFECTIVE_LEVEL_DEPARTMENT',
		global: 'DISK_RESTRICTIONS_SETTINGS_EFFECTIVE_LEVEL_GLOBAL'
	};
	const TYPE_PHRASES$1 = {
		user: 'DISK_RESTRICTIONS_SETTINGS_RULE_TYPE_USER',
		department: 'DISK_RESTRICTIONS_SETTINGS_RULE_TYPE_DEPARTMENT',
		team: 'DISK_RESTRICTIONS_SETTINGS_RULE_TYPE_TEAM'
	};
	const EffectivePolicyDialog = ui_vue3.defineComponent({
		name: 'DiskRestrictionsSettingsEffectivePolicyDialog',
		components: {
			AddresseeSelector,
			Alert: ui_system_alert_vue.Alert,
			BLine: ui_system_skeleton_vue.BLine,
			Text2Xs: ui_system_typography_vue.Text2Xs,
			TextSm: ui_system_typography_vue.TextSm,
			TextXs: ui_system_typography_vue.TextXs,
			UiButton: ui_vue3_components_button.Button
		},
		emits: ['close', 'openRule'],
		setup() {
			return {
				AirButtonStyle: ui_vue3_components_button.AirButtonStyle,
				AlertDesign: ui_system_alert.AlertDesign,
				ButtonSize: ui_vue3_components_button.ButtonSize,
				userInputId: USER_INPUT_ID,
				content: main_core.Dom.create('div', {
					props: {
						className: 'disk-restrictions-settings-effective'
					},
					attrs: {
						'data-testid': 'disk-restrictions-effective-box'
					}
				}),
				shell: null
			};
		},
		data() {
			return {
				user: null,
				policy: null,
				errorMessage: null,
				isLoading: false,
				requestCount: 0
			};
		},
		computed: {
			totalText() {
				const items = [...(this.policy?.extensions ?? [])];
				if (this.policy?.blockNoExtension) {
					items.push(phrase$8('DISK_RESTRICTIONS_SETTINGS_RULE_SUMMARY_NO_EXTENSION_ITEM'));
				}
				return items.length === 0 ? phrase$8('DISK_RESTRICTIONS_SETTINGS_RULE_SUMMARY_NOTHING') : items.join(', ');
			},
			levelText() {
				return this.policy === null ? '' : phrase$8(LEVEL_PHRASES[this.policy.level]);
			},
			globalText() {
				return phrase$8(this.policy?.usesGlobal ? 'DISK_RESTRICTIONS_SETTINGS_EFFECTIVE_GLOBAL_USED' : 'DISK_RESTRICTIONS_SETTINGS_EFFECTIVE_GLOBAL_NOT_USED');
			},
			sources() {
				return (this.policy?.sources ?? []).map(source => {
					if (source.kind === 'global') {
						return {
							key: 'global',
							text: phrase$8('DISK_RESTRICTIONS_SETTINGS_EFFECTIVE_SOURCE_GLOBAL'),
							ruleId: null
						};
					}
					return {
						key: `rule-${source.ruleId}`,
						text: main_core.Loc.getMessage('DISK_RESTRICTIONS_SETTINGS_EFFECTIVE_SOURCE_RULE', {
							'#TYPE#': phrase$8(TYPE_PHRASES$1[source.addressee.type]),
							'#TITLE#': source.addressee.title,
							'#MODE#': phrase$8(source.mode === 'replace' ? 'DISK_RESTRICTIONS_SETTINGS_RULE_MODE_REPLACE_SHORT' : 'DISK_RESTRICTIONS_SETTINGS_RULE_MODE_APPEND_SHORT')
						}) ?? '',
						ruleId: source.ruleId
					};
				});
			}
		},
		mounted() {
			const options = {
				title: phrase$8('DISK_RESTRICTIONS_SETTINGS_EFFECTIVE_TITLE'),
				content: this.content,
				width: DIALOG_WIDTH$1,
				hasOverlay: true,
				closeByClickOutside: false
			};
			const shell = new ui_system_dialog.Dialog(options);
			shell.subscribe('onHide', () => {
				this.$emit('close');
			});
			this.shell = shell;
			shell.show();
			this.$refs.user?.focus?.();
		},
		beforeUnmount() {
			this.shell?.unsubscribeAll('onHide');
			this.shell?.hide();
			this.shell = null;
		},
		methods: {
			async handleUser(user) {
				this.user = user;
				this.policy = null;
				this.errorMessage = null;
				this.isLoading = true;
				this.requestCount += 1;
				const request = this.requestCount;
				const [message, policy] = await loadEffectivePolicy(user.id);
				if (request !== this.requestCount) {
					return;
				}
				this.isLoading = false;
				this.policy = policy;
				this.errorMessage = message;
				if (message !== null) {
					ui_a11y.LiveAnnouncer.announce(message);
				}
			},
			handleOpenRule(ruleId) {
				this.$emit('openRule', ruleId);
			}
		},
		template: `
		<Teleport :to="content">
			<div class="disk-restrictions-settings-rule-editor__body">
				<div class="disk-restrictions-settings-rule-editor__field">
					<TextSm tag="label" class="disk-restrictions-settings-rule-editor__label" :for="userInputId">
						{{ loc('DISK_RESTRICTIONS_SETTINGS_RULE_ADDRESSEE_USER_LABEL') }}
					</TextSm>
					<AddresseeSelector
						ref="user"
						:modelValue="user"
						:departmentsAvailable="false"
						:inputId="userInputId"
						@update:modelValue="handleUser"
					/>
					<Text2Xs v-if="user === null" class="disk-restrictions-settings-rule-editor__hint">
						{{ loc('DISK_RESTRICTIONS_SETTINGS_EFFECTIVE_HINT') }}
					</Text2Xs>
				</div>
				<div v-if="isLoading" class="disk-restrictions-settings-rules__loading">
					<BLine :width="320" :height="14"/>
					<BLine :width="220" :height="14"/>
				</div>
				<Alert
					v-else-if="errorMessage !== null"
					:design="AlertDesign.tintedAlert"
					role="alert"
					data-testid="disk-restrictions-effective-error"
				>
					{{ errorMessage }}
				</Alert>
				<template v-else-if="policy !== null">
					<dl class="disk-restrictions-settings-rule-editor__summary" aria-live="polite">
						<TextXs tag="dt" accent>{{ loc('DISK_RESTRICTIONS_SETTINGS_EFFECTIVE_TOTAL') }}</TextXs>
						<TextXs tag="dd" data-testid="disk-restrictions-effective-total">{{ totalText }}</TextXs>
						<TextXs tag="dt" accent>{{ loc('DISK_RESTRICTIONS_SETTINGS_EFFECTIVE_LEVEL') }}</TextXs>
						<TextXs tag="dd" data-testid="disk-restrictions-effective-level">{{ levelText }}</TextXs>
						<TextXs tag="dt" accent>{{ loc('DISK_RESTRICTIONS_SETTINGS_EFFECTIVE_GLOBAL') }}</TextXs>
						<TextXs tag="dd" data-testid="disk-restrictions-effective-global">{{ globalText }}</TextXs>
					</dl>
					<div class="disk-restrictions-settings-rule-editor__field">
						<TextSm class="disk-restrictions-settings-rule-editor__label">
							{{ loc('DISK_RESTRICTIONS_SETTINGS_EFFECTIVE_SOURCES') }}
						</TextSm>
						<ul class="disk-restrictions-settings-rules__list" data-testid="disk-restrictions-effective-sources">
							<li v-for="source in sources" :key="source.key" class="disk-restrictions-settings-rules__row">
								<TextXs class="disk-restrictions-settings-rules__identity">{{ source.text }}</TextXs>
								<UiButton
									v-if="source.ruleId !== null"
									:text="loc('DISK_RESTRICTIONS_SETTINGS_RULE_OPEN_EXISTING')"
									:style="AirButtonStyle.OUTLINE"
									:size="ButtonSize.EXTRA_SMALL"
									:dataset="{ testid: 'disk-restrictions-effective-open-rule-btn' }"
									@click="handleOpenRule(source.ruleId)"
								/>
							</li>
						</ul>
					</div>
				</template>
			</div>
		</Teleport>
	`
	});
	function phrase$8(code) {
		return main_core.Loc.getMessage(code) ?? '';
	}

	const INVALID_MESSAGES = {
		'no-addressee': 'DISK_RESTRICTIONS_SETTINGS_RULE_ADDRESSEE_REQUIRED',
		'empty-append': 'DISK_RESTRICTIONS_SETTINGS_RULE_EMPTY_APPEND'
	};
	async function saveFormatRule(rule, askEmptyReplace, service = formatRulesService) {
		const verdict = rule.canSave();
		if (!verdict.ok) {
			const reason = verdict.reason ?? 'no-addressee';
			return {
				status: 'invalid',
				reason,
				message: phrase$7(INVALID_MESSAGES[reason])
			};
		}
		const isEmptyReplace = rule.isEmptyReplace();
		if (isEmptyReplace && !(await askEmptyReplace(rule))) {
			return {
				status: 'cancelled'
			};
		}
		try {
			return {
				status: 'saved',
				rule: await service.save(rule.toDraft(isEmptyReplace))
			};
		} catch (error) {
			return resolveFailure$1(error);
		}
	}
	function resolveFailure$1(error) {
		if (!(error instanceof FormatRuleRequestError)) {
			return failed(localMessage$1(), [], []);
		}
		const {
			failure
		} = error;
		const message = failure.message === '' ? localMessage$1() : failure.message;
		if (failure.code === FormatRuleErrorCode.AlreadyExists && failure.ruleId !== undefined) {
			return {
				status: 'duplicate',
				ruleId: failure.ruleId,
				message
			};
		}
		if (failure.code === FormatRuleErrorCode.AddresseeInvalid) {
			return {
				status: 'refused-addressee',
				message
			};
		}
		return failed(message, failure.rejectedExtensions, failure.rejectedPresets);
	}
	function failed(message, rejectedExtensions, rejectedPresets) {
		return {
			status: 'failed',
			message,
			rejectedExtensions: [...rejectedExtensions],
			rejectedPresets: [...rejectedPresets]
		};
	}
	function localMessage$1() {
		return phrase$7('DISK_RESTRICTIONS_SETTINGS_RULE_SAVE_ERROR');
	}
	function phrase$7(code) {
		return main_core.Loc.getMessage(code) ?? '';
	}

	function returnFocusIfLost(target) {
		if (document.activeElement !== document.body) {
			return;
		}
		if (main_core.Type.isElementNode(target) && document.contains(target)) {
			target.focus();
		}
	}

	const DIALOG_WIDTH = 640;
	const RULE_PREFIX = 'rule';
	const ADDRESSEE_INPUT_ID = 'disk-restrictions-rule-addressee-input';
	const ADDRESSEE_ERROR_ID = 'disk-restrictions-rule-addressee-error';
	const SCOPE_ERROR_ID = 'disk-restrictions-rule-scope-error';
	const FORMATS_HINT_ID = 'disk-restrictions-rule-formats-hint';
	const NO_EXTENSION_ID$1 = 'disk-restrictions-rule-no-extension';
	const SCOPE_GROUP = 'disk-restrictions-rule-scope';
	const MODE_GROUP = 'disk-restrictions-rule-mode';
	const REPLACE_HINT_PHRASES = {
		user: 'DISK_RESTRICTIONS_SETTINGS_RULE_REPLACE_HINT_USER',
		department: 'DISK_RESTRICTIONS_SETTINGS_RULE_REPLACE_HINT_DEPARTMENT',
		team: 'DISK_RESTRICTIONS_SETTINGS_RULE_REPLACE_HINT_TEAM'
	};
	const REPLACE_EMPTY_PHRASES = {
		user: 'DISK_RESTRICTIONS_SETTINGS_RULE_REPLACE_EMPTY_USER',
		department: 'DISK_RESTRICTIONS_SETTINGS_RULE_REPLACE_EMPTY_DEPARTMENT',
		team: 'DISK_RESTRICTIONS_SETTINGS_RULE_REPLACE_EMPTY_TEAM'
	};
	const REPLACE_WARNING_PHRASES = {
		department: 'DISK_RESTRICTIONS_SETTINGS_RULE_REPLACE_WARNING_DEPARTMENT',
		team: 'DISK_RESTRICTIONS_SETTINGS_RULE_REPLACE_WARNING_TEAM'
	};
	const SCOPE_PHRASES = {
		department: {
			only: 'DISK_RESTRICTIONS_SETTINGS_RULE_SCOPE_ONLY_DEPARTMENT',
			nested: 'DISK_RESTRICTIONS_SETTINGS_RULE_SCOPE_NESTED_DEPARTMENT'
		},
		team: {
			only: 'DISK_RESTRICTIONS_SETTINGS_RULE_SCOPE_ONLY_TEAM',
			nested: 'DISK_RESTRICTIONS_SETTINGS_RULE_SCOPE_NESTED_TEAM'
		}
	};
	const FormatRuleEditor = ui_vue3.defineComponent({
		name: 'DiskRestrictionsSettingsFormatRuleEditor',
		components: {
			AddresseeSelector,
			Alert: ui_system_alert_vue.Alert,
			Checkbox: ui_system_checkbox_vue.Checkbox,
			FormatChips,
			FormatInput,
			RadioButton: ui_system_radiobutton_vue.RadioButton,
			Text2Xs: ui_system_typography_vue.Text2Xs,
			TextSm: ui_system_typography_vue.TextSm,
			TextXs: ui_system_typography_vue.TextXs,
			UiButton: ui_vue3_components_button.Button
		},
		props: {
			rule: {
				type: Object,
				default: null
			},
			global: {
				type: Object,
				required: true
			},
			presetMap: {
				type: Array,
				default: () => []
			},
			departmentsAvailable: {
				type: Boolean,
				required: true
			},
			teamsAvailable: {
				type: Boolean,
				required: true
			}
		},
		emits: ['saved', 'close', 'openRule', 'unsavedChange'],
		setup() {
			return {
				AirButtonStyle: ui_vue3_components_button.AirButtonStyle,
				AlertDesign: ui_system_alert.AlertDesign,
				ButtonSize: ui_vue3_components_button.ButtonSize,
				CheckboxSize: ui_system_checkbox_vue.CheckboxSize,
				RadioButtonSize: ui_system_radiobutton_vue.RadioButtonSize,
				rulePrefix: RULE_PREFIX,
				addresseeInputId: ADDRESSEE_INPUT_ID,
				addresseeErrorId: ADDRESSEE_ERROR_ID,
				scopeErrorId: SCOPE_ERROR_ID,
				formatsHintId: FORMATS_HINT_ID,
				noExtensionId: NO_EXTENSION_ID$1,
				scopeGroup: SCOPE_GROUP,
				modeGroup: MODE_GROUP,
				content: main_core.Dom.create('div', {
					props: {
						className: 'disk-restrictions-settings-rule-editor'
					},
					attrs: {
						'data-testid': 'disk-restrictions-rule-editor-box'
					}
				}),
				shell: null,
				confirmation: new ConfirmDialog()
			};
		},
		data() {
			const draft = this.rule === null ? new FormatRule() : FormatRule.fromData(this.rule.toData());
			const lists = new FormatPolicy();
			lists.setPresetMap(this.presetMap);
			lists.applySnapshot({
				version: 0,
				extensions: [...draft.extensions],
				presets: [...draft.presets],
				blockNoExtension: draft.blockNoExtension,
				savedAt: 0
			});
			return {
				draft,
				lists,
				addresseeError: null,
				isScopeChosen: draft.id !== null,
				scopeError: null,
				formError: null,
				duplicate: null,
				isSaving: false
			};
		},
		computed: {
			isEditing() {
				return this.draft.id !== null;
			},
			composed() {
				return FormatRule.fromData({
					...this.draft.toData(),
					extensions: [...this.lists.extensions],
					presets: [...this.lists.presets],
					blockNoExtension: this.lists.blockNoExtension
				});
			},
			hasUnsavedChanges() {
				return this.draft.isDirty() || this.lists.isDirty();
			},
			composedSnapshot() {
				return JSON.stringify(this.composed.toData());
			},
			addresseeType() {
				return this.draft.addressee?.type ?? null;
			},
			scopePhrases() {
				return this.addresseeType === null ? null : SCOPE_PHRASES[this.addresseeType] ?? null;
			},
			hasScope() {
				return this.scopePhrases !== null;
			},
			addresseeLabel() {
				return phrase$6(this.departmentsAvailable ? 'DISK_RESTRICTIONS_SETTINGS_RULE_ADDRESSEE_LABEL' : 'DISK_RESTRICTIONS_SETTINGS_RULE_ADDRESSEE_USER_LABEL');
			},
			scopeOptions() {
				if (this.scopePhrases === null) {
					return [];
				}
				return [{
					value: false,
					text: phrase$6(this.scopePhrases.only),
					testId: 'disk-restrictions-rule-scope-only'
				}, {
					value: true,
					text: phrase$6(this.scopePhrases.nested),
					testId: 'disk-restrictions-rule-scope-nested'
				}];
			},
			modeOptions() {
				return [{
					value: 'append',
					text: phrase$6('DISK_RESTRICTIONS_SETTINGS_RULE_MODE_APPEND'),
					testId: 'disk-restrictions-rule-mode-append'
				}, {
					value: 'replace',
					text: phrase$6('DISK_RESTRICTIONS_SETTINGS_RULE_MODE_REPLACE'),
					testId: 'disk-restrictions-rule-mode-replace'
				}];
			},
			breakdown() {
				return this.composed.breakdown(this.global);
			},
			summaryFromGlobal() {
				if (this.draft.mode === 'replace') {
					return phrase$6('DISK_RESTRICTIONS_SETTINGS_RULE_SUMMARY_GLOBAL_OFF');
				}
				return describeList(this.breakdown.fromGlobal, this.breakdown.noExtension.fromGlobal);
			},
			summaryOwn() {
				return describeList(this.breakdown.own, this.breakdown.noExtension.own);
			},
			summaryTotal() {
				return describeList(this.breakdown.total, this.breakdown.noExtension.total);
			},
			replaceHint() {
				if (this.draft.mode !== 'replace' || this.addresseeType === null) {
					return null;
				}
				return phrase$6(this.composed.isEmpty() ? REPLACE_EMPTY_PHRASES[this.addresseeType] : REPLACE_HINT_PHRASES[this.addresseeType]);
			},
			replaceWarning() {
				const code = this.addresseeType === null ? undefined : REPLACE_WARNING_PHRASES[this.addresseeType];
				return this.draft.mode === 'replace' && code !== undefined ? phrase$6(code) : null;
			},
			title() {
				return phrase$6(this.isEditing ? 'DISK_RESTRICTIONS_SETTINGS_RULE_EDIT_TITLE' : 'DISK_RESTRICTIONS_SETTINGS_RULE_ADD_TITLE');
			}
		},
		watch: {
			hasUnsavedChanges(isUnsaved) {
				this.$emit('unsavedChange', isUnsaved);
			},
			composedSnapshot() {
				this.formError = null;
			}
		},
		mounted() {
			const options = {
				title: this.title,
				content: this.content,
				width: DIALOG_WIDTH,
				hasOverlay: true,
				hasCloseButton: false,
				closeByEsc: false,
				closeByClickOutside: false
			};
			const shell = new ui_system_dialog.Dialog(options);
			shell.subscribe('onHide', () => {
				this.$emit('close');
			});
			this.shell = shell;
			shell.show();
			this.focusFirstField();
		},
		beforeUnmount() {
			if (this.hasUnsavedChanges) {
				this.$emit('unsavedChange', false);
			}
			this.confirmation.destroy();
			this.shell?.unsubscribeAll('onHide');
			this.shell?.hide();
			this.shell = null;
		},
		methods: {
			handleAddressee(addressee) {
				this.draft.setAddressee(addressee);
				this.draft.setIncludeNested(false);
				this.isScopeChosen = false;
				this.scopeError = null;
				this.addresseeError = null;
				this.duplicate = null;
			},
			handleScope(includeNested) {
				this.draft.setIncludeNested(includeNested);
				this.isScopeChosen = true;
				this.scopeError = null;
			},
			handleMode(mode) {
				this.draft.setMode(mode);
			},
			handleNoExtension(value) {
				this.lists.setBlockNoExtension(value);
			},
			handleKeydown(event) {
				if (event.key !== 'Escape') {
					return;
				}
				event.preventDefault();
				void this.requestClose();
			},
			async requestClose() {
				if (this.isSaving) {
					return;
				}
				if (this.hasUnsavedChanges) {
					const isConfirmed = await this.confirmation.ask({
						title: phrase$6('DISK_RESTRICTIONS_SETTINGS_UNSAVED_TITLE'),
						message: phrase$6('DISK_RESTRICTIONS_SETTINGS_UNSAVED_TEXT'),
						box: 'disk-restrictions-rule-unsaved-confirm-box',
						confirm: {
							text: phrase$6('DISK_RESTRICTIONS_SETTINGS_UNSAVED_CONFIRM'),
							testId: 'disk-restrictions-rule-unsaved-confirm-btn'
						},
						cancel: {
							text: phrase$6('DISK_RESTRICTIONS_SETTINGS_UNSAVED_CANCEL'),
							testId: 'disk-restrictions-rule-unsaved-cancel-btn'
						}
					});
					if (!isConfirmed) {
						return;
					}
				}
				this.$emit('close');
			},
			async handleSubmit() {
				if (this.isSaving) {
					return;
				}
				this.formError = null;
				this.duplicate = null;
				if (this.hasScope && !this.isScopeChosen) {
					this.scopeError = phrase$6('DISK_RESTRICTIONS_SETTINGS_RULE_SCOPE_REQUIRED');
					ui_a11y.LiveAnnouncer.announce(this.scopeError);
					return;
				}
				const pressed = document.activeElement;
				this.isSaving = true;
				const result = await saveFormatRule(this.composed, this.confirmEmptyReplace);
				this.isSaving = false;
				if (result.status === 'saved') {
					ui_a11y.LiveAnnouncer.announce(phrase$6('DISK_RESTRICTIONS_SETTINGS_RULE_SAVED_ANNOUNCE'));
					this.$emit('saved', result.rule);
					return;
				}
				switch (result.status) {
					case 'invalid':
						this.showFault(result.reason === 'no-addressee', result.message);
						break;
					case 'refused-addressee':
						this.showFault(true, result.message);
						break;
					case 'duplicate':
						this.duplicate = {
							ruleId: result.ruleId,
							message: result.message
						};
						ui_a11y.LiveAnnouncer.announce(result.message);
						break;
					case 'failed':
						this.formError = describeFailure(result.message, [...result.rejectedExtensions, ...result.rejectedPresets]);
						ui_a11y.LiveAnnouncer.announce(this.formError);
						break;
				}
				void this.$nextTick(() => {
					returnFocusIfLost(pressed);
				});
			},
			showFault(isAddressee, message) {
				if (isAddressee) {
					this.addresseeError = message;
				} else {
					this.formError = message;
				}
				ui_a11y.LiveAnnouncer.announce(message);
			},
			confirmEmptyReplace() {
				return this.confirmation.ask({
					title: phrase$6('DISK_RESTRICTIONS_SETTINGS_RULE_EMPTY_REPLACE_TITLE'),
					message: this.replaceHint ?? phrase$6('DISK_RESTRICTIONS_SETTINGS_RULE_REPLACE_EMPTY_USER'),
					box: 'disk-restrictions-rule-empty-replace-confirm-box',
					confirm: {
						text: phrase$6('DISK_RESTRICTIONS_SETTINGS_RULE_EMPTY_REPLACE_OK'),
						testId: 'disk-restrictions-rule-empty-replace-confirm-btn'
					},
					cancel: {
						text: phrase$6('DISK_RESTRICTIONS_SETTINGS_RULE_CANCEL'),
						testId: 'disk-restrictions-rule-empty-replace-cancel-btn'
					}
				});
			},
			handleOpenExisting() {
				if (this.duplicate !== null) {
					this.$emit('openRule', this.duplicate.ruleId);
				}
			},
			focusFirstField() {
				const selector = this.$refs.addressee;
				if (!this.isEditing && selector?.focus) {
					selector.focus();
					return;
				}
				this.content.querySelector('input[type="radio"]:checked')?.focus();
			}
		},
		template: `
		<Teleport :to="content">
			<div class="disk-restrictions-settings-rule-editor__body" @keydown="handleKeydown">
				<div class="disk-restrictions-settings-rule-editor__field" data-testid="disk-restrictions-rule-addressee-box">
					<TextSm tag="label" class="disk-restrictions-settings-rule-editor__label" :for="addresseeInputId">
						{{ addresseeLabel }}
					</TextSm>
					<AddresseeSelector
						ref="addressee"
						:modelValue="draft.addressee"
						:departmentsAvailable="departmentsAvailable"
						:teamsAvailable="teamsAvailable"
						:disabled="isEditing || isSaving"
						:inputId="addresseeInputId"
						:invalid="addresseeError !== null"
						:describedBy="addresseeError === null ? '' : addresseeErrorId"
						@update:modelValue="handleAddressee"
					/>
					<Text2Xs
						v-if="addresseeError !== null"
						:id="addresseeErrorId"
						class="disk-restrictions-settings-rule-editor__error"
						data-testid="disk-restrictions-rule-addressee-error"
					>
						{{ addresseeError }}
					</Text2Xs>
				</div>
				<fieldset
					v-if="hasScope"
					class="disk-restrictions-settings-rule-editor__group"
					data-testid="disk-restrictions-rule-scope-box"
				>
					<TextSm tag="legend" class="disk-restrictions-settings-rule-editor__label">
						{{ loc('DISK_RESTRICTIONS_SETTINGS_RULE_SCOPE_LEGEND') }}
					</TextSm>
					<div v-for="option in scopeOptions" :key="option.testId" class="disk-restrictions-settings-rule-editor__option">
						<RadioButton
							:id="option.testId"
							:group="scopeGroup"
							:modelValue="isScopeChosen && draft.includeNested === option.value"
							:disabled="isSaving"
							:aria-invalid="scopeError === null ? null : 'true'"
							:aria-describedby="scopeError === null ? null : scopeErrorId"
							:size="RadioButtonSize.Md"
							:data-testid="option.testId"
							@update:modelValue="handleScope(option.value)"
						/>
						<TextXs tag="label" :for="option.testId">{{ option.text }}</TextXs>
					</div>
					<Text2Xs
						v-if="scopeError !== null"
						:id="scopeErrorId"
						class="disk-restrictions-settings-rule-editor__error"
						data-testid="disk-restrictions-rule-scope-error"
					>
						{{ scopeError }}
					</Text2Xs>
				</fieldset>
				<fieldset class="disk-restrictions-settings-rule-editor__group" data-testid="disk-restrictions-rule-mode-box">
					<TextSm tag="legend" class="disk-restrictions-settings-rule-editor__label">
						{{ loc('DISK_RESTRICTIONS_SETTINGS_RULE_MODE_LEGEND') }}
					</TextSm>
					<div v-for="option in modeOptions" :key="option.testId" class="disk-restrictions-settings-rule-editor__option">
						<RadioButton
							:id="option.testId"
							:group="modeGroup"
							:modelValue="draft.mode === option.value"
							:disabled="isSaving"
							:size="RadioButtonSize.Md"
							:data-testid="option.testId"
							@update:modelValue="handleMode(option.value)"
						/>
						<TextXs tag="label" :for="option.testId">{{ option.text }}</TextXs>
					</div>
				</fieldset>
				<Alert
					v-if="replaceHint !== null"
					:design="replaceWarning === null ? AlertDesign.tinted : AlertDesign.tintedWarning"
					data-testid="disk-restrictions-rule-replace-hint"
				>
					<div class="disk-restrictions-settings-rule-editor__notes">
						<TextSm>{{ replaceHint }}</TextSm>
						<TextSm v-if="replaceWarning !== null" data-testid="disk-restrictions-rule-replace-warning">
							{{ replaceWarning }}
						</TextSm>
					</div>
				</Alert>
				<div class="disk-restrictions-settings-rule-editor__field" data-testid="disk-restrictions-rule-formats-box">
					<TextSm class="disk-restrictions-settings-rule-editor__label">
						{{ loc('DISK_RESTRICTIONS_SETTINGS_RULE_FORMATS_LABEL') }}
					</TextSm>
					<Text2Xs :id="formatsHintId" class="disk-restrictions-settings-rule-editor__hint">
						{{ loc('DISK_RESTRICTIONS_SETTINGS_FORMATS_LIST_HINT') }}
					</Text2Xs>
					<FormatInput
						:policy="lists"
						:hintId="formatsHintId"
						:testIdPrefix="rulePrefix"
						:idPrefix="rulePrefix"
						:disabled="isSaving"
					/>
					<FormatChips :policy="lists" :testIdPrefix="rulePrefix" :idPrefix="rulePrefix" :disabled="isSaving"/>
					<div class="disk-restrictions-settings-rule-editor__option">
						<Checkbox
							:id="noExtensionId"
							:modelValue="lists.blockNoExtension"
							:disabled="isSaving"
							:size="CheckboxSize.Md"
							data-testid="disk-restrictions-rule-no-extension-checkbox"
							@update:modelValue="handleNoExtension"
						/>
						<TextXs tag="label" :for="noExtensionId">
							{{ loc('DISK_RESTRICTIONS_SETTINGS_FORMATS_NO_EXTENSION') }}
						</TextXs>
					</div>
				</div>
				<dl class="disk-restrictions-settings-rule-editor__summary" data-testid="disk-restrictions-rule-summary-box">
					<TextXs tag="dt" accent>{{ loc('DISK_RESTRICTIONS_SETTINGS_RULE_SUMMARY_GLOBAL') }}</TextXs>
					<TextXs tag="dd" data-testid="disk-restrictions-rule-summary-global">{{ summaryFromGlobal }}</TextXs>
					<TextXs tag="dt" accent>{{ loc('DISK_RESTRICTIONS_SETTINGS_RULE_SUMMARY_OWN') }}</TextXs>
					<TextXs tag="dd" data-testid="disk-restrictions-rule-summary-own">{{ summaryOwn }}</TextXs>
					<TextXs tag="dt" accent>{{ loc('DISK_RESTRICTIONS_SETTINGS_RULE_SUMMARY_TOTAL') }}</TextXs>
					<TextXs tag="dd" data-testid="disk-restrictions-rule-summary-total">{{ summaryTotal }}</TextXs>
				</dl>
				<Alert
					v-if="duplicate !== null"
					:design="AlertDesign.tintedAlert"
					role="alert"
					data-testid="disk-restrictions-rule-duplicate"
				>
					<div class="disk-restrictions-settings-rule-editor__notes">
						<TextSm>{{ duplicate.message }}</TextSm>
						<UiButton
							:text="loc('DISK_RESTRICTIONS_SETTINGS_RULE_OPEN_EXISTING')"
							:style="AirButtonStyle.OUTLINE"
							:size="ButtonSize.SMALL"
							:dataset="{ testid: 'disk-restrictions-rule-open-existing-btn' }"
							@click="handleOpenExisting"
						/>
					</div>
				</Alert>
				<Alert
					v-if="formError !== null"
					:design="AlertDesign.tintedAlert"
					role="alert"
					data-testid="disk-restrictions-rule-error"
				>
					{{ formError }}
				</Alert>
				<div class="disk-restrictions-settings-rule-editor__actions" data-testid="disk-restrictions-rule-actions-box">
					<UiButton
						:text="loc('DISK_RESTRICTIONS_SETTINGS_RULE_CANCEL')"
						:style="AirButtonStyle.OUTLINE"
						:size="ButtonSize.LARGE"
						:disabled="isSaving"
						:dataset="{ testid: 'disk-restrictions-rule-cancel-btn' }"
						@click="requestClose"
					/>
					<UiButton
						:text="loc('DISK_RESTRICTIONS_SETTINGS_SAVE')"
						:style="AirButtonStyle.FILLED"
						:size="ButtonSize.LARGE"
						:loading="isSaving"
						:dataset="{ testid: 'disk-restrictions-rule-save-btn' }"
						@click="handleSubmit"
					/>
				</div>
			</div>
		</Teleport>
	`
	});
	function describeList(extensions, noExtension) {
		const items = [...extensions];
		if (noExtension) {
			items.push(phrase$6('DISK_RESTRICTIONS_SETTINGS_RULE_SUMMARY_NO_EXTENSION_ITEM'));
		}
		return items.length === 0 ? phrase$6('DISK_RESTRICTIONS_SETTINGS_RULE_SUMMARY_NOTHING') : items.join(', ');
	}
	function describeFailure(message, rejected) {
		if (rejected.length === 0) {
			return message;
		}
		return main_core.Loc.getMessage('DISK_RESTRICTIONS_SETTINGS_SAVE_REJECTED', {
			'#MESSAGE#': message,
			'#ITEMS#': rejected.join(', ')
		}) ?? '';
	}
	function phrase$6(code) {
		return main_core.Loc.getMessage(code) ?? '';
	}

	const NEIGHBOURS = 1;
	const GAP_MARK = '\u2026';
	const FIRST_PAGE$1 = 1;
	const QuotaPagination = ui_vue3.defineComponent({
		name: 'DiskRestrictionsSettingsQuotaPagination',
		components: {
			TextSm: ui_system_typography_vue.TextSm
		},
		props: {
			page: {
				type: Number,
				required: true
			},
			pageCount: {
				type: Number,
				required: true
			},
			label: {
				type: String,
				default: ''
			},
			testIdPrefix: {
				type: String,
				default: 'disk-restrictions-quota'
			}
		},
		emits: ['pageChange'],
		setup() {
			return {
				gapMark: GAP_MARK
			};
		},
		computed: {
			items() {
				const items = [];
				let previous = 0;
				for (let page = FIRST_PAGE$1; page <= this.pageCount; page++) {
					if (!this.isShown(page)) {
						continue;
					}
					if (page - previous === 2) {
						items.push(numberItem(page - 1));
					} else if (page - previous > 2) {
						items.push({
							key: `gap-${page}`,
							page: null
						});
					}
					items.push(numberItem(page));
					previous = page;
				}
				return items;
			}
		},
		methods: {
			navigationLabel() {
				return this.label === '' ? main_core.Loc.getMessage('DISK_RESTRICTIONS_SETTINGS_QUOTA_PAGES_ARIA') ?? '' : this.label;
			},
			isShown(page) {
				return page === FIRST_PAGE$1 || page === this.pageCount || Math.abs(page - this.page) <= NEIGHBOURS;
			},
			pageName(page) {
				return main_core.Loc.getMessage('DISK_RESTRICTIONS_SETTINGS_QUOTA_PAGE_ARIA', {
					'#PAGE#': String(page)
				}) ?? '';
			},
			handleSelect(page) {
				if (page === this.page) {
					return;
				}
				this.$emit('pageChange', page);
			}
		},
		template: `
		<nav
			class="disk-restrictions-settings-quota-pagination"
			:aria-label="navigationLabel()"
			:data-testid="testIdPrefix + '-pagination-box'"
		>
			<template v-for="item in items" :key="item.key">
				<TextSm
					v-if="item.page === null"
					class="disk-restrictions-settings-quota-pagination__gap"
					aria-hidden="true"
				>
					{{ gapMark }}
				</TextSm>
				<TextSm
					v-else
					tag="button"
					type="button"
					class="disk-restrictions-settings-quota-pagination__item"
					:class="{ '--current': item.page === page }"
					:accent="item.page === page"
					:aria-label="pageName(item.page)"
					:aria-current="item.page === page ? 'page' : null"
					:data-testid="testIdPrefix + '-page-' + item.page"
					@click="handleSelect(item.page)"
				>
					{{ item.page }}
				</TextSm>
			</template>
		</nav>
	`
	});
	function numberItem(page) {
		return {
			key: `page-${page}`,
			page
		};
	}

	const FORMAT_RULES_PAGE_SIZE = 50;
	const FIRST_PAGE = 1;
	const AVATAR_SIZE$1 = 32;
	const ICON_SIZE = 20;
	const META_SEPARATOR = ' \u00B7 ';
	const TYPE_PHRASES = {
		user: 'DISK_RESTRICTIONS_SETTINGS_RULE_TYPE_USER',
		department: 'DISK_RESTRICTIONS_SETTINGS_RULE_TYPE_DEPARTMENT',
		team: 'DISK_RESTRICTIONS_SETTINGS_RULE_TYPE_TEAM'
	};
	const FormatRulesSection = ui_vue3.defineComponent({
		name: 'DiskRestrictionsSettingsFormatRulesSection',
		components: {
			Alert: ui_system_alert_vue.Alert,
			Avatar: ui_vue3_components_avatar.Avatar,
			BIcon: ui_iconSet_api_vue.BIcon,
			BLine: ui_system_skeleton_vue.BLine,
			EffectivePolicyDialog,
			FormatRuleEditor,
			HeadlineXs: ui_system_typography_vue.HeadlineXs,
			QuotaPagination,
			Text2Xs: ui_system_typography_vue.Text2Xs,
			TextSm: ui_system_typography_vue.TextSm,
			TextXs: ui_system_typography_vue.TextXs,
			UiButton: ui_vue3_components_button.Button,
			UiLabel: ui_system_label_vue.Label
		},
		props: {
			global: {
				type: Object,
				required: true
			},
			presetMap: {
				type: Array,
				default: () => []
			},
			departmentsAvailable: {
				type: Boolean,
				required: true
			},
			teamsAvailable: {
				type: Boolean,
				required: true
			},
			rulesLimit: {
				type: Number,
				required: true
			},
			initialPage: {
				type: Object,
				default: null
			}
		},
		emits: ['unsavedRuleChange'],
		setup() {
			return {
				AirButtonStyle: ui_vue3_components_button.AirButtonStyle,
				AlertDesign: ui_system_alert.AlertDesign,
				ButtonIcon: ui_vue3_components_button.ButtonIcon,
				ButtonSize: ui_vue3_components_button.ButtonSize,
				LabelSize: ui_system_label.LabelSize,
				LabelStyle: ui_system_label.LabelStyle,
				avatarSize: AVATAR_SIZE$1,
				iconSize: ICON_SIZE,
				confirmation: new ConfirmDialog()
			};
		},
		data() {
			const list = new FormatRuleList();
			list.setLimit(this.rulesLimit);
			return {
				list,
				page: FIRST_PAGE,
				isLoaded: false,
				loadError: null,
				actionError: null,
				isEditorOpen: false,
				isEffectiveOpen: false,
				editedRule: null,
				opener: null,
				readCount: 0
			};
		},
		computed: {
			pageCount() {
				return pageOf(this.list.total);
			},
			isAddDisabled() {
				return !this.isLoaded || this.list.isLimitReached();
			},
			limitText() {
				return main_core.Loc.getMessage('DISK_RESTRICTIONS_SETTINGS_RULES_LIMIT', {
					'#LIMIT#': String(this.rulesLimit)
				}) ?? '';
			}
		},
		async created() {
			await this.readPage(FIRST_PAGE, this.initialPage);
		},
		beforeUnmount() {
			this.confirmation.destroy();
		},
		methods: {
			async readPage(page, pending = null) {
				this.readCount += 1;
				const read = this.readCount;
				const [message, loaded] = await (pending ?? loadFormatRulePage(page, FORMAT_RULES_PAGE_SIZE));
				if (read !== this.readCount) {
					return;
				}
				if (loaded === null) {
					this.loadError = message;
					return;
				}
				if (loaded.items.length === 0 && page > FIRST_PAGE && loaded.total > 0) {
					await this.readPage(pageOf(loaded.total));
					return;
				}
				this.list.applyPage(loaded);
				this.page = page;
				this.isLoaded = true;
				this.loadError = null;
			},
			async handlePageChange(page) {
				await this.readPage(page);
			},
			typeText(rule) {
				return phrase$5(TYPE_PHRASES[rule.addressee?.type ?? 'user']);
			},
			metaText(rule) {
				const parts = [this.typeText(rule)];
				if (rule.addressee !== null && rule.addressee.type !== 'user') {
					parts.push(phrase$5(rule.includeNested ? 'DISK_RESTRICTIONS_SETTINGS_RULE_SCOPE_NESTED_SHORT' : 'DISK_RESTRICTIONS_SETTINGS_RULE_SCOPE_ONLY_SHORT'));
				}
				parts.push(phrase$5(rule.mode === 'replace' ? 'DISK_RESTRICTIONS_SETTINGS_RULE_MODE_REPLACE_SHORT' : 'DISK_RESTRICTIONS_SETTINGS_RULE_MODE_APPEND_SHORT'));
				return parts.join(META_SEPARATOR);
			},
			totalText(rule) {
				const breakdown = rule.breakdown(this.global);
				const count = breakdown.total.length;
				const noExtension = breakdown.noExtension.total;
				if (count === 0) {
					return phrase$5(noExtension ? 'DISK_RESTRICTIONS_SETTINGS_FORMATS_SUMMARY_NO_EXTENSION' : 'DISK_RESTRICTIONS_SETTINGS_FORMATS_SUMMARY_EMPTY');
				}
				return main_core.Loc.getMessage(noExtension ? 'DISK_RESTRICTIONS_SETTINGS_FORMATS_SUMMARY_EXTENSIONS_AND_NO_EXTENSION' : 'DISK_RESTRICTIONS_SETTINGS_FORMATS_SUMMARY_EXTENSIONS', {
					'#COUNT#': String(count)
				}) ?? '';
			},
			iconName(rule) {
				return rule.addressee?.type === 'team' ? ui_iconSet_api_vue.Outline.TEAMS : ui_iconSet_api_vue.Outline.DEPARTMENT;
			},
			isUser(rule) {
				return rule.addressee?.type === 'user';
			},
			avatarOptions(rule) {
				return {
					size: AVATAR_SIZE$1,
					userName: rule.addressee?.title ?? '',
					userpicPath: rule.addressee?.avatar ?? ''
				};
			},
			editLabel(rule) {
				return main_core.Loc.getMessage('DISK_RESTRICTIONS_SETTINGS_RULE_EDIT_ARIA', {
					'#TITLE#': rule.addressee?.title ?? ''
				}) ?? '';
			},
			removeLabel(rule) {
				return main_core.Loc.getMessage('DISK_RESTRICTIONS_SETTINGS_RULE_DELETE_ARIA', {
					'#TITLE#': rule.addressee?.title ?? ''
				}) ?? '';
			},
			handleAdd() {
				this.openEditor(null);
			},
			handleEdit(rule) {
				this.openEditor(rule);
			},
			openEditor(rule) {
				const opener = document.activeElement;
				this.actionError = null;
				this.editedRule = rule;
				this.opener = opener instanceof HTMLElement ? opener : null;
				this.isEditorOpen = true;
			},
			closeEditor() {
				this.isEditorOpen = false;
				this.editedRule = null;
				this.returnFocus();
			},
			async handleSaved(rule) {
				const isCreated = this.editedRule === null;
				if (rule !== null) {
					this.list.replace(rule);
				}
				this.closeEditor();
				await this.readPage(isCreated ? pageOf(this.list.total + 1) : this.page);
			},
			handleCheckEmployee() {
				const opener = document.activeElement;
				this.actionError = null;
				this.opener = opener instanceof HTMLElement ? opener : null;
				this.isEffectiveOpen = true;
			},
			closeEffective() {
				this.isEffectiveOpen = false;
				this.returnFocus();
			},
			async handleEffectiveRule(ruleId) {
				this.isEffectiveOpen = false;
				await this.handleOpenRule(ruleId);
			},
			returnFocus() {
				const opener = this.opener;
				this.opener = null;
				void this.$nextTick(() => {
					if (opener !== null && document.contains(opener)) {
						opener.focus();
					}
				});
			},
			async handleOpenRule(ruleId) {
				const [message, rule] = await loadFormatRule(ruleId);
				if (rule === null) {
					this.actionError = message;
					return;
				}
				this.isEditorOpen = false;
				await this.$nextTick();
				this.editedRule = rule;
				this.isEditorOpen = true;
			},
			async handleRemove(rule) {
				if (rule.id === null) {
					return;
				}
				this.actionError = null;
				const isConfirmed = await this.confirmation.ask({
					title: phrase$5('DISK_RESTRICTIONS_SETTINGS_RULE_DELETE_CONFIRM_TITLE'),
					message: main_core.Loc.getMessage('DISK_RESTRICTIONS_SETTINGS_RULE_DELETE_CONFIRM_TEXT', {
						'#TITLE#': rule.addressee?.title ?? ''
					}) ?? '',
					box: 'disk-restrictions-rules-delete-confirm-box',
					confirm: {
						text: phrase$5('DISK_RESTRICTIONS_SETTINGS_RULE_DELETE_CONFIRM_OK'),
						testId: 'disk-restrictions-rules-delete-confirm-btn'
					},
					cancel: {
						text: phrase$5('DISK_RESTRICTIONS_SETTINGS_RULE_CANCEL'),
						testId: 'disk-restrictions-rules-delete-cancel-btn'
					},
					focusBack: isRemoved => isRemoved ? this.addButton() : null
				});
				if (!isConfirmed) {
					return;
				}
				const message = await removeFormatRule(rule.id);
				if (message !== null) {
					this.actionError = message;
					ui_a11y.LiveAnnouncer.announce(message);
					return;
				}
				this.list.remove(rule.id);
				ui_a11y.LiveAnnouncer.announce(phrase$5('DISK_RESTRICTIONS_SETTINGS_RULE_DELETED_ANNOUNCE'));
				await this.readPage(this.page);
			},
			addButton() {
				return this.$el?.querySelector?.('[data-testid="disk-restrictions-rules-add-btn"]') ?? null;
			}
		},
		template: `
		<section class="disk-restrictions-settings-rules" data-testid="disk-restrictions-rules-section-box">
			<div class="disk-restrictions-settings-rules__head">
				<div class="disk-restrictions-settings-rules__title">
					<HeadlineXs tag="h2" data-testid="disk-restrictions-rules-title">
						{{ loc('DISK_RESTRICTIONS_SETTINGS_RULES_TITLE') }}
					</HeadlineXs>
					<Text2Xs class="disk-restrictions-settings-rules__hint" data-testid="disk-restrictions-rules-hint">
						{{ loc('DISK_RESTRICTIONS_SETTINGS_RULES_HINT') }}
					</Text2Xs>
				</div>
				<div class="disk-restrictions-settings-rules__head-actions">
				<UiButton
					:text="loc('DISK_RESTRICTIONS_SETTINGS_RULES_CHECK_USER')"
					:style="AirButtonStyle.PLAIN"
					:size="ButtonSize.MEDIUM"
					:dataset="{ testid: 'disk-restrictions-rules-check-user-btn' }"
					@click="handleCheckEmployee"
				/>
				<UiButton
					:text="loc('DISK_RESTRICTIONS_SETTINGS_RULES_ADD')"
					:style="AirButtonStyle.OUTLINE"
					:size="ButtonSize.MEDIUM"
					:leftIcon="ButtonIcon.ADD_M"
					:disabled="isAddDisabled"
					:dataset="{ testid: 'disk-restrictions-rules-add-btn' }"
					@click="handleAdd"
				/>
				</div>
			</div>
			<Text2Xs
				v-if="isLoaded && list.isLimitReached() && rulesLimit > 0"
				class="disk-restrictions-settings-rules__hint"
				data-testid="disk-restrictions-rules-limit"
			>
				{{ limitText }}
			</Text2Xs>
			<div v-if="!isLoaded && loadError === null" class="disk-restrictions-settings-rules__loading">
				<BLine :width="320" :height="14"/>
				<BLine :width="220" :height="14"/>
			</div>
			<Alert
				v-else-if="loadError !== null"
				:design="AlertDesign.tintedAlert"
				data-testid="disk-restrictions-rules-load-error"
			>
				{{ loadError }}
			</Alert>
			<TextSm
				v-else-if="list.items.length === 0"
				class="disk-restrictions-settings-rules__empty"
				data-testid="disk-restrictions-rules-empty"
			>
				{{ loc('DISK_RESTRICTIONS_SETTINGS_RULES_EMPTY') }}
			</TextSm>
			<ul v-else class="disk-restrictions-settings-rules__list" data-testid="disk-restrictions-rules-list">
				<li
					v-for="rule in list.items"
					:key="rule.id"
					class="disk-restrictions-settings-rules__row"
					:data-testid="'disk-restrictions-rules-row-' + rule.id"
				>
					<Avatar
						v-if="isUser(rule)"
						:options="avatarOptions(rule)"
						aria-hidden="true"
					/>
					<span
						v-else
						class="disk-restrictions-settings-rules__icon"
						aria-hidden="true"
						data-testid="disk-restrictions-rules-row-icon"
					>
						<BIcon :name="iconName(rule)" :size="iconSize"/>
					</span>
					<div class="disk-restrictions-settings-rules__identity">
						<div class="disk-restrictions-settings-rules__name-row">
							<TextSm
								tag="button"
								type="button"
								class="disk-restrictions-settings-rules__name"
								wrap="truncate"
								:aria-label="editLabel(rule)"
								data-testid="disk-restrictions-rules-row-name"
								@click="handleEdit(rule)"
							>
								{{ rule.addressee?.title ?? '' }}
							</TextSm>
							<UiLabel
								v-if="rule.addressee !== null && !rule.addressee.isAvailable"
								:value="loc('DISK_RESTRICTIONS_SETTINGS_RULE_UNAVAILABLE')"
								:style="LabelStyle.FILLED"
								:size="LabelSize.SM"
								data-testid="disk-restrictions-rules-row-unavailable"
							/>
						</div>
						<Text2Xs class="disk-restrictions-settings-rules__meta" data-testid="disk-restrictions-rules-row-meta">
							{{ metaText(rule) }}
						</Text2Xs>
						<Text2Xs class="disk-restrictions-settings-rules__meta" data-testid="disk-restrictions-rules-row-total">
							{{ totalText(rule) }}
						</Text2Xs>
					</div>
					<UiButton
						:text="removeLabel(rule)"
						:style="AirButtonStyle.PLAIN_NO_ACCENT"
						:size="ButtonSize.EXTRA_SMALL"
						:leftIcon="ButtonIcon.REMOVE"
						:dataset="{ testid: 'disk-restrictions-rules-row-delete-btn' }"
						collapsed
						@click="handleRemove(rule)"
					/>
				</li>
			</ul>
			<Alert
				v-if="actionError !== null"
				:design="AlertDesign.tintedAlert"
				role="alert"
				data-testid="disk-restrictions-rules-action-error"
			>
				{{ actionError }}
			</Alert>
			<QuotaPagination
				v-if="pageCount > 1"
				:page="page"
				:pageCount="pageCount"
				:label="loc('DISK_RESTRICTIONS_SETTINGS_RULES_PAGES_ARIA')"
				testIdPrefix="disk-restrictions-rules"
				@pageChange="handlePageChange"
			/>
			<EffectivePolicyDialog
				v-if="isEffectiveOpen"
				@close="closeEffective"
				@openRule="handleEffectiveRule"
			/>
			<FormatRuleEditor
				v-if="isEditorOpen"
				:rule="editedRule"
				:global="global"
				:presetMap="presetMap"
				:departmentsAvailable="departmentsAvailable"
				:teamsAvailable="teamsAvailable"
				@saved="handleSaved"
				@close="closeEditor"
				@openRule="handleOpenRule"
				@unsavedChange="$emit('unsavedRuleChange', $event)"
			/>
		</section>
	`
	});
	function pageOf(position) {
		return Math.max(FIRST_PAGE, Math.ceil(position / FORMAT_RULES_PAGE_SIZE));
	}
	function phrase$5(code) {
		return main_core.Loc.getMessage(code) ?? '';
	}

	const MIN_QUOTA_GB = 1;
	const MAX_QUOTA_GB = 1_048_576;
	const BYTES_IN_GIGABYTE = 1024 ** 3;

	function mapRemovalToModel(dto) {
		return {
			removed: [...dto.removed],
			failed: dto.failed.map(failure => ({
				userId: failure.userId,
				name: failure.name ?? '',
				message: failure.message
			}))
		};
	}
	function mapResolutionToModel(dto) {
		return {
			groups: dto.groups.map(group => ({
				key: group.key,
				userIds: [...group.userIds]
			})),
			unavailable: [...dto.unavailable]
		};
	}
	function mapCoverageToModel(dto) {
		return dto.departments.map(department => ({
			id: department.id,
			includeNested: department.includeNested,
			name: department.name,
			userIds: [...department.userIds]
		}));
	}
	function mapPreviewToModel(dto) {
		return {
			activeUserIds: [...dto.activeUserIds],
			excluded: dto.excluded.map(excluded => ({
				userId: excluded.userId,
				name: excluded.name
			})),
			existingCount: dto.existingCount,
			existingSizes: [...dto.existingSizes],
			belowUsageCount: dto.belowUsageCount,
			unknownUsageCount: dto.unknownUsageCount
		};
	}
	function mapBatchOutcomeToModel(dto) {
		return {
			assigned: [...dto.assigned],
			failed: dto.failed.map(failure => ({
				userId: failure.userId,
				name: failure.name,
				code: failure.code,
				message: failure.message
			}))
		};
	}

	const REMOVE_ACTION = 'disk.api.restrictions.quota.remove';
	const REMOVE_BATCH_ACTION = 'disk.api.restrictions.quota.removeBatch';
	const RESOLVE_RECIPIENTS_ACTION = 'disk.api.restrictions.quota.resolveRecipients';
	const DESCRIBE_SELECTION_ACTION = 'disk.api.restrictions.quota.describeSelection';
	const PREVIEW_ACTION = 'disk.api.restrictions.quota.preview';
	const ASSIGN_BATCH_ACTION = 'disk.api.restrictions.quota.assignBatch';
	const TRANSPORT_ERROR_CODE$1 = 'transport';
	const INVALID_BATCH_ERROR_CODE = 'INVALID_BATCH';
	const INVALID_QUOTA_SIZE_ERROR_CODE = 'INVALID_QUOTA_SIZE';
	const MAX_BATCH_SIZE = 100;
	const MAX_PREVIEW_BATCH_SIZE = 1000;
	const INVALID_RECIPIENTS_ERROR_CODE = 'INVALID_RECIPIENTS';
	class QuotaRequestError extends Error {
		code;
		constructor(code, message = '') {
			super(message);
			this.code = code;
			this.name = 'QuotaRequestError';
		}
	}
	function toRequestError$1(failure) {
		const errors = main_core.Type.isPlainObject(failure) ? failure.errors : null;
		if (main_core.Type.isArray(errors) && errors.length > 0) {
			const error = errors[0];
			if (main_core.Type.isStringFilled(error.code)) {
				return new QuotaRequestError(error.code, main_core.Type.isStringFilled(error.message) ? error.message : '');
			}
		}
		return new QuotaRequestError(TRANSPORT_ERROR_CODE$1);
	}
	function assertSuccess$1(response) {
		if (!main_core.Type.isPlainObject(response) || response.status !== 'success' || !main_core.Type.isPlainObject(response.data)) {
			throw new QuotaRequestError(TRANSPORT_ERROR_CODE$1);
		}
		return response.data;
	}
	function isQuotaWithinTheContract(quotaGb) {
		return main_core.Type.isInteger(quotaGb) && quotaGb >= MIN_QUOTA_GB && quotaGb <= MAX_QUOTA_GB;
	}
	async function removeQuota$1(userId) {
		if (!main_core.Type.isInteger(userId)) {
			throw new QuotaRequestError(TRANSPORT_ERROR_CODE$1);
		}
		const request = {
			userId
		};
		const response = await main_core.ajax.runAction(REMOVE_ACTION, {
			data: request
		}).catch(failure => {
			throw toRequestError$1(failure);
		});
		return assertSuccess$1(response).removed;
	}
	async function removeQuotaBatch$1(userIds) {
		if (!isBatchWithinTheContract(userIds)) {
			throw new QuotaRequestError(INVALID_BATCH_ERROR_CODE);
		}
		const request = {
			userIds: [...userIds]
		};
		const response = await main_core.ajax.runAction(REMOVE_BATCH_ACTION, {
			data: request
		}).catch(failure => {
			throw toRequestError$1(failure);
		});
		return mapRemovalToModel(assertSuccess$1(response));
	}
	function isBatchWithinTheContract(userIds, maxBatchSize = MAX_BATCH_SIZE) {
		return main_core.Type.isArrayFilled(userIds) && userIds.length <= maxBatchSize && userIds.every(userId => main_core.Type.isInteger(userId));
	}
	async function resolveRecipients(entities) {
		if (!main_core.Type.isArrayFilled(entities) || !entities.every(entity => isKnownEntity(entity))) {
			throw new QuotaRequestError(INVALID_RECIPIENTS_ERROR_CODE);
		}
		const request = {
			entities: entities.map(entity => ({
				entityType: entity.entityType,
				entityId: entity.entityId,
				includeNested: entity.includeNested
			}))
		};
		const response = await main_core.ajax.runAction(RESOLVE_RECIPIENTS_ACTION, {
			data: request
		}).catch(failure => {
			throw toRequestError$1(failure);
		});
		return mapResolutionToModel(assertSuccess$1(response));
	}
	function isKnownEntity(entity) {
		return (entity.entityType === 'user' || entity.entityType === 'department') && main_core.Type.isInteger(entity.entityId) && main_core.Type.isBoolean(entity.includeNested);
	}
	async function describeSelection(userIds) {
		if (!isBatchWithinTheContract(userIds)) {
			throw new QuotaRequestError(INVALID_BATCH_ERROR_CODE);
		}
		const request = {
			userIds: [...userIds]
		};
		const response = await main_core.ajax.runAction(DESCRIBE_SELECTION_ACTION, {
			data: request
		}).catch(failure => {
			throw toRequestError$1(failure);
		});
		return {
			departments: mapCoverageToModel(assertSuccess$1(response))
		};
	}
	async function previewAssignment(userIds, quotaGb) {
		if (!isQuotaWithinTheContract(quotaGb)) {
			throw new QuotaRequestError(INVALID_QUOTA_SIZE_ERROR_CODE);
		}
		if (!isBatchWithinTheContract(userIds, MAX_PREVIEW_BATCH_SIZE)) {
			throw new QuotaRequestError(INVALID_BATCH_ERROR_CODE);
		}
		const request = {
			userIds: [...userIds],
			quotaGb
		};
		const response = await main_core.ajax.runAction(PREVIEW_ACTION, {
			data: request
		}).catch(failure => {
			throw toRequestError$1(failure);
		});
		return mapPreviewToModel(assertSuccess$1(response));
	}
	async function assignBatch(request) {
		if (!isQuotaWithinTheContract(request.quotaGb)) {
			throw new QuotaRequestError(INVALID_QUOTA_SIZE_ERROR_CODE);
		}
		if (!isBatchWithinTheContract(request.userIds)) {
			throw new QuotaRequestError(INVALID_BATCH_ERROR_CODE);
		}
		const data = {
			userIds: [...request.userIds],
			quotaGb: request.quotaGb,
			confirmReplace: request.confirmReplace === true,
			confirmBelowUsage: request.confirmBelowUsage === true
		};
		const response = await main_core.ajax.runAction(ASSIGN_BATCH_ACTION, {
			data
		}).catch(failure => {
			throw toRequestError$1(failure);
		});
		return mapBatchOutcomeToModel(assertSuccess$1(response));
	}

	async function removeQuota(employee) {
		try {
			await removeQuota$1(employee.userId);
			return [null, {
				removed: [employee.userId],
				failed: []
			}];
		} catch (error) {
			return [resolveErrorMessage$1(error), null];
		}
	}
	async function removeQuotaBatch(employees) {
		try {
			const removal = await removeQuotaBatch$1(employees.map(employee => employee.userId));
			return [null, toOutcome(removal, employees)];
		} catch (error) {
			return [resolveErrorMessage$1(error), null];
		}
	}
	function toOutcome(removal, employees) {
		const asked = new Map(employees.map(employee => [employee.userId, employee]));
		return {
			removed: removal.removed,
			failed: removal.failed.map(reason => ({
				userId: reason.userId,
				userName: reason.name === '' ? asked.get(reason.userId)?.userName ?? '' : reason.name,
				userPosition: asked.get(reason.userId)?.userPosition ?? null,
				userAvatar: asked.get(reason.userId)?.userAvatar ?? null,
				message: reason.message
			}))
		};
	}
	function resolveErrorMessage$1(error) {
		if (error instanceof QuotaRequestError && error.message !== '') {
			return error.message;
		}
		return main_core.Loc.getMessage('DISK_RESTRICTIONS_SETTINGS_QUOTA_REMOVE_ERROR') ?? '';
	}

	const READY_EVENT = 'Grid::ready';
	const UPDATED_EVENT = 'Grid::updated';
	const SORT_EVENT = 'BX.Main.grid:sort';
	const SELECTION_EVENTS = ['Grid::selectRow', 'Grid::unselectRow', 'Grid::selectRows', 'Grid::unselectRows', 'Grid::allRowsSelected', 'Grid::allRowsUnselected', 'Grid::thereSelectedRows', 'Grid::noSelectedRows'];
	const PAGINATION_LINK_SELECTOR = '.main-ui-pagination a[href]';
	const ROW_ATTRIBUTE = 'data-quota-row';
	const TOTAL_ATTRIBUTE = 'data-quota-total';
	function findGrid(id) {
		const manager = globalThis.BX?.Main?.gridManager;
		return manager?.getById(id)?.instance ?? null;
	}
	function parseRow(node) {
		const encoded = node.getAttribute(ROW_ATTRIBUTE);
		if (encoded === null) {
			return null;
		}
		try {
			const row = JSON.parse(encoded);
			return main_core.Type.isPlainObject(row) ? row : null;
		} catch {
			return null;
		}
	}
	class QuotaGrid {
		#id;
		#announcedGrid = null;
		#listeners = null;
		constructor(id) {
			this.#id = id;
		}
		attach(listeners) {
			this.detach();
			this.#listeners = listeners;
			main_core.addCustomEvent(window, READY_EVENT, this.#handleReady);
			main_core.addCustomEvent(window, UPDATED_EVENT, this.#handleUpdated);
			main_core.addCustomEvent(window, SORT_EVENT, this.#handleSort);
			SELECTION_EVENTS.forEach(eventName => {
				main_core.addCustomEvent(window, eventName, this.#handleSelectionChange);
			});
			if (this.isReady()) {
				listeners.onReady();
			}
		}
		detach() {
			main_core.removeCustomEvent(window, READY_EVENT, this.#handleReady);
			main_core.removeCustomEvent(window, UPDATED_EVENT, this.#handleUpdated);
			main_core.removeCustomEvent(window, SORT_EVENT, this.#handleSort);
			SELECTION_EVENTS.forEach(eventName => {
				main_core.removeCustomEvent(window, eventName, this.#handleSelectionChange);
			});
			this.#listeners = null;
			this.#announcedGrid = null;
		}
		isReady() {
			return this.#grid() !== null;
		}
		rows() {
			return this.#bodyNodes().map(node => parseRow(node)).filter(row => row !== null);
		}
		total() {
			const total = Number(this.#bodyNodes()[0]?.getAttribute(TOTAL_ATTRIBUTE));
			return Number.isInteger(total) && total > 0 ? total : 0;
		}
		selectedIds() {
			return (this.#grid()?.getRows().getSelectedIds() ?? []).map(Number);
		}
		currentPage() {
			return Math.max(this.#grid()?.getPagination().getCurrentPage() ?? 1, 1);
		}
		reload() {
			const grid = this.#grid();
			if (grid === null) {
				return Promise.resolve();
			}
			return new Promise(resolve => {
				grid.reloadTable('GET', {}, resolve, '', grid.getPagination().getCurrentPageParams());
			});
		}
		actionsButton(userId) {
			return this.#grid()?.getRows().getById(String(userId))?.getActionsButton() ?? null;
		}
		paginationLink() {
			return this.#grid()?.getContainer?.()?.querySelector(PAGINATION_LINK_SELECTOR) ?? null;
		}
		#grid() {
			return findGrid(this.#id) ?? this.#announcedGrid;
		}
		#bodyNodes() {
			return (this.#grid()?.getRows().getBodyChild() ?? []).map(row => row.getNode());
		}
		#isOwn(grid) {
			return grid?.getContainerId() === this.#id;
		}
		#handleReady = grid => {
			if (this.#isOwn(grid)) {
				this.#announcedGrid = grid;
				this.#listeners?.onReady();
			}
		};
		#handleUpdated = grid => {
			if (this.#isOwn(grid)) {
				this.#listeners?.onUpdated();
			}
		};
		#handleSort = (header, grid) => {
			if (this.#isOwn(grid)) {
				this.#listeners?.onSort(header.id, header.sort_order);
			}
		};
		#handleSelectionChange = () => {
			this.#listeners?.onSelectionChange();
		};
	}

	class QuotaList {
		items = [];
		total = 0;
		applyGridPage(items, total) {
			this.items = [...items];
			this.total = total;
		}
		calculatingCount() {
			return this.items.filter(item => item.usageStatus === 'calculating' || item.usedSize === null).length;
		}
	}

	const EXTENSION_NAME = 'disk.restrictions-settings';
	const THOUSANDS_SEPARATOR_SETTING = 'numberThousandsSeparator';
	function formatInteger(value) {
		const separator = main_core.Extension.getSettings(EXTENSION_NAME).get(THOUSANDS_SEPARATOR_SETTING, null);
		if (main_core.Type.isString(separator)) {
			return new Intl.NumberFormat('en-US', {
				maximumFractionDigits: 0
			}).formatToParts(value).map(part => part.type === 'group' ? separator : part.value).join('');
		}
		return formatByLanguage(value);
	}
	function formatByLanguage(value) {
		const language = main_core.Loc.getMessage('LANGUAGE_ID');
		const locale = language === 'kz' ? 'kk-KZ' : language;
		try {
			return new Intl.NumberFormat(main_core.Type.isStringFilled(locale) ? locale : undefined).format(value);
		} catch {
			return new Intl.NumberFormat().format(value);
		}
	}

	const REMOVE_BUTTON_CLASS = 'disk-restrictions-settings-quota-bulk-bar__remove';
	const QuotaBulkBar = ui_vue3.defineComponent({
		name: 'DiskRestrictionsSettingsQuotaBulkBar',
		components: {
			TextSm: ui_system_typography_vue.TextSm,
			UiButton: ui_vue3_components_button.Button
		},
		props: {
			count: {
				type: Number,
				required: true
			},
			isRemoving: {
				type: Boolean,
				default: false
			}
		},
		emits: ['editLimit', 'removeLimit'],
		setup() {
			return {
				AirButtonStyle: ui_vue3_components_button.AirButtonStyle,
				ButtonSize: ui_vue3_components_button.ButtonSize,
				removeButtonClass: REMOVE_BUTTON_CLASS
			};
		},
		computed: {
			countText() {
				return main_core.Loc.getMessage('DISK_RESTRICTIONS_SETTINGS_QUOTA_SELECTED', {
					'#COUNT#': formatInteger(this.count)
				}) ?? '';
			}
		},
		mounted() {
			ui_a11y.LiveAnnouncer.announce(main_core.Loc.getMessage('DISK_RESTRICTIONS_SETTINGS_QUOTA_BULK_ABOVE_ARIA_ANNOUNCE', {
				'#COUNT#': formatInteger(this.count)
			}) ?? '');
		},
		methods: {
			handleRemove() {
				this.$emit('removeLimit', this.removeButton());
			},
			removeButton() {
				const bar = this.$refs.bar;
				return main_core.Type.isElementNode(bar) ? bar.querySelector(`.${REMOVE_BUTTON_CLASS}`) : null;
			}
		},
		template: `
		<div
			ref="bar"
			class="disk-restrictions-settings-quota-bulk-bar"
			role="group"
			:aria-label="loc('DISK_RESTRICTIONS_SETTINGS_QUOTA_BULK_ARIA')"
			data-testid="disk-restrictions-quota-bulk-box"
		>
			<TextSm accent data-testid="disk-restrictions-quota-bulk-count">{{ countText }}</TextSm>
			<div class="disk-restrictions-settings-quota-bulk-bar__actions">
				<UiButton
					:text="loc('DISK_RESTRICTIONS_SETTINGS_QUOTA_BULK_EDIT')"
					:style="AirButtonStyle.OUTLINE_NO_ACCENT"
					:size="ButtonSize.SMALL"
					:disabled="isRemoving"
					:dataset="{ testid: 'disk-restrictions-quota-bulk-edit-btn' }"
					@click="$emit('editLimit')"
				/>
				<UiButton
					:class="removeButtonClass"
					:text="loc('DISK_RESTRICTIONS_SETTINGS_QUOTA_BULK_REMOVE')"
					:style="AirButtonStyle.TINTED_ALERT"
					:size="ButtonSize.SMALL"
					:loading="isRemoving"
					:dataset="{ testid: 'disk-restrictions-quota-bulk-remove-btn' }"
					@click="handleRemove"
				/>
			</div>
		</div>
	`
	});

	const AVATAR_SIZE = 36;
	const CLOSE_BUTTON_CLASS = 'disk-restrictions-settings-quota-removal-dialog__close';
	const SUMMARY_PHRASE = 'DISK_RESTRICTIONS_SETTINGS_QUOTA_REMOVAL_SUMMARY';
	const FINAL_SUMMARY_PHRASE = 'DISK_RESTRICTIONS_SETTINGS_QUOTA_REMOVAL_SUMMARY_FINAL';
	const QuotaRemovalDialog = ui_vue3.defineComponent({
		name: 'DiskRestrictionsSettingsQuotaRemovalDialog',
		components: {
			Avatar: ui_vue3_components_avatar.Avatar,
			Text2Xs: ui_system_typography_vue.Text2Xs,
			TextSm: ui_system_typography_vue.TextSm,
			UiButton: ui_vue3_components_button.Button
		},
		props: {
			outcome: {
				type: Object,
				required: true
			},
			canRetry: {
				type: Boolean,
				default: true
			}
		},
		emits: ['update:outcome', 'close'],
		setup() {
			return {
				AirButtonStyle: ui_vue3_components_button.AirButtonStyle,
				ButtonSize: ui_vue3_components_button.ButtonSize,
				closeButtonClass: CLOSE_BUTTON_CLASS,
				content: main_core.Dom.create('div', {
					props: {
						className: 'disk-restrictions-settings-quota-removal-dialog'
					},
					attrs: {
						'data-testid': 'disk-restrictions-quota-removal-dialog'
					}
				}),
				shell: null
			};
		},
		data() {
			return {
				isRetrying: false
			};
		},
		computed: {
			failures() {
				return this.outcome.failed;
			},
			askedCount() {
				return this.outcome.removed.length + this.failures.length;
			},
			summaryText() {
				const removedCount = this.outcome.removed.length;
				const phraseCode = this.canRetry ? SUMMARY_PHRASE : FINAL_SUMMARY_PHRASE;
				return main_core.Loc.getMessagePlural(phraseCode, removedCount, {
					'#REMOVED#': formatInteger(removedCount),
					'#TOTAL#': formatInteger(this.askedCount),
					'#FAILED#': formatInteger(this.failures.length)
				}) ?? '';
			}
		},
		mounted() {
			const shell = new ui_system_dialog.Dialog({
				title: phrase$4('DISK_RESTRICTIONS_SETTINGS_QUOTA_REMOVAL_TITLE'),
				content: this.content,
				hasOverlay: true,
				closeByClickOutside: false
			});
			shell.subscribe('onHide', () => {
				this.$emit('close');
			});
			this.shell = shell;
			shell.show();
			this.closeButton()?.focus();
		},
		beforeUnmount() {
			this.shell?.unsubscribeAll('onHide');
			this.shell?.hide();
			this.shell = null;
		},
		methods: {
			async handleRetry() {
				if (this.isRetrying) {
					return;
				}
				this.isRetrying = true;
				const pressed = document.activeElement;
				const [message, outcome] = await removeQuotaBatch(this.failures);
				this.isRetrying = false;
				this.$emit('update:outcome', outcome ?? this.refusedOutcome(message ?? ''));
				void this.$nextTick(() => {
					returnFocusIfLost(pressed);
				});
			},
			refusedOutcome(message) {
				return {
					removed: [],
					failed: this.failures.map(failure => ({
						...failure,
						message
					}))
				};
			},
			avatarOptions(failure) {
				return {
					size: AVATAR_SIZE,
					userName: this.nameOf(failure),
					userpicPath: failure.userAvatar ?? ''
				};
			},
			nameOf(failure) {
				if (failure.userName !== '') {
					return failure.userName;
				}
				return main_core.Loc.getMessage('DISK_RESTRICTIONS_SETTINGS_QUOTA_RESULT_UNNAMED', {
					'#ID#': String(failure.userId)
				}) ?? '';
			},
			closeButton() {
				const button = this.content.querySelector(`.${CLOSE_BUTTON_CLASS}`);
				return main_core.Type.isElementNode(button) ? button : null;
			}
		},
		template: `
		<Teleport :to="content">
			<TextSm
				tag="div"
				class="disk-restrictions-settings-quota-removal-dialog__summary"
				data-testid="disk-restrictions-quota-removal-dialog-summary"
			>
				{{ summaryText }}
			</TextSm>
			<div
				class="disk-restrictions-settings-quota-removal-dialog__list"
				data-testid="disk-restrictions-quota-removal-dialog-failed-list"
			>
				<div class="disk-restrictions-settings-quota-removal-dialog__scroll">
					<div
						v-for="failure in failures"
						:key="failure.userId"
						class="disk-restrictions-settings-quota-removal-dialog__employee"
						:data-testid="'disk-restrictions-quota-removal-dialog-failed-' + failure.userId"
					>
						<Avatar :options="avatarOptions(failure)" aria-hidden="true"/>
						<div class="disk-restrictions-settings-quota-removal-dialog__identity">
							<TextSm
								wrap="truncate"
								:data-testid="'disk-restrictions-quota-removal-dialog-failed-name-' + failure.userId"
							>
								{{ nameOf(failure) }}
							</TextSm>
							<Text2Xs
								v-if="failure.userPosition !== null"
								class="disk-restrictions-settings-quota-removal-dialog__position"
								wrap="truncate"
							>
								{{ failure.userPosition }}
							</Text2Xs>
							<Text2Xs class="disk-restrictions-settings-quota-removal-dialog__reason">
								{{ failure.message }}
							</Text2Xs>
						</div>
					</div>
				</div>
			</div>
			<div
				class="disk-restrictions-settings-quota-removal-dialog__actions"
				data-testid="disk-restrictions-quota-removal-dialog-actions-box"
			>
				<UiButton
					:class="closeButtonClass"
					:text="loc('DISK_RESTRICTIONS_SETTINGS_QUOTA_REMOVAL_CLOSE')"
					:style="AirButtonStyle.OUTLINE_NO_ACCENT"
					:size="ButtonSize.LARGE"
					:dataset="{ testid: 'disk-restrictions-quota-removal-dialog-close-btn' }"
					@click="$emit('close')"
				/>
				<UiButton
					v-if="canRetry"
					:text="loc('DISK_RESTRICTIONS_SETTINGS_QUOTA_REMOVAL_RETRY')"
					:style="AirButtonStyle.FILLED"
					:size="ButtonSize.LARGE"
					:loading="isRetrying"
					:dataset="{ testid: 'disk-restrictions-quota-removal-dialog-retry-btn' }"
					@click="handleRetry"
				/>
			</div>
		</Teleport>
	`
	});
	function phrase$4(code) {
		return main_core.Loc.getMessage(code) ?? '';
	}

	function resolveQuotaRecipients(entities) {
		return resolveRecipients(entities);
	}
	async function describeQuotaSelection(userIds) {
		return (await describeSelection(userIds)).departments;
	}

	function getRootRuntime() {
		return main_core.Page.getRootWindow().BX.Runtime;
	}
	function getRootDocument() {
		try {
			return main_core.Page.getRootWindow().document ?? document;
		} catch {
			return document;
		}
	}

	function toRecipientKey(entity) {
		if (entity.entityType === 'user') {
			return `user:${entity.entityId}`;
		}
		return `department:${entity.entityId}:${entity.includeNested ? 1 : 0}`;
	}
	function toSnapshotKey(department) {
		return `department-snapshot:${department.id}:${department.includeNested ? 1 : 0}`;
	}
	class QuotaRecipientSelection {
		entries = [];
		excludedUserIds = [];
		static fromRows(rows, covered) {
			const selection = new QuotaRecipientSelection();
			const selectedIds = new Set(rows.map(row => row.userId));
			const foldedIds = new Set();
			const departments = [...covered].sort((left, right) => right.userIds.length - left.userIds.length);
			for (const department of departments) {
				const members = [...new Set(department.userIds)];
				const isWhollySelected = members.length > 0 && members.every(userId => selectedIds.has(userId));
				const addsAnybody = members.some(userId => !foldedIds.has(userId));
				if (!isWhollySelected || !addsAnybody) {
					continue;
				}
				selection.addChip({
					key: toSnapshotKey(department),
					kind: 'department-snapshot',
					title: department.name,
					includeNested: department.includeNested
				}, members);
				members.forEach(userId => {
					foldedIds.add(userId);
				});
			}
			for (const row of rows) {
				if (foldedIds.has(row.userId)) {
					continue;
				}
				selection.addChip({
					key: toRecipientKey({
						entityType: 'user',
						entityId: row.userId,
						includeNested: false
					}),
					kind: 'user',
					title: row.userName,
					includeNested: false
				}, [row.userId]);
			}
			return selection;
		}
		addChip(chip, userIds) {
			const entry = {
				chip: {
					...chip
				},
				userIds: [...new Set(userIds)]
			};
			const index = this.entries.findIndex(existing => existing.chip.key === chip.key);
			this.entries = index === -1 ? [...this.entries, entry] : this.entries.map((existing, position) => position === index ? entry : existing);
		}
		removeChip(key) {
			this.entries = this.entries.filter(entry => entry.chip.key !== key);
		}
		exclude(userIds) {
			this.excludedUserIds = [...new Set([...this.excludedUserIds, ...userIds])];
		}
		get userIds() {
			const excluded = new Set(this.excludedUserIds);
			const unique = new Set();
			for (const entry of this.entries) {
				for (const userId of entry.userIds) {
					if (!excluded.has(userId)) {
						unique.add(userId);
					}
				}
			}
			return [...unique];
		}
		get count() {
			return this.userIds.length;
		}
		get hasOverlap() {
			const excluded = new Set(this.excludedUserIds);
			const named = this.entries.reduce((total, entry) => total + entry.userIds.filter(userId => !excluded.has(userId)).length, 0);
			return named > this.count;
		}
		get chips() {
			return this.entries.map(entry => ({
				...entry.chip
			}));
		}
	}

	const MAX_EXISTING_SIZES = 2;
	async function previewQuotaAssignment(userIds, quotaGb) {
		let preview = {
			activeUserIds: [],
			excluded: [],
			existingCount: 0,
			existingSizes: [],
			belowUsageCount: 0,
			unknownUsageCount: 0
		};
		for (const chunk of toChunks(userIds, MAX_PREVIEW_BATCH_SIZE)) {
			preview = merge(preview, await previewAssignment(chunk, quotaGb));
		}
		return preview;
	}
	function merge(total, part) {
		const existingSizes = [...new Set([...total.existingSizes, ...part.existingSizes])].sort((left, right) => left - right).slice(0, MAX_EXISTING_SIZES);
		return {
			activeUserIds: [...total.activeUserIds, ...part.activeUserIds],
			excluded: [...total.excluded, ...part.excluded],
			existingCount: total.existingCount + part.existingCount,
			existingSizes,
			belowUsageCount: total.belowUsageCount + part.belowUsageCount,
			unknownUsageCount: total.unknownUsageCount + part.unknownUsageCount
		};
	}
	function toChunks(userIds, size) {
		const chunks = [];
		for (let start = 0; start < userIds.length; start += size) {
			chunks.push(userIds.slice(start, start + size));
		}
		return chunks;
	}

	const REQUEST_FAILED_CODE = 'REQUEST_FAILED';
	async function assignQuotas(request, onProgress) {
		const outcome = {
			assigned: [],
			failed: []
		};
		const total = request.userIds.length;
		let done = 0;
		for (const chunk of toChunks(request.userIds, MAX_BATCH_SIZE)) {
			try {
				const part = await assignBatch({
					...request,
					userIds: chunk
				});
				outcome.assigned.push(...part.assigned);
				outcome.failed.push(...part.failed);
			} catch (error) {
				outcome.failed.push(...chunk.map(userId => ({
					userId,
					name: '',
					code: REQUEST_FAILED_CODE,
					message: error instanceof QuotaRequestError ? error.message : ''
				})));
			}
			done += chunk.length;
			onProgress?.(done, total);
		}
		return outcome;
	}

	const WHOLE_NUMBER = /^\d+$/;
	const PREVIEW_DELAY = 400;
	const LIMIT_INPUT_ID = 'disk-restrictions-quota-limit-input';
	const LIMIT_ERROR_ID = 'disk-restrictions-quota-limit-fault';
	const LIMIT_HINT_ID = 'disk-restrictions-quota-limit-hint';
	const CONFIRM_REPLACE_ID = 'disk-restrictions-quota-confirm-replace';
	const CONFIRM_BELOW_USAGE_ID = 'disk-restrictions-quota-confirm-below-usage';
	const CONFIRM_UNKNOWN_USAGE_ID = 'disk-restrictions-quota-confirm-unknown-usage';
	const RETRY_TEST_ID = 'disk-restrictions-quota-limit-retry-btn';
	const QuotaLimitStep = ui_vue3.defineComponent({
		name: 'DiskRestrictionsSettingsQuotaLimitStep',
		components: {
			Alert: ui_system_alert_vue.Alert,
			BInput: ui_system_input_vue.BInput,
			Checkbox: ui_system_checkbox_vue.Checkbox,
			Text2Xs: ui_system_typography_vue.Text2Xs,
			TextSm: ui_system_typography_vue.TextSm,
			TextXs: ui_system_typography_vue.TextXs,
			UiButton: ui_vue3_components_button.Button
		},
		props: {
			selection: {
				type: Object,
				required: true
			},
			initialLimitGb: {
				type: Number,
				default: null
			},
			replaceImplied: {
				type: Boolean,
				default: false
			},
			recipientsPending: {
				type: Boolean,
				default: false
			},
			footer: {
				type: null,
				default: null
			},
			previewDelay: {
				type: Number,
				default: PREVIEW_DELAY
			}
		},
		emits: ['applied', 'close', 'busy'],
		setup() {
			return {
				AirButtonStyle: ui_vue3_components_button.AirButtonStyle,
				AlertDesign: ui_system_alert.AlertDesign,
				ButtonSize: ui_vue3_components_button.ButtonSize,
				CheckboxSize: ui_system_checkbox_vue.CheckboxSize,
				InputDesign: ui_system_input_vue.InputDesign,
				InputSize: ui_system_input_vue.InputSize,
				limitInputId: LIMIT_INPUT_ID,
				limitErrorId: LIMIT_ERROR_ID,
				limitHintId: LIMIT_HINT_ID,
				confirmReplaceId: CONFIRM_REPLACE_ID,
				confirmBelowUsageId: CONFIRM_BELOW_USAGE_ID,
				confirmUnknownUsageId: CONFIRM_UNKNOWN_USAGE_ID,
				previewTimer: null,
				previewRequest: 0
			};
		},
		data() {
			return {
				limit: this.initialLimitGb === null ? '' : String(this.initialLimitGb),
				isTouched: false,
				preview: null,
				previewedKey: null,
				isPreviewing: false,
				hasPreviewError: false,
				excluded: [],
				confirmations: {
					replace: false,
					belowUsage: false,
					unknownUsage: false
				},
				isApplying: false,
				progress: null,
				assignError: null,
				askedCount: 0,
				assignedCount: 0,
				failures: [],
				canRetry: true,
				lastRequest: null
			};
		},
		computed: {
			applyText() {
				return phrase$3(this.replaceImplied ? 'DISK_RESTRICTIONS_SETTINGS_QUOTA_EDIT_SUBMIT' : 'DISK_RESTRICTIONS_SETTINGS_QUOTA_ADD_SUBMIT');
			},
			limitFault() {
				const typed = this.limit.trim();
				if (typed === '') {
					return phrase$3('DISK_RESTRICTIONS_SETTINGS_QUOTA_ADD_LIMIT_REQUIRED');
				}
				if (!WHOLE_NUMBER.test(typed)) {
					return phrase$3('DISK_RESTRICTIONS_SETTINGS_QUOTA_ADD_LIMIT_WHOLE');
				}
				const quotaGb = Number(typed);
				if (quotaGb < MIN_QUOTA_GB || quotaGb > MAX_QUOTA_GB) {
					return main_core.Loc.getMessage('DISK_RESTRICTIONS_SETTINGS_QUOTA_ADD_LIMIT_RANGE', {
						'#MIN#': formatInteger(MIN_QUOTA_GB),
						'#MAX#': formatInteger(MAX_QUOTA_GB)
					}) ?? '';
				}
				return null;
			},
			limitError() {
				return this.limit.trim() === '' && !this.isTouched ? null : this.limitFault;
			},
			quotaGb() {
				return this.limitFault === null ? Number(this.limit.trim()) : null;
			},
			count() {
				return this.selection.count;
			},
			previewKey() {
				if (this.quotaGb === null || this.count === 0) {
					return null;
				}
				return `${this.selection.userIds.join(',')}|${this.quotaGb}`;
			},
			isPreviewCurrent() {
				return this.preview !== null && this.previewKey !== null && this.previewedKey === this.previewKey;
			},
			totalText() {
				if (this.quotaGb === null || this.count === 0) {
					return '';
				}
				return main_core.Loc.getMessagePlural('DISK_RESTRICTIONS_SETTINGS_QUOTA_LIMIT_TOTAL', this.count, {
					'#COUNT#': formatInteger(this.count),
					'#LIMIT#': formatInteger(this.quotaGb),
					'#TOTAL#': formatInteger(this.count * this.quotaGb)
				}) ?? '';
			},
			currentPreview() {
				return this.isPreviewCurrent ? this.preview : null;
			},
			replaceText() {
				return countPhrase('DISK_RESTRICTIONS_SETTINGS_QUOTA_REPLACE_WARNING', this.currentPreview?.existingCount ?? 0);
			},
			belowUsageText() {
				return countPhrase('DISK_RESTRICTIONS_SETTINGS_QUOTA_BELOW_USAGE_WARNING', this.currentPreview?.belowUsageCount ?? 0);
			},
			unknownUsageText() {
				return countPhrase('DISK_RESTRICTIONS_SETTINGS_QUOTA_UNKNOWN_USAGE_WARNING', this.currentPreview?.unknownUsageCount ?? 0);
			},
			needsReplace() {
				return !this.replaceImplied && (this.currentPreview?.existingCount ?? 0) > 0;
			},
			needsBelowUsage() {
				return (this.currentPreview?.belowUsageCount ?? 0) > 0;
			},
			needsUnknownUsage() {
				return (this.currentPreview?.unknownUsageCount ?? 0) > 0;
			},
			isConfirmed() {
				return (!this.needsReplace || this.confirmations.replace) && (!this.needsBelowUsage || this.confirmations.belowUsage) && (!this.needsUnknownUsage || this.confirmations.unknownUsage);
			},
			shownExcluded() {
				const named = new Set(this.selection.entries.flatMap(entry => entry.userIds));
				return this.excluded.filter(recipient => named.has(recipient.userId));
			},
			isNobodyLeft() {
				return this.count === 0 && this.shownExcluded.length > 0;
			},
			hasResult() {
				return this.failures.length > 0;
			},
			canApply() {
				return !this.isApplying && !this.recipientsPending && this.isPreviewCurrent && this.isConfirmed;
			},
			progressText() {
				return main_core.Loc.getMessage('DISK_RESTRICTIONS_SETTINGS_QUOTA_ASSIGN_PROGRESS_ARIA', {
					'#DONE#': formatInteger(this.progress?.done ?? 0),
					'#TOTAL#': formatInteger(this.progress?.total ?? 0)
				}) ?? '';
			},
			progressPercent() {
				return this.progress === null || this.progress.total === 0 ? 0 : Math.round(this.progress.done * 100 / this.progress.total);
			},
			resultText() {
				return main_core.Loc.getMessagePlural('DISK_RESTRICTIONS_SETTINGS_QUOTA_RESULT_SUMMARY', this.assignedCount, {
					'#ASSIGNED#': formatInteger(this.assignedCount),
					'#TOTAL#': formatInteger(this.askedCount),
					'#FAILED#': formatInteger(this.failures.length)
				}) ?? '';
			},
			retryText() {
				return main_core.Loc.getMessage('DISK_RESTRICTIONS_SETTINGS_QUOTA_RETRY_FAILED', {
					'#COUNT#': formatInteger(this.failures.length)
				}) ?? '';
			}
		},
		watch: {
			isApplying: {
				handler(isApplying) {
					this.$emit('busy', isApplying);
				},
				flush: 'sync'
			},
			previewKey: {
				handler(key) {
					this.cancelPreview();
					if (key !== null && key !== this.previewedKey) {
						this.previewTimer = window.setTimeout(() => {
							this.previewTimer = null;
							void this.runPreview();
						}, this.previewDelay);
					}
				},
				immediate: true
			}
		},
		mounted() {
			this.nameFields();
		},
		updated() {
			this.nameFields();
		},
		beforeUnmount() {
			this.cancelPreview();
			this.previewRequest++;
		},
		methods: {
			handleLimitChange(limit) {
				this.limit = limit;
			},
			handleLimitBlur() {
				this.isTouched = true;
			},
			cancelPreview() {
				if (this.previewTimer !== null) {
					clearTimeout(this.previewTimer);
					this.previewTimer = null;
				}
			},
			async runPreview() {
				const quotaGb = this.quotaGb;
				if (quotaGb === null || this.count === 0) {
					return;
				}
				const request = ++this.previewRequest;
				const key = this.previewKey;
				this.isPreviewing = true;
				this.hasPreviewError = false;
				try {
					const preview = await previewQuotaAssignment(this.selection.userIds, quotaGb);
					if (request !== this.previewRequest || key !== this.previewKey) {
						return;
					}
					if (preview.excluded.length > 0) {
						this.selection.exclude(preview.excluded.map(recipient => recipient.userId));
						this.excluded = [...this.excluded, ...preview.excluded];
						ui_a11y.LiveAnnouncer.announce(phrase$3('DISK_RESTRICTIONS_SETTINGS_QUOTA_EXCLUDED_TITLE'));
					}
					this.preview = preview;
					this.confirmations = {
						replace: false,
						belowUsage: false,
						unknownUsage: false
					};
					this.previewedKey = this.previewKey;
				} catch {
					if (request === this.previewRequest) {
						this.preview = null;
						this.hasPreviewError = true;
					}
				} finally {
					if (request === this.previewRequest) {
						this.isPreviewing = false;
					}
				}
			},
			handleConfirm(kind, value) {
				this.confirmations = {
					...this.confirmations,
					[kind]: value
				};
			},
			async handleApply() {
				if (!this.canApply || this.quotaGb === null) {
					return;
				}
				this.askedCount = this.count;
				await this.send({
					userIds: this.selection.userIds,
					quotaGb: this.quotaGb,
					confirmReplace: this.replaceImplied || this.confirmations.replace,
					confirmBelowUsage: this.confirmations.belowUsage || this.confirmations.unknownUsage
				});
			},
			async handleRetry() {
				if (this.isApplying || !this.canRetry || this.lastRequest === null || this.failures.length === 0) {
					return;
				}
				await this.send({
					...this.lastRequest,
					userIds: this.failures.map(failure => failure.userId)
				});
			},
			async send(request) {
				this.isApplying = true;
				this.assignError = null;
				this.lastRequest = request;
				this.progress = request.userIds.length > MAX_BATCH_SIZE ? {
					done: 0,
					total: request.userIds.length
				} : null;
				const outcome = await assignQuotas(request, (done, total) => {
					if (this.progress !== null) {
						this.progress = {
							done,
							total
						};
					}
				});
				this.isApplying = false;
				this.progress = null;
				if (isWholeFailure(outcome)) {
					this.assignError = outcome.failed.find(failure => failure.message !== '')?.message ?? phrase$3('DISK_RESTRICTIONS_SETTINGS_QUOTA_SAVE_ERROR');
					ui_a11y.LiveAnnouncer.announce(phrase$3('DISK_RESTRICTIONS_SETTINGS_QUOTA_SAVE_ERROR_TITLE'));
					return;
				}
				this.canRetry = !isSameRefusal$1(this.failures, outcome);
				this.assignedCount += outcome.assigned.length;
				this.failures = outcome.failed;
				this.$emit('applied', outcome);
				if (this.failures.length > 0) {
					ui_a11y.LiveAnnouncer.announce(this.resultText);
					void this.$nextTick(() => {
						this.$refs.result?.focus();
					});
				}
			},
			failureName(failure) {
				if (failure.name !== '') {
					return failure.name;
				}
				const chip = this.selection.chips.find(candidate => candidate.key === `user:${failure.userId}`);
				return chip?.title ?? main_core.Loc.getMessage('DISK_RESTRICTIONS_SETTINGS_QUOTA_RESULT_UNNAMED', {
					'#ID#': String(failure.userId)
				}) ?? '';
			},
			failureReason(failure) {
				return failure.message === '' ? phrase$3('DISK_RESTRICTIONS_SETTINGS_QUOTA_SAVE_ERROR') : failure.message;
			},
			focusLimit() {
				const limit = this.$refs.limitInput ?? {};
				limit.focus?.();
			},
			nameFields() {
				const box = this.$refs.limitField;
				const input = main_core.Type.isElementNode(box) ? box.querySelector('input') : null;
				main_core.Dom.attr(input, 'id', LIMIT_INPUT_ID);
				main_core.Dom.attr(input, 'inputmode', 'numeric');
				main_core.Dom.attr(input, 'aria-invalid', this.limitError === null ? null : 'true');
				main_core.Dom.attr(input, 'aria-describedby', this.limitError === null ? LIMIT_HINT_ID : `${LIMIT_ERROR_ID} ${LIMIT_HINT_ID}`);
				const footer = this.footer ?? this.$el;
				const retry = main_core.Type.isElementNode(footer) ? footer.querySelector(`[data-testid="${RETRY_TEST_ID}"]`) : null;
				main_core.Dom.attr(retry, 'aria-label', this.hasResult ? main_core.Loc.getMessage('DISK_RESTRICTIONS_SETTINGS_QUOTA_RETRY_FAILED_ARIA', {
					'#COUNT#': formatInteger(this.failures.length)
				}) : null);
			}
		},
		template: `
		<div class="disk-restrictions-settings-quota-limit-step" data-testid="disk-restrictions-quota-limit-step">
			<template v-if="hasResult">
				<div
					ref="result"
					class="disk-restrictions-settings-quota-limit-step__result"
					tabindex="-1"
					data-testid="disk-restrictions-quota-limit-result"
				>
					<TextSm tag="p" data-testid="disk-restrictions-quota-limit-result-summary">{{ resultText }}</TextSm>
					<ul
						class="disk-restrictions-settings-quota-limit-step__failures"
						data-testid="disk-restrictions-quota-limit-failures"
					>
						<li
							v-for="failure in failures"
							:key="failure.userId"
							class="disk-restrictions-settings-quota-limit-step__failure"
							:data-testid="'disk-restrictions-quota-limit-failure-' + failure.userId"
						>
							<TextSm>{{ failureName(failure) }}</TextSm>
							<Text2Xs class="disk-restrictions-settings-quota-limit-step__reason">
								{{ failureReason(failure) }}
							</Text2Xs>
						</li>
					</ul>
				</div>
			</template>
			<template v-else>
				<div
					ref="limitField"
					class="disk-restrictions-settings-quota-limit-step__field"
					data-testid="disk-restrictions-quota-limit-field"
				>
					<TextSm tag="label" class="disk-restrictions-settings-quota-limit-step__label" :for="limitInputId">
						{{ loc('DISK_RESTRICTIONS_SETTINGS_QUOTA_ADD_LIMIT_LABEL') }}
					</TextSm>
					<div class="disk-restrictions-settings-quota-limit-step__limit">
						<BInput
							ref="limitInput"
							:modelValue="limit"
							:size="InputSize.Md"
							:placeholder="loc('DISK_RESTRICTIONS_SETTINGS_QUOTA_ADD_LIMIT_PLACEHOLDER')"
							:design="isApplying ? InputDesign.Disabled : InputDesign.Grey"
							stretched
							data-testid="disk-restrictions-quota-limit-input"
							@update:modelValue="handleLimitChange"
							@blur="handleLimitBlur"
						/>
						<Text2Xs class="disk-restrictions-settings-quota-limit-step__unit" aria-hidden="true">
							{{ loc('DISK_RESTRICTIONS_SETTINGS_QUOTA_ADD_LIMIT_UNIT') }}
						</Text2Xs>
					</div>
					<Text2Xs
						v-if="limitError !== null"
						:id="limitErrorId"
						class="disk-restrictions-settings-quota-limit-step__error"
						role="alert"
						data-testid="disk-restrictions-quota-limit-error"
					>
						{{ limitError }}
					</Text2Xs>
					<Text2Xs
						:id="limitHintId"
						class="disk-restrictions-settings-quota-limit-step__hint"
						data-testid="disk-restrictions-quota-limit-hint"
					>
						{{ loc('DISK_RESTRICTIONS_SETTINGS_QUOTA_LIMIT_HINT') }}
					</Text2Xs>
				</div>
				<div
					v-if="totalText !== ''"
					class="disk-restrictions-settings-quota-limit-step__total"
					data-testid="disk-restrictions-quota-limit-total"
				>
					<TextSm accent>{{ totalText }}</TextSm>
					<Text2Xs class="disk-restrictions-settings-quota-limit-step__hint">
						{{ loc('DISK_RESTRICTIONS_SETTINGS_QUOTA_LIMIT_TOTAL_NOTE') }}
					</Text2Xs>
				</div>
				<Alert
					v-if="shownExcluded.length > 0"
					:design="AlertDesign.tintedWarning"
					data-testid="disk-restrictions-quota-limit-excluded"
				>
					<div class="disk-restrictions-settings-quota-limit-step__warning">
						<TextSm accent>{{ loc('DISK_RESTRICTIONS_SETTINGS_QUOTA_EXCLUDED_TITLE') }}</TextSm>
						<ul class="disk-restrictions-settings-quota-limit-step__excluded">
							<li
								v-for="recipient in shownExcluded"
								:key="recipient.userId"
								:data-testid="'disk-restrictions-quota-limit-excluded-' + recipient.userId"
							>
								<TextSm>{{ recipient.name }}</TextSm>
							</li>
						</ul>
					</div>
				</Alert>
				<Alert
					v-if="isNobodyLeft"
					:design="AlertDesign.tintedAlert"
					role="alert"
					data-testid="disk-restrictions-quota-limit-nobody"
				>
					<TextSm>{{ loc('DISK_RESTRICTIONS_SETTINGS_QUOTA_EXCLUDED_EMPTY') }}</TextSm>
				</Alert>
				<Alert
					v-if="hasPreviewError"
					:design="AlertDesign.tintedAlert"
					role="alert"
					data-testid="disk-restrictions-quota-limit-preview-error"
				>
					<div class="disk-restrictions-settings-quota-limit-step__warning">
						<TextSm>{{ loc('DISK_RESTRICTIONS_SETTINGS_QUOTA_PREVIEW_ERROR') }}</TextSm>
						<div>
							<UiButton
								:text="loc('DISK_RESTRICTIONS_SETTINGS_QUOTA_PREVIEW_RETRY')"
								:style="AirButtonStyle.OUTLINE"
								:size="ButtonSize.SMALL"
								:dataset="{ testid: 'disk-restrictions-quota-limit-preview-retry-btn' }"
								@click="runPreview"
							/>
						</div>
					</div>
				</Alert>
				<Alert
					v-if="needsReplace"
					:design="AlertDesign.tintedWarning"
					data-testid="disk-restrictions-quota-limit-replace"
				>
					<div class="disk-restrictions-settings-quota-limit-step__warning">
						<TextSm>{{ replaceText }}</TextSm>
						<div class="disk-restrictions-settings-quota-limit-step__confirm">
							<Checkbox
								:id="confirmReplaceId"
								:modelValue="confirmations.replace"
								:disabled="isApplying"
								:size="CheckboxSize.Md"
								data-testid="disk-restrictions-quota-limit-confirm-replace"
								@update:modelValue="handleConfirm('replace', $event)"
							/>
							<TextXs tag="label" :for="confirmReplaceId">
								{{ loc('DISK_RESTRICTIONS_SETTINGS_QUOTA_REPLACE_CONFIRM') }}
							</TextXs>
						</div>
					</div>
				</Alert>
				<Alert
					v-if="needsBelowUsage"
					:design="AlertDesign.tintedWarning"
					data-testid="disk-restrictions-quota-limit-below-usage"
				>
					<div class="disk-restrictions-settings-quota-limit-step__warning">
						<TextSm>{{ belowUsageText }}</TextSm>
						<div class="disk-restrictions-settings-quota-limit-step__confirm">
							<Checkbox
								:id="confirmBelowUsageId"
								:modelValue="confirmations.belowUsage"
								:disabled="isApplying"
								:size="CheckboxSize.Md"
								data-testid="disk-restrictions-quota-limit-confirm-below-usage"
								@update:modelValue="handleConfirm('belowUsage', $event)"
							/>
							<TextXs tag="label" :for="confirmBelowUsageId">
								{{ loc('DISK_RESTRICTIONS_SETTINGS_QUOTA_BELOW_USAGE_CONFIRM') }}
							</TextXs>
						</div>
					</div>
				</Alert>
				<Alert
					v-if="needsUnknownUsage"
					:design="AlertDesign.tintedWarning"
					data-testid="disk-restrictions-quota-limit-unknown-usage"
				>
					<div class="disk-restrictions-settings-quota-limit-step__warning">
						<TextSm>{{ unknownUsageText }}</TextSm>
						<div class="disk-restrictions-settings-quota-limit-step__confirm">
							<Checkbox
								:id="confirmUnknownUsageId"
								:modelValue="confirmations.unknownUsage"
								:disabled="isApplying"
								:size="CheckboxSize.Md"
								data-testid="disk-restrictions-quota-limit-confirm-unknown-usage"
								@update:modelValue="handleConfirm('unknownUsage', $event)"
							/>
							<TextXs tag="label" :for="confirmUnknownUsageId">
								{{ loc('DISK_RESTRICTIONS_SETTINGS_QUOTA_UNKNOWN_USAGE_CONFIRM') }}
							</TextXs>
						</div>
					</div>
				</Alert>
			</template>
			<div
				v-if="progress !== null"
				class="disk-restrictions-settings-quota-limit-step__progress"
				data-testid="disk-restrictions-quota-limit-progress"
			>
				<TextSm aria-hidden="true">{{ progressText }}</TextSm>
				<div
					class="disk-restrictions-settings-quota-limit-step__bar"
					role="progressbar"
					aria-valuemin="0"
					:aria-valuemax="progress.total"
					:aria-valuenow="progress.done"
					:aria-valuetext="progressText"
				>
					<div class="disk-restrictions-settings-quota-limit-step__bar-fill" :style="{ width: progressPercent + '%' }"/>
				</div>
			</div>
			<Alert
				v-if="assignError !== null"
				:design="AlertDesign.tintedAlert"
				role="alert"
				data-testid="disk-restrictions-quota-limit-assign-error"
			>
				<div class="disk-restrictions-settings-quota-limit-step__warning">
					<TextSm accent>{{ loc('DISK_RESTRICTIONS_SETTINGS_QUOTA_SAVE_ERROR_TITLE') }}</TextSm>
					<TextSm>{{ assignError }}</TextSm>
				</div>
			</Alert>
			<Teleport :to="footer ?? 'body'" :disabled="footer === null">
				<div v-if="hasResult" class="disk-restrictions-settings-quota-wizard__actions">
					<UiButton
						v-if="canRetry"
						:text="retryText"
						:style="AirButtonStyle.FILLED"
						:size="ButtonSize.LARGE"
						:loading="isApplying"
						:dataset="{ testid: 'disk-restrictions-quota-limit-retry-btn' }"
						@click="handleRetry"
					/>
					<UiButton
						:text="loc('DISK_RESTRICTIONS_SETTINGS_QUOTA_REMOVAL_CLOSE')"
						:style="AirButtonStyle.PLAIN"
						:size="ButtonSize.LARGE"
						:disabled="isApplying"
						:dataset="{ testid: 'disk-restrictions-quota-limit-close-btn' }"
						@click="$emit('close')"
					/>
				</div>
				<div v-else class="disk-restrictions-settings-quota-wizard__actions">
					<UiButton
						:text="applyText"
						:style="AirButtonStyle.FILLED"
						:size="ButtonSize.LARGE"
						:disabled="!canApply"
						:loading="isApplying"
						:dataset="{ testid: 'disk-restrictions-quota-limit-apply-btn' }"
						@click="handleApply"
					/>
					<UiButton
						:text="loc('DISK_RESTRICTIONS_SETTINGS_QUOTA_ADD_CANCEL')"
						:style="AirButtonStyle.PLAIN"
						:size="ButtonSize.LARGE"
						:disabled="isApplying"
						:dataset="{ testid: 'disk-restrictions-quota-wizard-cancel-btn' }"
						@click="$emit('close')"
					/>
				</div>
			</Teleport>
		</div>
	`
	});
	function isWholeFailure(outcome) {
		return outcome.assigned.length === 0 && outcome.failed.length > 0 && outcome.failed.every(failure => failure.code === REQUEST_FAILED_CODE);
	}
	function countPhrase(code, count) {
		return main_core.Loc.getMessagePlural(code, count, {
			'#COUNT#': formatInteger(count)
		}) ?? '';
	}
	function phrase$3(code) {
		return main_core.Loc.getMessage(code) ?? '';
	}
	function isSameRefusal$1(before, after) {
		if (before.length === 0 || after.assigned.length > 0 || before.length !== after.failed.length) {
			return false;
		}
		return after.failed.every((failure, index) => {
			return failure.userId === before[index].userId && failure.code === before[index].code && failure.message === before[index].message;
		});
	}

	const SELECTOR_EXTENSION = 'ui.entity-selector';
	const SELECTOR_ID = 'disk-restrictions-quota-recipients-selector';
	const SELECTOR_CONTEXT = 'DISK_RESTRICTIONS_QUOTA';
	const INPUT_ID = 'disk-restrictions-quota-recipients-input';
	const COUNT_ID = 'disk-restrictions-quota-recipients-count';
	const NOTICE_ID = 'disk-restrictions-quota-recipients-notice';
	const QuotaRecipientsStep = ui_vue3.defineComponent({
		name: 'DiskRestrictionsSettingsQuotaRecipientsStep',
		components: {
			Alert: ui_system_alert_vue.Alert,
			Text2Xs: ui_system_typography_vue.Text2Xs,
			TextSm: ui_system_typography_vue.TextSm
		},
		props: {
			selection: {
				type: Object,
				required: true
			},
			departmentsAvailable: {
				type: Boolean,
				required: true
			},
			locked: {
				type: Boolean,
				default: false
			}
		},
		emits: ['pending'],
		setup() {
			return {
				AlertDesign: ui_system_alert.AlertDesign,
				inputId: INPUT_ID,
				countId: COUNT_ID,
				noticeId: NOTICE_ID,
				tagSelector: null,
				dialog: null
			};
		},
		data() {
			return {
				pendingKeys: [],
				notice: null,
				isSelectorReady: false,
				isUnmounted: false
			};
		},
		computed: {
			count() {
				return this.selection.count;
			},
			countText() {
				if (this.count === 0) {
					return phrase$2('DISK_RESTRICTIONS_SETTINGS_QUOTA_RECIPIENTS_EMPTY');
				}
				return main_core.Loc.getMessagePlural('DISK_RESTRICTIONS_SETTINGS_QUOTA_RECIPIENTS_COUNT', this.count, {
					'#COUNT#': formatInteger(this.count)
				}) ?? '';
			},
			isResolving() {
				return this.pendingKeys.length > 0;
			}
		},
		watch: {
			count(count) {
				ui_a11y.LiveAnnouncer.announce(main_core.Loc.getMessage('DISK_RESTRICTIONS_SETTINGS_QUOTA_RECIPIENTS_COUNT_ARIA', {
					'#COUNT#': formatInteger(count)
				}) ?? '');
			},
			isResolving(isResolving) {
				this.$emit('pending', isResolving);
			},
			locked(locked) {
				this.tagSelector?.setLocked(locked);
			}
		},
		mounted() {
			void this.buildSelector();
		},
		updated() {
			this.nameTextBox();
		},
		beforeUnmount() {
			this.isUnmounted = true;
			this.tagSelector?.unsubscribeAll();
			if (this.tagSelector !== null) {
				main_core.Dom.remove(this.tagSelector.getOuterContainer());
			}
			this.dialog?.destroy();
			this.tagSelector = null;
			this.dialog = null;
		},
		methods: {
			async buildSelector() {
				try {
					const {
						TagSelector
					} = await getRootRuntime().loadExtension(SELECTOR_EXTENSION);
					const container = this.$refs.tagSelectorContainer;
					if (this.isUnmounted || !main_core.Type.isElementNode(container)) {
						return;
					}
					const showDialog = () => {
						this.dialog?.show();
					};
					this.tagSelector = new TagSelector({
						multiple: true,
						showTextBox: true,
						showAddButton: false,
						textBoxAutoHide: false,
						placeholder: phrase$2(this.departmentsAvailable ? 'DISK_RESTRICTIONS_SETTINGS_QUOTA_RECIPIENTS_PLACEHOLDER' : 'DISK_RESTRICTIONS_SETTINGS_QUOTA_RECIPIENTS_PLACEHOLDER_USERS'),
						dialogOptions: this.dialogOptions(),
						events: {
							onContainerClick: showDialog,
							onEnter: showDialog
						}
					});
					this.dialog = this.tagSelector.getDialog();
					this.tagSelector.renderTo(container);
					this.tagSelector.setLocked(this.locked);
					this.isSelectorReady = true;
					this.nameTextBox();
				} catch {
					this.notice = phrase$2('DISK_RESTRICTIONS_SETTINGS_LOAD_ERROR');
				}
			},
			dialogOptions() {
				return {
					id: SELECTOR_ID,
					context: SELECTOR_CONTEXT,
					entities: [...quotaSelectorEntities(this.departmentsAvailable),
					{
						id: QUOTA_SNAPSHOT_ENTITY,
						options: {},
						dynamicLoad: false,
						dynamicSearch: false,
						searchable: false,
						fillRecentItems: false
					}],
					selectedItems: this.selection.chips.map(chip => toSeed(chip)),
					multiple: true,
					dropdownMode: false,
					hideOnSelect: false,
					enableSearch: true,
					showAvatars: true,
					events: {
						'Item:onSelect': event => {
							void this.handleSelect(event.getData().item);
						},
						'Item:onDeselect': event => {
							this.handleDeselect(event.getData().item);
						},
						onHide: () => {
							this.focus();
						}
					}
				};
			},
			async handleSelect(item) {
				const addressee = toQuotaAddressee(item);
				if (addressee === null || addressee.type === 'department-snapshot') {
					return;
				}
				const entity = {
					entityType: addressee.type === 'user' ? 'user' : 'department',
					entityId: addressee.id,
					includeNested: addressee.includeNested
				};
				const key = toRecipientKey(entity);
				this.notice = null;
				this.pendingKeys = [...this.pendingKeys, key];
				try {
					const resolution = await resolveQuotaRecipients([entity]);
					if (!this.isPending(key)) {
						return;
					}
					const group = resolution.groups.find(candidate => candidate.key === key);
					if (resolution.unavailable.includes(key) || group === undefined) {
						this.refuse(item, 'DISK_RESTRICTIONS_SETTINGS_QUOTA_RECIPIENTS_UNAVAILABLE');
						return;
					}
					this.selection.addChip({
						key,
						kind: entity.entityType,
						title: addressee.title,
						includeNested: entity.includeNested
					}, group.userIds);
				} catch {
					if (this.isPending(key)) {
						this.refuse(item, 'DISK_RESTRICTIONS_SETTINGS_QUOTA_RECIPIENTS_RESOLVE_ERROR');
					}
				} finally {
					this.pendingKeys = this.pendingKeys.filter(pending => pending !== key);
				}
			},
			handleDeselect(item) {
				const addressee = toQuotaAddressee(item);
				if (addressee === null) {
					return;
				}
				const key = toAddresseeKey(addressee);
				this.pendingKeys = this.pendingKeys.filter(pending => pending !== key);
				this.selection.removeChip(key);
			},
			isPending(key) {
				return !this.isUnmounted && this.pendingKeys.includes(key);
			},
			refuse(item, code) {
				item.deselect();
				this.notice = main_core.Loc.getMessage(code, {
					'#TITLE#': item.getTitle()
				}) ?? '';
			},
			focus() {
				this.tagSelector?.getTextBox()?.focus();
			},
			nameTextBox() {
				const textBox = this.tagSelector?.getTextBox() ?? null;
				main_core.Dom.attr(textBox, 'id', INPUT_ID);
				main_core.Dom.attr(textBox, 'aria-haspopup', 'dialog');
				main_core.Dom.attr(textBox, 'aria-describedby', this.notice === null ? COUNT_ID : `${NOTICE_ID} ${COUNT_ID}`);
			}
		},
		template: `
		<div class="disk-restrictions-settings-quota-recipients-step" data-testid="disk-restrictions-quota-recipients-step">
			<div class="disk-restrictions-settings-quota-recipients-step__field">
				<TextSm tag="label" class="disk-restrictions-settings-quota-recipients-step__label" :for="inputId">
					{{ loc('DISK_RESTRICTIONS_SETTINGS_QUOTA_RECIPIENTS_LABEL') }}
				</TextSm>
				<div ref="tagSelectorContainer" data-testid="disk-restrictions-quota-recipients-field"/>
				<Text2Xs
					v-if="notice !== null"
					:id="noticeId"
					class="disk-restrictions-settings-quota-recipients-step__notice"
					role="alert"
					data-testid="disk-restrictions-quota-recipients-notice"
				>
					{{ notice }}
				</Text2Xs>
				<Text2Xs
					:id="countId"
					class="disk-restrictions-settings-quota-recipients-step__count"
					data-testid="disk-restrictions-quota-recipients-count"
				>
					{{ countText }}
				</Text2Xs>
			</div>
			<Alert
				v-if="selection.hasOverlap"
				:design="AlertDesign.tintedWarning"
				data-testid="disk-restrictions-quota-recipients-overlap"
			>
				<TextSm>{{ loc('DISK_RESTRICTIONS_SETTINGS_QUOTA_RECIPIENTS_OVERLAP') }}</TextSm>
			</Alert>
		</div>
	`
	});
	function toAddresseeKey(addressee) {
		if (addressee === null) {
			return '';
		}
		if (addressee.type === 'department-snapshot') {
			return addressee.id;
		}
		return toRecipientKey({
			entityType: addressee.type === 'user' ? 'user' : 'department',
			entityId: addressee.id,
			includeNested: addressee.includeNested
		});
	}
	function toSeed(chip) {
		if (chip.kind === 'department-snapshot') {
			return {
				id: chip.key,
				entityId: QUOTA_SNAPSHOT_ENTITY,
				title: chip.title,
				customData: {
					includeNested: chip.includeNested
				}
			};
		}
		const entityId = Number(chip.key.split(':')[1]);
		const [selectorEntity, itemId] = toQuotaPreselected({
			type: chip.kind,
			id: entityId,
			includeNested: chip.includeNested,
			title: chip.title});
		return {
			id: itemId,
			entityId: selectorEntity,
			title: chip.title,
			customData: {}
		};
	}
	function phrase$2(code) {
		return main_core.Loc.getMessage(code) ?? '';
	}

	const SLIDER_ID = 'disk-restrictions-quota-wizard';
	const SLIDER_WIDTH = 640;
	const LAYOUT_EXTENSION = 'ui.sidepanel.layout';
	const RECIPIENTS_TITLE_ID = 'disk-restrictions-quota-wizard-recipients-title';
	const LIMIT_TITLE_ID = 'disk-restrictions-quota-wizard-limit-title';
	function openQuotaWizard(options) {
		const sliderDocument = getRootDocument();
		const content = main_core.Dom.create('div', {
			props: {
				className: 'disk-restrictions-settings-quota-wizard-host'
			}
		}, sliderDocument);
		const footer = main_core.Dom.create('div', {
			props: {
				className: 'disk-restrictions-settings-quota-wizard-footer'
			}
		}, sliderDocument);
		const title = phrase$1(options.mode === 'edit' ? 'DISK_RESTRICTIONS_SETTINGS_QUOTA_EDIT_TITLE' : 'DISK_RESTRICTIONS_SETTINGS_QUOTA_ADD_TITLE');
		let app = null;
		let wizard = null;
		let isBusy = false;
		main_sidepanel.SidePanel.Instance.open(SLIDER_ID, {
			width: SLIDER_WIDTH,
			cacheable: false,
			allowChangeHistory: false,
			contentCallback: slider => {
				const props = {
					mode: options.mode,
					rows: options.rows ?? [],
					departmentsAvailable: options.departmentsAvailable,
					footer,
					onApplied: outcome => {
						options.onApplied(outcome);
					},
					onClose: () => {
						slider.close();
					},
					onBusy: busy => {
						isBusy = busy;
					}
				};
				app = ui_vue3.BitrixVue.createApp(QuotaWizard, props);
				app.mixin(ui_vue3_mixins_locMixin.locMixin);
				wizard = app.mount(content);
				return getRootRuntime().loadExtension(LAYOUT_EXTENSION).then(extension => {
					const {
						Layout
					} = extension;
					return Layout.createContent({
						extensions: ['disk.restrictions-settings'],
						title,
						content: () => content,
						buttons: () => [footer],
						design: {
							section: false,
							alignButtonsLeft: true
						}
					});
				});
			},
			events: {
				onLoad: () => {
					wizard?.focusStep();
				},
				onClose: event => {
					if (isBusy) {
						event.denyAction();
					}
				},
				onDestroy: () => {
					app?.unmount();
					app = null;
					wizard = null;
				}
			}
		});
	}
	const QuotaWizard = ui_vue3.defineComponent({
		name: 'DiskRestrictionsSettingsQuotaWizard',
		components: {
			QuotaLimitStep,
			QuotaRecipientsStep,
			TextSm: ui_system_typography_vue.TextSm
		},
		props: {
			mode: {
				type: String,
				default: 'assign'
			},
			rows: {
				type: Array,
				default: () => []
			},
			departmentsAvailable: {
				type: Boolean,
				required: true
			},
			footer: {
				type: null,
				default: null
			},
			previewDelay: {
				type: Number,
				default: undefined
			}
		},
		emits: ['applied', 'close', 'busy'],
		data() {
			return {
				selection: new QuotaRecipientSelection(),
				isLoading: this.mode === 'edit' && this.rows.length > 0,
				isResolving: false,
				isApplying: false,
				hasFailures: false,
				wantsFocus: false
			};
		},
		computed: {
			initialLimitGb() {
				if (this.mode !== 'edit' || this.rows.length === 0) {
					return null;
				}
				const sizes = new Set(this.rows.map(row => row.quotaSize));
				if (sizes.size !== 1) {
					return null;
				}
				return Math.round(this.rows[0].quotaSize / BYTES_IN_GIGABYTE);
			},
			isEdit() {
				return this.mode === 'edit';
			},
			recipientsTitleId() {
				return RECIPIENTS_TITLE_ID;
			},
			limitTitleId() {
				return LIMIT_TITLE_ID;
			}
		},
		created() {
			if (this.isLoading) {
				void this.loadSelection();
			}
		},
		methods: {
			async loadSelection() {
				const userIds = this.rows.map(row => row.userId);
				let covered = [];
				if (userIds.length <= MAX_BATCH_SIZE) {
					try {
						covered = await describeQuotaSelection(userIds);
					} catch {
						covered = [];
					}
				}
				this.selection = QuotaRecipientSelection.fromRows(this.rows, covered);
				this.isLoading = false;
				if (this.wantsFocus) {
					await this.$nextTick();
					this.focusStep();
				}
			},
			handleBusy(isApplying) {
				this.isApplying = isApplying;
				this.$emit('busy', isApplying);
			},
			handleApplied(outcome) {
				this.hasFailures = outcome.failed.length > 0;
				this.$emit('applied', outcome);
				if (outcome.failed.length === 0) {
					this.reportAssigned(outcome.assigned.length);
					this.$emit('close');
				}
			},
			reportAssigned(count) {
				const title = phrase$1('DISK_RESTRICTIONS_SETTINGS_QUOTA_ASSIGNED_TITLE');
				ui_notification.Center.notify({
					content: main_core.Loc.getMessage('DISK_RESTRICTIONS_SETTINGS_QUOTA_ASSIGNED_TEXT', {
						'#COUNT#': formatInteger(count)
					}) ?? ''
				});
				ui_a11y.LiveAnnouncer.announce(title);
			},
			focusStep() {
				if (this.isLoading) {
					this.wantsFocus = true;
					return;
				}
				if (this.isEdit) {
					this.$refs.limit?.focusLimit?.();
					return;
				}
				this.$refs.recipients?.focus?.();
			}
		},
		template: `
		<div
			class="disk-restrictions-settings-quota-wizard"
			:aria-busy="isLoading ? 'true' : null"
			data-testid="disk-restrictions-quota-wizard"
		>
			<template v-if="!isLoading">
				<section
					v-if="!hasFailures"
					class="disk-restrictions-settings-quota-wizard__section"
					:aria-labelledby="recipientsTitleId"
					data-testid="disk-restrictions-quota-wizard-section-1"
				>
					<TextSm
						:id="recipientsTitleId"
						tag="h3"
						accent
						class="disk-restrictions-settings-quota-wizard__section-title"
					>
						<span class="disk-restrictions-settings-quota-wizard__section-number" aria-hidden="true">1</span>
						{{ loc('DISK_RESTRICTIONS_SETTINGS_QUOTA_WIZARD_STEP_RECIPIENTS') }}
					</TextSm>
					<QuotaRecipientsStep
						ref="recipients"
						:selection="selection"
						:departmentsAvailable="departmentsAvailable"
						:locked="isApplying"
						@pending="isResolving = $event"
					/>
				</section>
				<section
					class="disk-restrictions-settings-quota-wizard__section"
					:aria-labelledby="hasFailures ? null : limitTitleId"
					data-testid="disk-restrictions-quota-wizard-section-2"
				>
					<TextSm
						v-if="!hasFailures"
						:id="limitTitleId"
						tag="h3"
						accent
						class="disk-restrictions-settings-quota-wizard__section-title"
					>
						<span class="disk-restrictions-settings-quota-wizard__section-number" aria-hidden="true">2</span>
						{{ loc('DISK_RESTRICTIONS_SETTINGS_QUOTA_WIZARD_STEP_LIMIT') }}
					</TextSm>
					<QuotaLimitStep
						ref="limit"
						:selection="selection"
						:initialLimitGb="initialLimitGb"
						:replaceImplied="isEdit"
						:recipientsPending="isResolving"
						:footer="footer"
						:previewDelay="previewDelay"
						@applied="handleApplied"
						@close="$emit('close')"
						@busy="handleBusy"
					/>
				</section>
			</template>
		</div>
	`
	});
	function phrase$1(code) {
		return main_core.Loc.getMessage(code) ?? '';
	}

	const GRID_PAGE_SIZE = 50;
	const ADD_BUTTON_TESTID = 'disk-restrictions-quota-add-btn';
	const ADD_BUTTON_CLASS = 'disk-restrictions-settings-quota-section__add';
	const REMOVE_CONFIRM_BOX_TESTID = 'disk-restrictions-quota-remove-confirm-box';
	const FILTER_APPLY_EVENT = 'BX.Main.Filter:apply';
	const ROW_ACTION_EVENT = 'BX.Disk.RestrictionsSettings:quotaRowAction';
	const FILTER_RESET_SELECTOR = '[data-role="disk-quota-filter-reset"]';
	const PROFILE_LINK_SELECTOR = '[data-quota-profile-link]';
	const SORT_ANNOUNCE = Object.freeze({
		QUOTA: Object.freeze({
			asc: 'DISK_RESTRICTIONS_SETTINGS_QUOTA_SORT_ASC_ANNOUNCE_LIMIT',
			desc: 'DISK_RESTRICTIONS_SETTINGS_QUOTA_SORT_DESC_ANNOUNCE_LIMIT'
		}),
		USED: Object.freeze({
			asc: 'DISK_RESTRICTIONS_SETTINGS_QUOTA_SORT_ASC_ANNOUNCE_USED',
			desc: 'DISK_RESTRICTIONS_SETTINGS_QUOTA_SORT_DESC_ANNOUNCE_USED'
		}),
		USAGE: Object.freeze({
			asc: 'DISK_RESTRICTIONS_SETTINGS_QUOTA_SORT_ASC_ANNOUNCE_FILL',
			desc: 'DISK_RESTRICTIONS_SETTINGS_QUOTA_SORT_DESC_ANNOUNCE_FILL'
		})
	});
	const QuotaSection = ui_vue3.defineComponent({
		name: 'DiskRestrictionsSettingsQuotaSection',
		components: {
			Alert: ui_system_alert_vue.Alert,
			HeadlineLg: ui_system_typography_vue.HeadlineLg,
			QuotaBulkBar,
			QuotaRemovalDialog,
			Text2Xs: ui_system_typography_vue.Text2Xs,
			TextXs: ui_system_typography_vue.TextXs,
			UiButton: ui_vue3_components_button.Button
		},
		props: {
			filter: {
				type: Object,
				default: null
			},
			grid: {
				type: Object,
				default: null
			},
			isOpen: {
				type: Boolean,
				default: true
			}
		},
		setup(props) {
			return {
				AirButtonStyle: ui_vue3_components_button.AirButtonStyle,
				AlertDesign: ui_system_alert.AlertDesign,
				ButtonIcon: ui_vue3_components_button.ButtonIcon,
				ButtonSize: ui_vue3_components_button.ButtonSize,
				addButtonTestId: ADD_BUTTON_TESTID,
				addButtonClass: ADD_BUTTON_CLASS,
				confirmation: new ConfirmDialog(),
				filterHome: {
					node: null,
					parent: null,
					next: null
				},
				gridHome: {
					node: null,
					parent: null,
					next: null
				},
				quotaGrid: props.grid === null ? null : new QuotaGrid(props.grid.id)
			};
		},
		data() {
			return {
				list: new QuotaList(),
				selectedIds: [],
				pendingFilterAnnounce: false,
				lastAnnouncedPage: 1,
				isRemoving: false,
				removalError: null,
				removalOutcome: null,
				removalOpener: null,
				canRetryRemoval: true
			};
		},
		computed: {
			markedRows() {
				return this.list.items.filter(row => this.selectedIds.includes(row.userId));
			},
			markedEmployees() {
				return this.markedRows.map(row => toEmployee(row));
			},
			departmentsAvailable() {
				return this.filter?.departmentsAvailable === true;
			},
			recalcHint() {
				const count = this.list.calculatingCount();
				return main_core.Loc.getMessagePlural('DISK_RESTRICTIONS_SETTINGS_QUOTA_RECALC_HINT', count, {
					'#COUNT#': formatInteger(count)
				}) ?? '';
			}
		},
		watch: {
			isOpen(isOpen) {
				if (!isOpen) {
					this.handleRemovalClose();
					this.confirmation.destroy();
				}
			}
		},
		mounted() {
			this.mountFilter();
			this.mountGrid();
			main_core_events.EventEmitter.subscribe(FILTER_APPLY_EVENT, this.handleFilterApply);
			main_core_events.EventEmitter.subscribe(ROW_ACTION_EVENT, this.handleRowAction);
			this.quotaGrid?.attach({
				onReady: this.handleGridReady,
				onUpdated: this.handleGridUpdated,
				onSelectionChange: this.handleGridSelectionChange,
				onSort: this.handleGridSort
			});
		},
		beforeUnmount() {
			this.quotaGrid?.detach();
			main_core_events.EventEmitter.unsubscribe(FILTER_APPLY_EVENT, this.handleFilterApply);
			main_core_events.EventEmitter.unsubscribe(ROW_ACTION_EVENT, this.handleRowAction);
			this.unmountGrid();
			this.unmountFilter();
			this.confirmation.destroy();
		},
		methods: {
			syncFromGrid() {
				if (this.quotaGrid === null) {
					return;
				}
				this.list.applyGridPage(this.quotaGrid.rows(), this.quotaGrid.total());
				this.selectedIds = this.quotaGrid.selectedIds();
				this.removalError = null;
			},
			handleGridReady() {
				this.syncFromGrid();
				this.lastAnnouncedPage = this.quotaGrid?.currentPage() ?? this.lastAnnouncedPage;
			},
			handleGridUpdated() {
				this.syncFromGrid();
				const page = this.quotaGrid?.currentPage() ?? this.lastAnnouncedPage;
				const isPageChanged = page !== this.lastAnnouncedPage;
				this.lastAnnouncedPage = page;
				if (this.pendingFilterAnnounce) {
					this.pendingFilterAnnounce = false;
					ui_a11y.LiveAnnouncer.announce(this.foundText());
					void this.$nextTick(() => {
						returnFocusIfLost(this.addButton());
					});
					return;
				}
				if (isPageChanged && this.list.total > 0) {
					ui_a11y.LiveAnnouncer.announce(this.pageText(page));
					void this.$nextTick(() => {
						returnFocusIfLost(this.quotaGrid?.paginationLink() ?? this.addButton());
					});
				}
			},
			handleGridSelectionChange() {
				this.selectedIds = this.quotaGrid?.selectedIds() ?? [];
			},
			handleGridSort(columnId, order) {
				this.lastAnnouncedPage = this.quotaGrid?.currentPage() ?? this.lastAnnouncedPage;
				const phrase = SORT_ANNOUNCE[columnId]?.[order];
				if (phrase === undefined) {
					return;
				}
				ui_a11y.LiveAnnouncer.announce(main_core.Loc.getMessage(phrase) ?? '');
			},
			handleRowAction(event) {
				const {
					action,
					userId
				} = event.getData();
				const rowAction = {
					userId,
					opener: this.quotaGrid?.actionsButton(userId) ?? null
				};
				if (action === 'edit') {
					this.handleEditRow(rowAction);
				} else if (action === 'remove') {
					void this.handleRemoveRow(rowAction);
				}
			},
			handleGridClick(event) {
				const target = event.target;
				if (!main_core.Type.isElementNode(target)) {
					return;
				}
				if (target.closest(FILTER_RESET_SELECTOR) !== null) {
					this.handleFilterReset();
					return;
				}
				const link = target.closest(PROFILE_LINK_SELECTOR);
				if (link !== null) {
					this.handleProfileClick(event, link);
				}
			},
			handleProfileClick(event, link) {
				const isForAnotherWindow = event.ctrlKey || event.metaKey || event.shiftKey || event.altKey;
				if (event.defaultPrevented || event.button !== 0 || isForAnotherWindow) {
					return;
				}
				event.preventDefault();
				main_sidepanel.SidePanel.Instance.open(link.getAttribute('href') ?? '');
			},
			mountFilter() {
				const node = this.filter === null ? null : document.getElementById(this.filter.containerId);
				this.filterHome = takeNode(node, this.$refs.filterSlot);
			},
			unmountFilter() {
				putNodeBack(this.filterHome);
			},
			mountGrid() {
				const node = this.grid === null ? null : document.getElementById(this.grid.hostId);
				this.gridHome = takeNode(node, this.$refs.gridSlot);
			},
			unmountGrid() {
				putNodeBack(this.gridHome);
			},
			handleFilterApply(event) {
				const data = event.getData();
				const filterId = main_core.Type.isArray(data) ? data[0] : null;
				if (this.filter === null || filterId !== this.filter.id) {
					return;
				}
				this.pendingFilterAnnounce = true;
			},
			handleFilterReset() {
				if (this.filter !== null) {
					findFilter(this.filter.id)?.resetFilter();
				}
			},
			handleAssign() {
				this.openWizard('assign', []);
			},
			handleEditRow(action) {
				const row = this.list.items.find(item => item.userId === action.userId);
				if (row === undefined) {
					return;
				}
				this.openWizard('edit', [row], row.userId);
			},
			handleEditSelected() {
				const rows = this.markedRows;
				if (rows.length === 0) {
					return;
				}
				this.openWizard('edit', rows);
			},
			openWizard(mode, rows, focusUserId = null) {
				openQuotaWizard({
					mode,
					rows: [...rows],
					departmentsAvailable: this.departmentsAvailable,
					onApplied: outcome => {
						void this.handleWizardApplied(outcome, focusUserId);
					}
				});
			},
			async handleWizardApplied(outcome, focusUserId) {
				if (outcome.assigned.length === 0) {
					return;
				}
				await this.quotaGrid?.reload();
				await this.$nextTick();
				const rowButton = focusUserId === null ? null : this.onScreen(this.quotaGrid?.actionsButton(focusUserId) ?? null);
				returnFocusIfLost(rowButton ?? this.addButton());
			},
			addButton() {
				const toolbar = this.$refs.toolbar;
				return main_core.Type.isElementNode(toolbar) ? toolbar.querySelector(`.${ADD_BUTTON_CLASS}`) : null;
			},
			onScreen(node) {
				return node !== null && document.contains(node) ? node : null;
			},
			async handleRemoveSelected(opener) {
				const employees = this.markedEmployees;
				if (this.isRemoving || employees.length === 0) {
					return;
				}
				const isConfirmed = await this.askRemoval({
					title: main_core.Loc.getMessage('DISK_RESTRICTIONS_SETTINGS_QUOTA_REMOVE_CONFIRM_TITLE') ?? '',
					message: main_core.Loc.getMessage('DISK_RESTRICTIONS_SETTINGS_QUOTA_REMOVE_CONFIRM_TEXT', {
						'#COUNT#': formatInteger(employees.length)
					}) ?? '',
					focusBack: isAccepted => {
						return isAccepted ? this.addButton() : null;
					}
				});
				if (!isConfirmed) {
					return;
				}
				await this.applyRemoval(() => removeQuotaBatch(employees), opener);
			},
			async handleRemoveRow(action) {
				const row = this.list.items.find(item => item.userId === action.userId);
				if (this.isRemoving || row === undefined) {
					return;
				}
				const employee = toEmployee(row);
				const isConfirmed = await this.askRemoval({
					title: main_core.Loc.getMessage('DISK_RESTRICTIONS_SETTINGS_QUOTA_REMOVE_ROW_CONFIRM_TITLE') ?? '',
					message: main_core.Loc.getMessage('DISK_RESTRICTIONS_SETTINGS_QUOTA_REMOVE_ROW_CONFIRM_TEXT', {
						'#NAME#': employee.userName
					}) ?? '',
					focusBack: isAccepted => {
						if (isAccepted) {
							return this.addButton();
						}
						return this.onScreen(action.opener) ?? this.addButton();
					}
				});
				if (!isConfirmed) {
					return;
				}
				await this.applyRemoval(() => removeQuota(employee), action.opener);
			},
			askRemoval(question) {
				return this.confirmation.ask({
					...question,
					box: REMOVE_CONFIRM_BOX_TESTID,
					confirm: {
						text: main_core.Loc.getMessage('DISK_RESTRICTIONS_SETTINGS_QUOTA_REMOVE_CONFIRM_OK') ?? '',
						testId: 'disk-restrictions-quota-remove-confirm-btn'
					},
					cancel: {
						text: main_core.Loc.getMessage('DISK_RESTRICTIONS_SETTINGS_QUOTA_REMOVE_CONFIRM_CANCEL') ?? '',
						testId: 'disk-restrictions-quota-remove-cancel-btn'
					}
				});
			},
			async applyRemoval(removal, opener) {
				this.isRemoving = true;
				this.removalError = null;
				this.removalOpener = opener;
				this.canRetryRemoval = true;
				const [errorMessage, outcome] = await removal();
				this.isRemoving = false;
				if (outcome === null) {
					this.removalError = errorMessage;
					return;
				}
				await this.finishRemoval(outcome);
			},
			async finishRemoval(outcome) {
				const opener = this.removalOpener;
				const reloaded = this.quotaGrid?.reload() ?? Promise.resolve();
				this.showOutcome(outcome);
				if (outcome.failed.length > 0) {
					return;
				}
				await reloaded;
				await this.$nextTick();
				(this.onScreen(opener) ?? this.addButton())?.focus();
			},
			showOutcome(outcome) {
				if (outcome.failed.length === 0) {
					this.closeRemoval();
					this.reportRemoved(outcome.removed.length);
					return;
				}
				this.removalOutcome = outcome;
			},
			async handleRemovalRetried(outcome) {
				this.canRetryRemoval = !isSameRefusal(this.removalOutcome, outcome);
				this.removalOutcome = outcome;
				await this.finishRemoval(outcome);
			},
			handleRemovalClose() {
				if (this.removalOutcome === null) {
					return;
				}
				const opener = this.removalOpener;
				this.closeRemoval();
				void this.$nextTick(() => {
					(this.onScreen(opener) ?? this.addButton())?.focus();
				});
			},
			closeRemoval() {
				this.removalOutcome = null;
				this.removalOpener = null;
			},
			reportRemoved(count) {
				const [title, text] = count === 1 ? ['DISK_RESTRICTIONS_SETTINGS_QUOTA_REMOVED_ONE_TITLE', 'DISK_RESTRICTIONS_SETTINGS_QUOTA_REMOVED_ONE_TEXT'] : ['DISK_RESTRICTIONS_SETTINGS_QUOTA_REMOVED_TITLE', 'DISK_RESTRICTIONS_SETTINGS_QUOTA_REMOVED_TEXT'];
				ui_notification.Center.notify({
					content: this.removedContent(title, text)
				});
				ui_a11y.LiveAnnouncer.announce(main_core.Loc.getMessage(title) ?? '');
			},
			removedContent(titleCode, textCode) {
				return main_core.Dom.create('div', {
					props: {
						className: 'disk-restrictions-settings-quota-section__removed'
					},
					attrs: {
						'data-testid': 'disk-restrictions-quota-removed-toast'
					},
					children: [ui_system_typography.Text.render(main_core.Loc.getMessage(titleCode) ?? '', {
						size: 'md'
					}), ui_system_typography.Text.render(main_core.Loc.getMessage(textCode) ?? '', {
						size: 'xs',
						className: 'disk-restrictions-settings-quota-section__removed-text'
					})]
				});
			},
			foundText() {
				if (this.list.total === 0) {
					return main_core.Loc.getMessage('DISK_RESTRICTIONS_SETTINGS_QUOTA_SEARCH_NOTHING_ANNOUNCE') ?? '';
				}
				return main_core.Loc.getMessage('DISK_RESTRICTIONS_SETTINGS_QUOTA_SEARCH_FOUND_ANNOUNCE', {
					'#COUNT#': formatInteger(this.list.total)
				}) ?? '';
			},
			pageText(page) {
				return main_core.Loc.getMessage('DISK_RESTRICTIONS_SETTINGS_QUOTA_PAGE_ANNOUNCE', {
					'#PAGE#': formatInteger(page),
					'#COUNT#': formatInteger(Math.ceil(this.list.total / GRID_PAGE_SIZE))
				}) ?? '';
			}
		},
		template: `
		<div
			class="disk-restrictions-settings-quota-section"
			data-testid="disk-restrictions-quota-section-box"
		>
			<div
				class="disk-restrictions-settings-quota-section__head"
				data-testid="disk-restrictions-quota-head-box"
			>
				<HeadlineLg tag="h1" data-testid="disk-restrictions-quota-title">
					{{ loc('DISK_RESTRICTIONS_SETTINGS_QUOTA_TITLE') }}
				</HeadlineLg>
				<TextXs
					class="disk-restrictions-settings-quota-section__subtitle"
					data-testid="disk-restrictions-quota-subtitle"
				>
					{{ loc('DISK_RESTRICTIONS_SETTINGS_QUOTA_SUBTITLE') }}
				</TextXs>
			</div>
			<div
				ref="toolbar"
				class="disk-restrictions-settings-quota-section__toolbar"
				data-testid="disk-restrictions-quota-toolbar-box"
			>
				<div
					ref="filterSlot"
					class="disk-restrictions-settings-quota-section__filter"
					data-testid="disk-restrictions-quota-filter"
				></div>
				<UiButton
					:class="addButtonClass"
					:text="loc('DISK_RESTRICTIONS_SETTINGS_QUOTA_ADD')"
					:style="AirButtonStyle.FILLED"
					:size="ButtonSize.MEDIUM"
					:leftIcon="ButtonIcon.ADD_M"
					:dataset="{ testid: addButtonTestId }"
					@click="handleAssign"
				/>
			</div>
			<QuotaBulkBar
				v-if="selectedIds.length > 0"
				:count="selectedIds.length"
				:isRemoving="isRemoving"
				@editLimit="handleEditSelected"
				@removeLimit="handleRemoveSelected"
			/>
			<Alert
				v-if="removalError !== null"
				:design="AlertDesign.tintedAlert"
				role="alert"
				data-testid="disk-restrictions-quota-remove-error"
			>
				{{ removalError }}
			</Alert>
			<QuotaRemovalDialog
				v-if="removalOutcome !== null"
				:outcome="removalOutcome"
				:canRetry="canRetryRemoval"
				@update:outcome="handleRemovalRetried"
				@close="handleRemovalClose"
			/>
			<div
				ref="gridSlot"
				data-testid="disk-restrictions-quota-grid"
				@click="handleGridClick"
			></div>
			<Text2Xs
				v-if="list.calculatingCount() > 0"
				class="disk-restrictions-settings-quota-section__recalc"
				data-testid="disk-restrictions-quota-recalc-hint"
			>
				{{ recalcHint }}
			</Text2Xs>
		</div>
	`
	});
	function findFilter(id) {
		const manager = globalThis.BX?.Main?.filterManager;
		return manager?.getById(id) ?? null;
	}
	function takeNode(node, slot) {
		if (!main_core.Type.isElementNode(slot) || node === null) {
			return {
				node: null,
				parent: null,
				next: null
			};
		}
		const home = {
			node,
			parent: node.parentElement,
			next: main_core.Type.isElementNode(node.nextElementSibling) ? node.nextElementSibling : null
		};
		main_core.Dom.append(node, slot);
		main_core.Dom.attr(node, 'hidden', null);
		return home;
	}
	function putNodeBack(home) {
		const {
			node,
			parent,
			next
		} = home;
		if (node === null) {
			return;
		}
		node.hidden = true;
		if (next !== null && next.parentElement === parent && document.contains(next)) {
			main_core.Dom.insertBefore(node, next);
		} else if (parent !== null && document.contains(parent)) {
			main_core.Dom.append(node, parent);
		}
	}
	function toEmployee(row) {
		return {
			userId: row.userId,
			userName: row.userName,
			userPosition: row.userPosition,
			userAvatar: row.userAvatar
		};
	}
	function isSameRefusal(before, after) {
		if (before === null || after.removed.length > 0 || before.failed.length !== after.failed.length) {
			return false;
		}
		return after.failed.every((failure, index) => {
			return failure.userId === before.failed[index].userId && failure.message === before.failed[index].message;
		});
	}

	const SECTION_RAIL_KEYS = Object.freeze({
		formats: 'DISK_RESTRICTIONS_SETTINGS_FORMATS_TITLE',
		quota: 'DISK_RESTRICTIONS_SETTINGS_RAIL_QUOTA'
	});
	const TITLE_ID = 'disk-restrictions-settings-rail-title';
	const SectionRail = ui_vue3.defineComponent({
		name: 'DiskRestrictionsSettingsSectionRail',
		components: {
			HeadlineSm: ui_system_typography_vue.HeadlineSm,
			TextSm: ui_system_typography_vue.TextSm
		},
		compilerOptions: {
			isCustomElement: tag => tag === 'visually-hidden'
		},
		props: {
			sections: {
				type: Object,
				required: true
			},
			showTitle: {
				type: Boolean,
				default: true
			}
		},
		setup() {
			return {
				titleId: TITLE_ID
			};
		},
		computed: {
			title() {
				return main_core.Loc.getMessage('DISK_RESTRICTIONS_SETTINGS_RAIL_TITLE') ?? '';
			}
		},
		methods: {
			sectionName(sectionId) {
				return main_core.Loc.getMessage(SECTION_RAIL_KEYS[sectionId]) ?? '';
			},
			focusSection() {
				const panel = this.$el?.nextElementSibling;
				if (!(panel instanceof HTMLElement)) {
					return;
				}
				if (!panel.hasAttribute('tabindex')) {
					panel.setAttribute('tabindex', '-1');
				}
				panel.focus();
			},
			async handleSelect(sectionId) {
				if (sectionId === this.sections.current) {
					return;
				}
				this.sections.select(sectionId);
				await this.$nextTick();
				this.focusSection();
				ui_a11y.LiveAnnouncer.announce(main_core.Loc.getMessage('DISK_RESTRICTIONS_SETTINGS_RAIL_OPENED_ANNOUNCE', {
					'#SECTION#': this.sectionName(sectionId)
				}) ?? '');
			}
		},
		template: `
		<nav
			class="disk-restrictions-settings-section-rail"
			:aria-labelledby="titleId"
			data-testid="disk-restrictions-rail-box"
		>
			<HeadlineSm
				v-if="showTitle"
				:id="titleId"
				class="disk-restrictions-settings-section-rail__title"
				data-testid="disk-restrictions-rail-title"
			>
				{{ title }}
			</HeadlineSm>
			<visually-hidden v-else :id="titleId" data-testid="disk-restrictions-rail-title">
				{{ title }}
			</visually-hidden>
			<TextSm
				v-for="sectionId in sections.available"
				:key="sectionId"
				tag="button"
				type="button"
				class="disk-restrictions-settings-section-rail__item"
				:class="{ '--selected': sectionId === sections.current }"
				:aria-current="sectionId === sections.current ? 'true' : null"
				:data-testid="'disk-restrictions-rail-item-' + sectionId"
				@click="handleSelect(sectionId)"
			>
				{{ sectionName(sectionId) }}
			</TextSm>
		</nav>
	`
	});

	function mapSnapshotToModel(dto) {
		return {
			version: dto.version,
			extensions: [...dto.extensions],
			presets: [...dto.presets],
			blockNoExtension: dto.blockNoExtension === true,
			savedAt: dto.savedAt
		};
	}
	function mapDepartmentsAvailableToModel(dto) {
		return dto === true;
	}
	function mapTeamsAvailableToModel(dto) {
		return dto === true;
	}
	function mapRulesLimitToModel(dto) {
		return main_core.Type.isInteger(dto) && dto > 0 ? dto : 0;
	}
	function mapPresetMapToModel(dto) {
		return dto.map(preset => ({
			id: preset.id,
			title: preset.title,
			extensions: [...preset.extensions]
		}));
	}
	function mapDraftToDto(draft) {
		return {
			extensions: [...draft.extensions],
			presets: [...draft.presets],
			blockNoExtension: draft.blockNoExtension
		};
	}
	function mapRejectionToModel(dto) {
		return {
			extensions: [...(dto.extensions ?? [])],
			presets: [...(dto.presets ?? [])]
		};
	}

	const GET_FORMAT_POLICY_ACTION = 'disk.api.restrictions.getFormatPolicy';
	const SAVE_FORMAT_POLICY_ACTION = 'disk.api.restrictions.saveFormatPolicy';
	const TRANSPORT_ERROR_CODE = 'transport';
	class RestrictionsRequestError extends Error {
		code;
		rejection;
		constructor(code, message = '', rejection = {
			extensions: [],
			presets: []
		}) {
			super(message);
			this.code = code;
			this.rejection = rejection;
			this.name = 'RestrictionsRequestError';
		}
	}
	function toRequestError(failure) {
		const errors = main_core.Type.isPlainObject(failure) ? failure.errors : null;
		if (main_core.Type.isArray(errors) && errors.length > 0) {
			const error = errors[0];
			if (main_core.Type.isStringFilled(error.code)) {
				return new RestrictionsRequestError(error.code, main_core.Type.isStringFilled(error.message) ? error.message : '', mapRejectionToModel(main_core.Type.isPlainObject(error.customData) ? error.customData : {}));
			}
		}
		return new RestrictionsRequestError(TRANSPORT_ERROR_CODE);
	}
	function assertSuccess(response) {
		if (!main_core.Type.isPlainObject(response) || response.status !== 'success' || !main_core.Type.isPlainObject(response.data)) {
			throw new RestrictionsRequestError(TRANSPORT_ERROR_CODE);
		}
		return response.data;
	}
	async function getFormatPolicy() {
		const response = await main_core.ajax.runAction(GET_FORMAT_POLICY_ACTION, {
			method: 'GET'
		}).catch(failure => {
			throw toRequestError(failure);
		});
		const answer = assertSuccess(response);
		return {
			policy: mapSnapshotToModel(answer.policy),
			presetMap: mapPresetMapToModel(answer.presetMap),
			departmentsAvailable: mapDepartmentsAvailableToModel(answer.departmentsAvailable),
			teamsAvailable: mapTeamsAvailableToModel(answer.teamsAvailable),
			rulesLimit: mapRulesLimitToModel(answer.rulesLimit)
		};
	}
	async function saveFormatPolicy$1(draft) {
		const response = await main_core.ajax.runAction(SAVE_FORMAT_POLICY_ACTION, {
			data: mapDraftToDto(draft)
		}).catch(failure => {
			throw toRequestError(failure);
		});
		return mapSnapshotToModel(assertSuccess(response).policy);
	}

	async function loadFormatPolicy() {
		try {
			return [null, await getFormatPolicy()];
		} catch (error) {
			return [resolveErrorMessage(error), null];
		}
	}
	function resolveErrorMessage(error) {
		if (error instanceof RestrictionsRequestError && error.message !== '') {
			return error.message;
		}
		return main_core.Loc.getMessage('DISK_RESTRICTIONS_SETTINGS_LOAD_ERROR') ?? '';
	}

	async function saveFormatPolicy(draft) {
		try {
			return [null, await saveFormatPolicy$1(draft)];
		} catch (error) {
			return [resolveFailure(error), null];
		}
	}
	function resolveFailure(error) {
		if (!(error instanceof RestrictionsRequestError)) {
			return {
				message: localMessage(),
				rejectedExtensions: [],
				rejectedPresets: []
			};
		}
		const rejection = error.rejection;
		return {
			message: error.message === '' ? localMessage() : error.message,
			rejectedExtensions: [...rejection.extensions],
			rejectedPresets: [...rejection.presets]
		};
	}
	function localMessage() {
		return main_core.Loc.getMessage('DISK_RESTRICTIONS_SETTINGS_SAVE_ERROR') ?? '';
	}

	const SLIDER_CLOSE_EVENT = 'SidePanel.Slider:onClose';
	class UnsavedChangesGuard {
		#hasUnsavedChanges;
		#texts;
		#isConfirmed = false;
		#dialog = null;
		constructor(options) {
			this.#hasUnsavedChanges = options.hasUnsavedChanges;
			this.#texts = options.texts;
			main_core_events.EventEmitter.subscribe(SLIDER_CLOSE_EVENT, this.#handleSliderClose);
		}
		destroy() {
			main_core_events.EventEmitter.unsubscribe(SLIDER_CLOSE_EVENT, this.#handleSliderClose);
			this.#dialog?.hide();
			this.#dialog = null;
		}
		#handleSliderClose = event => {
			const [sliderEvent] = event.getData() ?? [];
			if (this.#getOwnSlider() !== sliderEvent?.getSlider()) {
				return;
			}
			if (this.#isConfirmed || !this.#hasUnsavedChanges()) {
				return;
			}
			sliderEvent.denyAction();
			this.#ask();
		};
		#ask() {
			if (this.#dialog !== null) {
				return;
			}
			const dialog = new ui_system_dialog.Dialog({
				title: this.#texts.title,
				content: ui_system_typography.Text.render(this.#texts.message, {
					size: 'md'
				}),
				hasOverlay: true,
				closeByClickOutside: false,
				centerButtons: [new ui_buttons.Button({
					text: this.#texts.confirm,
					useAirDesign: true,
					style: ui_buttons.AirButtonStyle.FILLED,
					collapsedIcon: ui_buttons.ButtonIcon.CHECK,
					onclick: () => {
						this.#confirm();
						return {};
					}
				}), new ui_buttons.Button({
					text: this.#texts.cancel,
					useAirDesign: true,
					style: ui_buttons.AirButtonStyle.OUTLINE,
					collapsedIcon: ui_buttons.ButtonIcon.CANCEL,
					onclick: () => {
						dialog.hide();
						return {};
					}
				})]
			});
			dialog.subscribe('onHide', () => {
				this.#dialog = null;
			});
			this.#dialog = dialog;
			dialog.show();
		}
		#confirm() {
			this.#isConfirmed = true;
			this.#dialog?.hide();
			setTimeout(() => {
				this.#getOwnSlider()?.close();
			});
		}
		#getOwnSlider() {
			return main_sidepanel.SidePanel.Instance?.getSliderByWindow(window) ?? null;
		}
	}

	const KNOWN_SECTIONS = new Set(['formats', 'quota']);
	class Sections {
		available;
		current;
		constructor(rawSections, rawInitialSection = null) {
			this.available = rawSections.filter(section => KNOWN_SECTIONS.has(section));
			const requested = this.available.find(sectionId => sectionId === rawInitialSection);
			this.current = requested ?? this.available[0] ?? null;
		}
		select(sectionId) {
			if (!this.available.includes(sectionId)) {
				return;
			}
			this.current = sectionId;
		}
	}

	const HINT_ID = 'disk-restrictions-settings-formats-hint';
	const NO_EXTENSION_ID = 'disk-restrictions-settings-formats-global-no-extension';
	const FIRST_RULES_PAGE = 1;
	const App = ui_vue3.defineComponent({
		name: 'DiskRestrictionsSettingsApp',
		components: {
			Alert: ui_system_alert_vue.Alert,
			BLine: ui_system_skeleton_vue.BLine,
			Checkbox: ui_system_checkbox_vue.Checkbox,
			FormatChips,
			FormatInput,
			FormatRulesSection,
			HeadlineLg: ui_system_typography_vue.HeadlineLg,
			HeadlineXs: ui_system_typography_vue.HeadlineXs,
			Label: ui_system_label_vue.Label,
			QuotaSection,
			SectionRail,
			Text2Xs: ui_system_typography_vue.Text2Xs,
			TextXs: ui_system_typography_vue.TextXs,
			UiButton: ui_vue3_components_button.Button
		},
		compilerOptions: {
			isCustomElement: tag => tag === 'visually-hidden'
		},
		props: {
			availableSections: {
				type: Array,
				default: () => []
			},
			initialSection: {
				type: String,
				default: null
			},
			quotaFilter: {
				type: Object,
				default: null
			},
			quotaGrid: {
				type: Object,
				default: null
			},
			showRailTitle: {
				type: Boolean,
				default: true
			}
		},
		setup() {
			return {
				AirButtonStyle: ui_vue3_components_button.AirButtonStyle,
				AlertDesign: ui_system_alert.AlertDesign,
				ButtonSize: ui_vue3_components_button.ButtonSize,
				CheckboxSize: ui_system_checkbox_vue.CheckboxSize,
				LabelSize: ui_system_label.LabelSize,
				LabelStyle: ui_system_label.LabelStyle,
				hintId: HINT_ID,
				noExtensionId: NO_EXTENSION_ID
			};
		},
		data() {
			return {
				sections: new Sections(this.availableSections, this.initialSection),
				policy: new FormatPolicy(),
				departmentsAvailable: false,
				teamsAvailable: false,
				rulesLimit: 0,
				errorMessage: null,
				saveFailure: null,
				isSaving: false,
				isPolicyRequested: false,
				rulesPrefetch: null,
				hasUnsavedRule: false,
				guard: null
			};
		},
		computed: {
			isFormatsOpen() {
				return this.sections.current === 'formats';
			},
			isQuotaOpen() {
				return this.sections.current === 'quota';
			},
			isLoading() {
				return this.policy.snapshot === null && this.errorMessage === null;
			},
			forbiddenCount() {
				return String(this.policy.extensions.length);
			},
			forbiddenCountText() {
				return main_core.Loc.getMessage('DISK_RESTRICTIONS_SETTINGS_FORMATS_COUNT_ARIA', {
					'#COUNT#': this.forbiddenCount
				}) ?? '';
			},
			globalSummary() {
				const count = this.policy.extensions.length;
				const blocksNoExtension = this.policy.blockNoExtension;
				if (count === 0) {
					return phrase(blocksNoExtension ? 'DISK_RESTRICTIONS_SETTINGS_FORMATS_SUMMARY_NO_EXTENSION' : 'DISK_RESTRICTIONS_SETTINGS_FORMATS_SUMMARY_EMPTY');
				}
				const code = blocksNoExtension ? 'DISK_RESTRICTIONS_SETTINGS_FORMATS_SUMMARY_EXTENSIONS_AND_NO_EXTENSION' : 'DISK_RESTRICTIONS_SETTINGS_FORMATS_SUMMARY_EXTENSIONS';
				return main_core.Loc.getMessage(code, {
					'#COUNT#': String(count)
				}) ?? '';
			},
			hasUnsavedChanges() {
				return this.policy.isDirty();
			},
			hasUnsavedEdits() {
				return this.hasUnsavedChanges || this.hasUnsavedRule;
			},
			isSaveDisabled() {
				return this.isSaving || !this.hasUnsavedChanges;
			},
			saveFailureText() {
				if (this.saveFailure === null) {
					return '';
				}
				const rejectedItems = [...this.saveFailure.rejectedExtensions,
				...this.saveFailure.rejectedPresets.map(id => this.presetTitle(id))];
				if (rejectedItems.length === 0) {
					return this.saveFailure.message;
				}
				return main_core.Loc.getMessage('DISK_RESTRICTIONS_SETTINGS_SAVE_REJECTED', {
					'#MESSAGE#': this.saveFailure.message,
					'#ITEMS#': rejectedItems.join(', ')
				}) ?? '';
			}
		},
		watch: {
			hasUnsavedChanges(isUnsaved) {
				this.holdLeavingWhileUnsaved(isUnsaved);
				this.saveFailure = null;
			},
			isFormatsOpen(isOpen) {
				if (isOpen) {
					void this.readPolicyOnce();
				}
			}
		},
		async created() {
			if (this.isFormatsOpen) {
				await this.readPolicyOnce();
			}
		},
		mounted() {
			this.guard = ui_vue3.markRaw(new UnsavedChangesGuard({
				hasUnsavedChanges: () => this.hasUnsavedEdits,
				texts: {
					title: phrase('DISK_RESTRICTIONS_SETTINGS_UNSAVED_TITLE'),
					message: phrase('DISK_RESTRICTIONS_SETTINGS_UNSAVED_TEXT'),
					confirm: phrase('DISK_RESTRICTIONS_SETTINGS_UNSAVED_CONFIRM'),
					cancel: phrase('DISK_RESTRICTIONS_SETTINGS_UNSAVED_CANCEL')
				}
			}));
		},
		beforeUnmount() {
			this.holdLeavingWhileUnsaved(false);
			this.guard?.destroy();
			this.guard = null;
		},
		methods: {
			async readPolicyOnce() {
				if (this.isPolicyRequested) {
					return;
				}
				this.isPolicyRequested = true;
				const policyRead = loadFormatPolicy();
				this.rulesPrefetch = ui_vue3.markRaw(loadFormatRulePage(FIRST_RULES_PAGE, FORMAT_RULES_PAGE_SIZE));
				const [errorMessage, loaded] = await policyRead;
				this.errorMessage = errorMessage;
				if (loaded === null) {
					return;
				}
				this.departmentsAvailable = loaded.departmentsAvailable;
				this.teamsAvailable = loaded.teamsAvailable;
				this.rulesLimit = loaded.rulesLimit;
				this.policy.setPresetMap(loaded.presetMap);
				this.policy.applySnapshot(loaded.policy);
			},
			presetTitle(id) {
				const preset = this.policy.presetMap.find(candidate => candidate.id === id);
				return preset === undefined || preset.title === '' ? id : preset.title;
			},
			dropRulesPrefetch() {
				this.rulesPrefetch = null;
			},
			holdLeavingWhileUnsaved(isHeld) {
				if (isHeld) {
					main_core.Event.bind(window, 'beforeunload', this.handleBeforeUnload);
					return;
				}
				main_core.Event.unbind(window, 'beforeunload', this.handleBeforeUnload);
			},
			handleBeforeUnload(e) {
				e.preventDefault();
				e.returnValue = true;
			},
			async handleSave() {
				this.isSaving = true;
				this.saveFailure = null;
				const [failure, snapshot] = await saveFormatPolicy({
					extensions: [...this.policy.extensions],
					presets: [...this.policy.presets],
					blockNoExtension: this.policy.blockNoExtension
				});
				this.isSaving = false;
				this.saveFailure = failure;
				if (snapshot === null) {
					return;
				}
				this.policy.applySnapshot(snapshot);
				ui_a11y.LiveAnnouncer.announce(phrase('DISK_RESTRICTIONS_SETTINGS_SAVE_SUCCESS'));
			}
		},
		template: `
		<div class="disk-restrictions-settings" data-testid="disk-restrictions-formats-shell-box">
			<SectionRail :sections="sections" :show-title="showRailTitle"/>
			<div class="disk-restrictions-settings__content">
				<div
					v-if="isFormatsOpen"
					class="disk-restrictions-settings__section"
					data-testid="disk-restrictions-formats-section-box"
				>
					<div
						class="disk-restrictions-settings__head"
						data-testid="disk-restrictions-formats-head-box"
					>
						<HeadlineLg tag="h1" data-testid="disk-restrictions-formats-title">
							{{ loc('DISK_RESTRICTIONS_SETTINGS_FORMATS_TITLE') }}
						</HeadlineLg>
						<TextXs
							class="disk-restrictions-settings__subtitle"
							data-testid="disk-restrictions-formats-subtitle"
						>
							{{ loc('DISK_RESTRICTIONS_SETTINGS_FORMATS_SUBTITLE') }}
						</TextXs>
					</div>
					<div
						v-if="isLoading"
						class="disk-restrictions-settings__loading"
						data-testid="disk-restrictions-formats-loading"
					>
						<BLine :width="320" :height="14"/>
						<BLine :width="220" :height="14"/>
					</div>
					<Alert
						v-else-if="errorMessage !== null"
						:design="AlertDesign.tintedAlert"
						data-testid="disk-restrictions-formats-error"
					>
						{{ errorMessage }}
					</Alert>
					<template v-else>
						<div
							class="disk-restrictions-settings__panel"
							data-testid="disk-restrictions-formats-panel-box"
						>
							<div
								class="disk-restrictions-settings__panel-head"
								data-testid="disk-restrictions-formats-panel-head-box"
							>
								<div
									class="disk-restrictions-settings__panel-title-row"
									data-testid="disk-restrictions-formats-panel-title-row"
								>
									<HeadlineXs tag="h2" data-testid="disk-restrictions-formats-panel-title">
										{{ loc('DISK_RESTRICTIONS_SETTINGS_FORMATS_LIST_TITLE') }}
									</HeadlineXs>
									<Label
										:value="forbiddenCount"
										:style="LabelStyle.FILLED"
										:size="LabelSize.SM"
										aria-hidden="true"
										data-testid="disk-restrictions-formats-count-badge"
									/>
									<visually-hidden data-testid="disk-restrictions-formats-count-text">
										{{ forbiddenCountText }}
									</visually-hidden>
								</div>
								<Text2Xs
									:id="hintId"
									class="disk-restrictions-settings__panel-hint"
									data-testid="disk-restrictions-formats-panel-hint"
								>
									{{ loc('DISK_RESTRICTIONS_SETTINGS_FORMATS_LIST_HINT') }}
								</Text2Xs>
							</div>
							<FormatInput :policy="policy" :hintId="hintId"/>
							<FormatChips :policy="policy"/>
							<div
								class="disk-restrictions-settings__option"
								data-testid="disk-restrictions-formats-global-no-extension-box"
							>
								<Checkbox
									:id="noExtensionId"
									:modelValue="policy.blockNoExtension"
									:size="CheckboxSize.Md"
									data-testid="disk-restrictions-formats-global-no-extension-checkbox"
									@update:modelValue="policy.setBlockNoExtension($event)"
								/>
								<TextXs
									tag="label"
									:for="noExtensionId"
									class="disk-restrictions-settings__option-label"
									data-testid="disk-restrictions-formats-global-no-extension-label"
								>
									{{ loc('DISK_RESTRICTIONS_SETTINGS_FORMATS_NO_EXTENSION') }}
								</TextXs>
							</div>
							<Text2Xs
								class="disk-restrictions-settings__summary"
								data-testid="disk-restrictions-formats-global-summary"
							>
								{{ globalSummary }}
							</Text2Xs>
						</div>
						<Alert
							v-if="saveFailure !== null"
							:design="AlertDesign.tintedAlert"
							role="alert"
							data-testid="disk-restrictions-formats-save-error"
						>
							{{ saveFailureText }}
						</Alert>
						<div
							class="disk-restrictions-settings__actions"
							data-testid="disk-restrictions-formats-actions-box"
						>
							<UiButton
								:text="loc('DISK_RESTRICTIONS_SETTINGS_SAVE')"
								:style="AirButtonStyle.FILLED"
								:size="ButtonSize.MEDIUM"
								:disabled="isSaveDisabled"
								:loading="isSaving"
								:dataset="{ testid: 'disk-restrictions-formats-save-btn' }"
								@click="handleSave"
							/>
						</div>
						<FormatRulesSection
							:global="policy.snapshot"
							:presetMap="policy.presetMap"
							:departmentsAvailable="departmentsAvailable"
							:teamsAvailable="teamsAvailable"
							:rulesLimit="rulesLimit"
							:initialPage="rulesPrefetch"
							@unsavedRuleChange="hasUnsavedRule = $event"
							@vue:mounted="dropRulesPrefetch"
						/>
					</template>
				</div>
				<QuotaSection
					v-if="availableSections.includes('quota')"
					v-show="isQuotaOpen"
					:isOpen="isQuotaOpen"
					:filter="quotaFilter"
					:grid="quotaGrid"
				/>
			</div>
		</div>
	`
	});
	function phrase(code) {
		return main_core.Loc.getMessage(code) ?? '';
	}

	class RestrictionsSettings {
		#app;
		constructor(options) {
			this.#app = ui_vue3.BitrixVue.createApp(App, {
				availableSections: options.sections,
				initialSection: options.initialSection,
				quotaFilter: options.quotaFilter ?? null,
				quotaGrid: options.quotaGrid ?? null,
				showRailTitle: options.showRailTitle ?? true
			});
			this.#app.mixin(ui_vue3_mixins_locMixin.locMixin);
			this.#app.mount(options.container);
		}
		destroy() {
			this.#app.unmount();
		}
	}

	exports.RestrictionsSettings = RestrictionsSettings;

})(this.BX.Disk = this.BX.Disk || {}, BX.Vue3, BX.Vue3.Mixins, BX, BX.UI.Accessibility, BX.UI.System.Alert, BX.UI.System.Alert.Vue, BX.UI.System.Checkbox.Vue, BX.UI.System.Label, BX.UI.System.Label.Vue, BX.UI.System.Skeleton.Vue, BX.UI.System.Typography.Vue, BX.Vue3.Components, BX, BX.UI.System.Chip.Vue, BX.UI.System.Input.Vue, BX.UI.System.Menu, BX.UI.IconSet, window, BX.UI.Vue3.Components, BX.UI, BX.UI.System, BX.UI.System.Typography, BX.UI.System.RadioButton.Vue, BX.UI.System.Checkbox, BX.UI.System.RadioButton, BX.Event, BX.SidePanel, BX.UI.Notification);
//# sourceMappingURL=restrictions-settings.bundle.js.map

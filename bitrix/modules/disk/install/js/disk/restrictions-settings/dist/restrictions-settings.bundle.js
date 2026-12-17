/* eslint-disable */
this.BX = this.BX || {};
(function (exports, ui_vue3, ui_vue3_mixins_locMixin, main_core, ui_analytics, ui_notification, ui_system_alert, ui_system_alert_vue, ui_system_skeleton_vue, ui_system_typography_vue, ui_buttons_icons, ui_system_checkbox_vue, ui_system_checkbox, ui_vue3_components_button, ui_a11y, ui_iconSet_api_vue, ui_system_chip_vue, ui_system_illustration, ui_iconSet_outline, main_core_events, main_sidepanel, ui_avatar, ui_system_typography, ui_buttons, ui_system_dialog, ui_vue3_components_avatar, ui_system_input_vue, ui_vue3_directives_hint) {
	'use strict';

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
		clearExtensions() {
			this.extensions = [];
			this.presets = [];
			this.manualExtensions = [];
		}
		isDirty() {
			if (this.snapshot === null) {
				return false;
			}
			return !holdsSameItems(this.extensions, this.snapshot.extensions) || !holdsSameItems(this.presets, this.snapshot.presets) || this.blockNoExtension !== this.snapshot.blockNoExtension;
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
	function holdsSameItems(left, right) {
		if (left.length !== right.length) {
			return false;
		}
		const known = new Set(right);
		return left.every(item => known.has(item));
	}

	function parseExtensionList(rawExtensions) {
		return rawExtensions.split(',').map(rawExtension => normalizeExtension(rawExtension)).filter(extension => extension !== '');
	}

	const GLOBAL_PREFIX = 'global';
	const FORMAT_ENTITY = 'disk-format';
	const PRESET_ENTITY = 'disk-format-preset';
	const PRESET_TAB_PREFIX = 'preset-';
	const PRESET_PREVIEW_LIMIT = 5;
	const SEARCH_DELAY = 200;
	const SELECTOR_EXTENSION$1 = 'ui.entity-selector';
	const PRESET_SEPARATOR = ' · ';
	const AVATAR_ICON_COLOR = 'var(--ui-color-base-white-fixed)';
	const ITEM_AVATAR = {
		icon: ui_iconSet_api_vue.Outline.FILE,
		iconColor: AVATAR_ICON_COLOR,
		bgColor: 'var(--ui-color-accent-main-warning)'
	};
	const PRESET_AVATARS = {
		executables: {
			icon: ui_iconSet_api_vue.Outline.APPS,
			iconColor: AVATAR_ICON_COLOR,
			bgColor: 'var(--ui-color-accent-main-primary)'
		},
		video: {
			icon: ui_iconSet_api_vue.Outline.VIDEO_RECORD,
			iconColor: AVATAR_ICON_COLOR,
			bgColor: 'var(--ui-color-accent-soft-element-violet)'
		},
		archive: {
			icon: ui_iconSet_api_vue.Outline.BOX_WITH_LID,
			iconColor: AVATAR_ICON_COLOR,
			bgColor: 'var(--ui-color-base-3)'
		}
	};
	const FormatPicker = ui_vue3.defineComponent({
		name: 'DiskRestrictionsSettingsFormatPicker',
		components: {
			Chip: ui_system_chip_vue.Chip,
			UiButton: ui_vue3_components_button.Button
		},
		props: {
			policy: {
				type: Object,
				required: true
			},
			selectorClass: {
				type: Function,
				default: null
			},
			testIdPrefix: {
				type: String,
				default: GLOBAL_PREFIX
			},
			withClear: {
				type: Boolean,
				default: true
			},
			disabled: {
				type: Boolean,
				default: false
			},
			busy: {
				type: Boolean,
				default: false
			}
		},
		setup() {
			return {
				AirButtonStyle: ui_vue3_components_button.AirButtonStyle,
				ButtonSize: ui_vue3_components_button.ButtonSize,
				ChipDesign: ui_system_chip_vue.ChipDesign,
				ChipSize: ui_system_chip_vue.ChipSize,
				searchTimer: undefined,
				selector: null,
				picker: null,
				isSyncing: false,
				isPointerInPicker: false,
				isNavigatingResults: false
			};
		},
		data() {
			return {
				hasSelector: this.selectorClass !== null,
				isLoadingSelector: false,
				hasSelectorError: false,
				isPickerShown: false
			};
		},
		computed: {
			isLocked() {
				return this.disabled || this.busy;
			},
			isEmpty() {
				return this.policy.extensions.length === 0;
			},
			previewTags() {
				return this.policy.extensions.map(extension => ({
					extension,
					avatar: this.avatarOf(extension)
				}));
			}
		},
		watch: {
			disabled(isDisabled) {
				this.selector?.setLocked(isDisabled);
			},
			busy(isBusy) {
				const input = this.textBox();
				if (input) {
					input.readOnly = isBusy;
				}
			},
			'policy.snapshot'() {
				this.syncPicker(false);
			}
		},
		mounted() {
			if (this.selectorClass) {
				this.buildSelector(this.selectorClass);
			}
		},
		beforeUnmount() {
			this.destroySelector();
		},
		methods: {
			testId(name) {
				return this.testIdPrefix === GLOBAL_PREFIX ? `disk-restrictions-formats-${name}` : `disk-restrictions-formats-${this.testIdPrefix}-${name}`;
			},
			textBox() {
				return this.selector?.getTextBox() ?? null;
			},
			typed() {
				return this.textBox()?.value ?? '';
			},
			setTyped(value) {
				const textBox = this.textBox();
				if (textBox && textBox.value !== value) {
					textBox.value = value;
				}
			},
			async openEditor() {
				if (this.isLocked || this.isLoadingSelector) {
					return;
				}
				this.isLoadingSelector = true;
				this.hasSelectorError = false;
				const host = this.$refs.selectorHost;
				const doc = host.ownerDocument;
				const focusAtStart = doc.activeElement;
				const loading = main_core.Runtime.loadExtension(SELECTOR_EXTENSION$1);
				const extension = await loading.catch(() => null);
				this.isLoadingSelector = false;
				if (extension === null) {
					this.hasSelectorError = true;
					return;
				}
				if (this.$refs.selectorHost !== host) {
					return;
				}
				const preview = this.$refs.preview;
				const shouldOpen = doc.activeElement === focusAtStart || preview.contains(doc.activeElement);
				const selector = this.buildSelector(extension.TagSelector);
				this.hasSelector = true;
				await this.$nextTick();
				if (shouldOpen && this.selector === selector && !this.isLocked) {
					selector.getAddButtonLink().click();
				}
			},
			buildSelector(Selector) {
				const add = phrase$5('DISK_RESTRICTIONS_SETTINGS_FORMATS_ADD');
				const selector = new Selector({
					id: `disk-restrictions-settings-formats-${this.testIdPrefix}-${main_core.Text.getRandom(8).toLowerCase()}`,
					multiple: true,
					locked: this.disabled,
					addButtonCaption: add,
					addButtonCaptionMore: add,
					placeholder: phrase$5('DISK_RESTRICTIONS_SETTINGS_FORMATS_INPUT_PLACEHOLDER'),
					textBoxAutoHide: false,
					events: {
						onBeforeTagAdd: event => this.handleBeforeTagAdd(event),
						onTagAdd: event => this.markTag(event.getData().tag),
						onBeforeTagRemove: event => {
							if (this.isLocked) {
								event.preventDefault();
							}
						},
						onKeyDown: event => this.handleKeydown(event),
						onMetaEnter: () => {
							const picker = this.picker;
							if (picker && picker.getActiveTab() === picker.getSearchTab()) {
								this.addTypedFormat();
							}
						}
					},
					dialogOptions: this.dialogOptions()
				});
				this.selector = selector;
				this.picker = selector.getDialog();
				this.syncPicker(false);
				selector.renderTo(this.$refs.selectorHost);
				const input = selector.getTextBox();
				input.setAttribute('aria-label', phrase$5('DISK_RESTRICTIONS_SETTINGS_FORMATS_INPUT_LABEL'));
				input.readOnly = this.busy;
				main_core.Event.bind(input, 'input', this.handleInput, {
					capture: true
				});
				main_core.Event.bind(input, 'paste', this.handlePaste);
				main_core.Event.bind(document, 'pointerdown', this.handleDocumentPointerDown, {
					capture: true
				});
				main_core.Event.bind(document, 'focusout', this.handleFocusOut, {
					capture: true
				});
				main_core.Event.bind(document, 'click', this.handleTabClick, {
					capture: true
				});
				return selector;
			},
			destroySelector() {
				const selector = this.selector;
				if (selector === null) {
					return;
				}
				clearTimeout(this.searchTimer);
				main_core.Event.unbind(document, 'pointerdown', this.handleDocumentPointerDown, {
					capture: true
				});
				main_core.Event.unbind(document, 'focusout', this.handleFocusOut, {
					capture: true
				});
				main_core.Event.unbind(document, 'click', this.handleTabClick, {
					capture: true
				});
				const input = selector.getTextBox();
				main_core.Event.unbind(input, 'input', this.handleInput, {
					capture: true
				});
				main_core.Event.unbind(input, 'paste', this.handlePaste);
				selector.clearTextBox();
				selector.lock();
				this.picker?.destroy();
				this.picker = null;
				this.selector = null;
				this.isPickerShown = false;
				this.isPointerInPicker = false;
				this.isNavigatingResults = false;
				main_core.Dom.remove(selector.getOuterContainer());
			},
			dialogOptions() {
				const field = this.$refs.field;
				const shortcut = main_core.Browser.isMac() ? '⌘+Enter' : 'Ctrl+Enter';
				const label = main_core.Tag.render`<span class="ui-selector-search-footer-label"></span>`;
				const footer = main_core.Tag.render`
				<button type="button" class="ui-selector-search-footer" onclick="${this.addTypedFormat}">
					<span class="ui-selector-search-footer-box">${label}</span>
					<span class="ui-selector-search-footer-cmd">${shortcut}</span>
				</button>
			`;
				return {
					id: `disk-restrictions-settings-formats-${this.testIdPrefix}-${main_core.Text.getRandom(8).toLowerCase()}`,
					targetNode: field,
					width: Math.min(Math.max(field.offsetWidth, 360), 560),
					height: 280,
					offsetAnimation: false,
					dropdownMode: true,
					hideOnSelect: false,
					popupOptions: {
						className: 'disk-restrictions-settings-format-picker-popup',
						animation: false,
						focusTrap: {
							initialFocus: false,
							restoreFocus: false,
							startBoundary: () => this.leavePickerByTab(true),
							endBoundary: () => this.leavePickerByTab(false)
						}
					},
					entities: [{
						id: PRESET_ENTITY,
						itemOptions: {
							default: {
								avatarOptions: ITEM_AVATAR
							}
						}
					}, {
						id: FORMAT_ENTITY,
						itemOptions: {
							default: {
								avatarOptions: ITEM_AVATAR
							}
						}
					}],
					tabs: this.buildTabs(),
					items: this.buildItems(),
					searchTabOptions: {
						footer,
						footerOptions: {
							containerClass: 'disk-restrictions-settings-format-picker-footer'
						},
						stubOptions: {
							title: phrase$5('DISK_RESTRICTIONS_SETTINGS_FORMATS_PICKER_EMPTY_TITLE'),
							subtitle: phrase$5('DISK_RESTRICTIONS_SETTINGS_FORMATS_PICKER_EMPTY_TEXT'),
							icon: emptySearchPicture(),
							iconOpacity: 100
						}
					},
					events: {
						'Item:onBeforeSelect': event => this.guardChoice(event),
						'Item:onBeforeDeselect': event => this.guardChoice(event),
						'Item:onSelect': event => this.handleSelect(event.getData().item),
						'Item:onDeselect': event => this.handleDeselect(event.getData().item),
						'Tab:onSelect': event => {
							if (event.getData().tab.getId().startsWith(PRESET_TAB_PREFIX)) {
								clearTimeout(this.searchTimer);
							}
						},
						onSearch: event => {
							label.textContent = main_core.Loc.getMessage('DISK_RESTRICTIONS_SETTINGS_FORMATS_PICKER_CREATE', {
								'#EXTENSION#': event.getData().query
							}) ?? '';
						},
						onShow: () => {
							this.isPickerShown = true;
						},
						onHide: () => {
							clearTimeout(this.searchTimer);
							this.isPickerShown = false;
							this.isPointerInPicker = false;
							this.isNavigatingResults = false;
						}
					}
				};
			},
			addTypedFormat() {
				if (this.isLocked) {
					return;
				}
				this.commitQuery();
				this.selector?.focusTextBox();
			},
			handleBeforeTagAdd(event) {
				if (event.getData().tag.getEntityId() === PRESET_ENTITY) {
					event.preventDefault();
				}
			},
			markTag(tag) {
				const extension = String(tag.getId());
				const container = tag.getContainer();
				main_core.Dom.attr(container, 'data-testid', this.testId(`chip-${extension}`));
				main_core.Dom.attr(tag.getContentContainer(), 'aria-label', this.removeLabel(extension));
			},
			guardChoice(event) {
				if (this.isLocked && !this.isSyncing) {
					event.preventDefault();
				}
			},
			handleInput(event) {
				event.stopImmediatePropagation();
				clearTimeout(this.searchTimer);
				this.isNavigatingResults = false;
				if (this.isLocked) {
					this.clearQuery();
					return;
				}
				const value = this.typed();
				const lastSeparator = value.lastIndexOf(',');
				if (lastSeparator >= 0) {
					this.addExtensions(parseExtensionList(value.slice(0, lastSeparator + 1)));
				}
				this.setTyped(value.slice(lastSeparator + 1).trimStart());
				this.searchTimer = setTimeout(() => {
					if (this.picker?.isOpen()) {
						this.picker.search(this.typed());
						this.picker.adjustPosition();
					}
				}, SEARCH_DELAY);
			},
			handlePaste(event) {
				const pasted = event.clipboardData?.getData('text/plain') ?? '';
				if (this.isLocked || !pasted.includes(',')) {
					return;
				}
				event.preventDefault();
				const input = this.textBox();
				const typed = this.typed();
				const before = typed.slice(0, input?.selectionStart ?? typed.length);
				const after = typed.slice(input?.selectionEnd ?? typed.length);
				this.addExtensions(parseExtensionList(before + pasted + after));
				this.clearQuery();
			},
			handleKeydown(event) {
				const {
					key
				} = event.getData().event;
				if (this.isLocked) {
					return;
				}
				const picker = this.picker;
				const isSearching = picker !== null && picker.getActiveTab() === picker.getSearchTab();
				if (isSearching && (key === 'ArrowDown' || key === 'ArrowUp')) {
					this.isNavigatingResults = true;
				}
				const query = this.typed().trim();
				if (key === 'Enter' && query !== '') {
					if (isSearching && this.isNavigatingResults && picker.getFocusedNode() !== null && picker.getSearchTab().getLastSearchQuery()?.getQuery() === query.replaceAll(/\s\s+/g, ' ')) {
						return;
					}
					event.stopImmediatePropagation();
					this.commitQuery();
					return;
				}
				if (key === 'Backspace' && this.typed() === '' && !this.isEmpty) {
					this.remove(this.policy.extensions[this.policy.extensions.length - 1]);
				}
			},
			commitQuery(keepPickerOpen = true) {
				const query = this.typed();
				if (this.isLocked || query.trim() === '') {
					return;
				}
				this.addExtensions(parseExtensionList(query), keepPickerOpen);
				this.clearQuery(keepPickerOpen);
			},
			isInPopup(target) {
				const picker = this.picker;
				return target instanceof Node && picker?.isOpen() === true && (picker.getPopup().getPopupContainer().contains(target) || target instanceof Element && target.getAttribute('data-focus-trap') === picker.getFocusTrap()?.getId());
			},
			isInField(target) {
				return target instanceof Node && this.$refs.field.contains(target);
			},
			handleDocumentPointerDown(event) {
				this.isPointerInPicker = this.isInPopup(event.target);
				if (!this.isPointerInPicker && !this.isInField(event.target)) {
					this.commitQuery(false);
				}
			},
			handleFocusOut(event) {
				const {
					target,
					relatedTarget
				} = event;
				if (!this.isInField(target) && !this.isInPopup(target) || this.isInField(relatedTarget) || this.isInPopup(relatedTarget) || relatedTarget === null && this.isPointerInPicker) {
					return;
				}
				this.commitQuery(false);
			},
			leavePickerByTab(backwards) {
				const input = this.textBox();
				if (input === null) {
					return null;
				}
				const options = {
					from: input,
					accept: element => element === input || !this.isInField(element) && !this.isInPopup(element)
				};
				const {
					body
				} = input.ownerDocument;
				const next = backwards ? ui_a11y.FocusNavigator.getPrevious(body, options) : ui_a11y.FocusNavigator.getNext(body, options);
				if (next === null) {
					return input;
				}
				this.commitQuery(false);
				if (this.picker?.isOpen()) {
					this.picker.hide();
				}
				return next;
			},
			handleTabClick(event) {
				const {
					target
				} = event;
				if (target instanceof Element && target.closest('[role="tab"]') && this.isInPopup(target)) {
					clearTimeout(this.searchTimer);
				}
			},
			clearQuery(resetSearch = true) {
				clearTimeout(this.searchTimer);
				this.isNavigatingResults = false;
				this.selector?.clearTextBox();
				if (resetSearch && this.picker?.isOpen()) {
					this.picker.search('');
				}
			},
			buildTabs() {
				return this.policy.presetMap.map(preset => ({
					id: presetTabId(preset.id),
					title: preset.title === '' ? this.describeComposition(preset) : preset.title,
					icon: (PRESET_AVATARS[preset.id] ?? ITEM_AVATAR).icon
				}));
			},
			buildItems() {
				const presets = this.policy.presetMap.map(preset => {
					const composition = this.describeComposition(preset);
					const title = preset.title === '' ? composition : preset.title;
					const avatar = PRESET_AVATARS[preset.id];
					return {
						id: preset.id,
						entityId: PRESET_ENTITY,
						title,
						subtitle: title === composition ? '' : composition,
						...(avatar ? {
							avatarOptions: avatar
						} : {}),
						tabs: [presetTabId(preset.id)],
						selected: false
					};
				});
				const known = new Set();
				this.policy.presetMap.forEach(preset => {
					preset.extensions.forEach(extension => known.add(normalizeExtension(extension)));
				});
				this.policy.extensions.forEach(extension => known.add(extension));
				return [...presets, ...[...known].map(extension => ({
					...this.formatItem(extension),
					selected: false
				}))];
			},
			avatarOf(extension) {
				const preset = this.policy.presetMap.find(item => PRESET_AVATARS[item.id] !== undefined && item.extensions.some(raw => normalizeExtension(raw) === extension));
				return preset ? PRESET_AVATARS[preset.id] : ITEM_AVATAR;
			},
			formatItem(extension) {
				const holders = this.policy.presetMap.filter(item => item.extensions.some(raw => normalizeExtension(raw) === extension));
				return {
					id: extension,
					entityId: FORMAT_ENTITY,
					title: extension,
					tabs: holders.map(item => presetTabId(item.id)),
					selected: this.policy.extensions.includes(extension),
					avatarOptions: this.avatarOf(extension)
				};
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
			handleSelect(item) {
				if (this.isSyncing) {
					return;
				}
				const wasSearching = this.typed() !== '';
				if (item.getEntityId() === PRESET_ENTITY) {
					const previousCount = this.policy.extensions.length;
					this.policy.selectPreset(String(item.getId()));
					this.syncPresetChange(previousCount);
				} else {
					this.addExtensions([String(item.getId())]);
				}
				if (wasSearching) {
					this.clearQuery();
				}
			},
			handleDeselect(item) {
				if (this.isSyncing) {
					return;
				}
				const id = String(item.getId());
				if (item.getEntityId() === PRESET_ENTITY) {
					const previousCount = this.policy.extensions.length;
					this.policy.deselectPreset(id);
					this.syncPresetChange(previousCount);
					return;
				}
				this.policy.removeExtension(id);
				ui_a11y.LiveAnnouncer.announce(main_core.Loc.getMessage('DISK_RESTRICTIONS_SETTINGS_FORMATS_REMOVED_ANNOUNCE', {
					'#ITEM#': id
				}) ?? '');
				this.syncPicker();
			},
			syncPresetChange(previousCount) {
				const selector = this.selector;
				if (selector === null || Math.abs(this.policy.extensions.length - previousCount) <= 1) {
					this.syncPicker();
					return;
				}
				void this.$nextTick(() => {
					if (this.selector === selector) {
						const picker = this.picker;
						const query = picker && picker.getActiveTab() === picker.getSearchTab() ? this.typed() : '';
						this.rebuildSelector(selector, true, query);
					}
				});
			},
			addExtensions(rawExtensions, keepPickerOpen = true) {
				if (this.isLocked) {
					return;
				}
				const known = new Set(this.policy.extensions);
				this.policy.addExtensions(rawExtensions);
				const added = this.policy.extensions.filter(extension => !known.has(extension));
				if (added.length > 1 && this.selector !== null) {
					this.rebuildSelector(this.selector, keepPickerOpen);
				} else {
					this.syncPicker();
				}
				if (added.length === 0) {
					return;
				}
				ui_a11y.LiveAnnouncer.announce(main_core.Loc.getMessage('DISK_RESTRICTIONS_SETTINGS_FORMATS_ADDED_ANNOUNCE', {
					'#ITEMS#': added.join(', ')
				}) ?? '');
			},
			rebuildSelector(previousSelector, keepPickerOpen, query = '') {
				const Selector = previousSelector.constructor;
				const wasOpen = keepPickerOpen && !this.isLocked && this.picker?.isOpen();
				const tabId = this.picker?.getActiveTab()?.getId();
				const focusedItem = query !== '' && this.isNavigatingResults ? this.picker?.getFocusedNode()?.getItem() : null;
				this.destroySelector();
				const selector = this.buildSelector(Selector);
				const container = selector.getContainer();
				container.scrollTop = container.scrollHeight;
				const picker = this.picker;
				if (!wasOpen || picker === null) {
					return;
				}
				selector.getAddButtonLink().click();
				if (query !== '') {
					this.setTyped(query);
					picker.search(query);
					const nodes = picker.getItem(focusedItem)?.getNodes();
					const result = nodes && [...nodes].find(node => node.getTab() === picker.getSearchTab());
					if (result) {
						result.focus();
						result.scrollIntoView();
						this.isNavigatingResults = true;
					}
				} else if (tabId?.startsWith(PRESET_TAB_PREFIX)) {
					picker.selectTab(tabId);
				}
			},
			syncPicker(animate = true) {
				const picker = this.picker;
				if (picker === null) {
					return;
				}
				this.isSyncing = true;
				const quiet = {
					emitEvents: false,
					animate
				};
				picker.getItems().forEach(item => {
					const id = String(item.getId());
					const isOn = item.getEntityId() === PRESET_ENTITY ? this.policy.presets.includes(id) : this.policy.extensions.includes(id);
					if (!isOn && item.isSelected()) {
						item.deselect(quiet);
					}
				});
				this.policy.extensions.forEach(extension => {
					const item = picker.getItem([FORMAT_ENTITY, extension]) ?? picker.addItem({
						...this.formatItem(extension),
						selected: false
					});
					if (!item.isSelected()) {
						item.select(quiet);
					}
				});
				this.policy.presets.forEach(presetId => {
					const item = picker.getItem([PRESET_ENTITY, presetId]);
					if (item && !item.isSelected()) {
						item.select(quiet);
					}
				});
				this.isSyncing = false;
			},
			remove(extension) {
				if (this.isLocked) {
					return;
				}
				this.policy.removeExtension(extension);
				this.syncPicker();
				ui_a11y.LiveAnnouncer.announce(main_core.Loc.getMessage('DISK_RESTRICTIONS_SETTINGS_FORMATS_REMOVED_ANNOUNCE', {
					'#ITEM#': extension
				}) ?? '');
				this.textBox()?.focus();
			},
			removePreviewTag(extension) {
				if (this.isLocked) {
					return;
				}
				const preview = this.$refs.preview;
				const hadFocus = preview.contains(preview.ownerDocument.activeElement);
				const index = this.policy.extensions.indexOf(extension);
				this.remove(extension);
				if (hadFocus) {
					void this.$nextTick(() => {
						const tags = preview.querySelectorAll('[role="button"]');
						(tags[index] ?? tags[index - 1] ?? preview.querySelector('button'))?.focus();
					});
				}
			},
			removeLabel(extension) {
				return main_core.Loc.getMessage('DISK_RESTRICTIONS_SETTINGS_FORMATS_REMOVE_ARIA', {
					'#EXTENSION#': extension
				}) ?? '';
			},
			clearAll() {
				if (this.isLocked || this.isEmpty) {
					return;
				}
				this.policy.clearExtensions();
				this.destroySelector();
				this.hasSelector = false;
				void this.$nextTick(() => {
					const preview = this.$refs.preview;
					preview?.querySelector('button')?.focus();
				});
				ui_a11y.LiveAnnouncer.announce(main_core.Loc.getMessage('DISK_RESTRICTIONS_SETTINGS_FORMATS_CLEARED_ANNOUNCE') ?? '');
			}
		},
		template: `
		<div
			class="disk-restrictions-settings-format-picker"
			:class="{ '--empty': isEmpty, '--disabled': disabled }"
			:data-testid="testId('chips-box')"
		>
			<div
				ref="field"
				class="disk-restrictions-settings-format-picker__field"
				:class="{ '--active': isPickerShown }"
				:data-testid="testId('input-field')"
				:aria-busy="isLoadingSelector"
			>
				<div v-if="!hasSelector" ref="preview" class="disk-restrictions-settings-format-picker__preview">
					<Chip
						v-for="{ extension, avatar } in previewTags"
						:key="extension"
						:text="extension"
						:icon="avatar.icon"
						:icon-color="avatar.iconColor"
						:icon-background="avatar.bgColor"
						:design="ChipDesign.Tinted"
						:size="ChipSize.Md"
						:with-clear="!disabled"
						:tabindex="isLocked ? -1 : 0"
						:aria-label="isLocked ? extension : removeLabel(extension)"
						:role="isLocked ? null : 'button'"
						:data-testid="testId('chip-' + extension)"
						@clear="removePreviewTag(extension)"
						@keydown.enter.prevent="removePreviewTag(extension)"
						@keydown.space.prevent="removePreviewTag(extension)"
						@keydown.delete.prevent="removePreviewTag(extension)"
						@keydown.backspace.prevent="removePreviewTag(extension)"
					/>
					<UiButton
						:text="loc('DISK_RESTRICTIONS_SETTINGS_FORMATS_ADD')"
						:style="AirButtonStyle.PLAIN"
						:size="ButtonSize.SMALL"
						:disabled="isLocked"
						:dataset="{ testid: 'ui-tag-selector-add-item-button' }"
						@click="openEditor"
					/>
				</div>
				<div ref="selectorHost"></div>
			</div>
			<div v-if="hasSelectorError" role="alert">
				{{ loc('DISK_RESTRICTIONS_SETTINGS_LOAD_ERROR') }}
			</div>
			<div v-if="withClear && !isEmpty && !disabled" class="disk-restrictions-settings-format-picker__actions">
				<UiButton
					:text="loc('DISK_RESTRICTIONS_SETTINGS_FORMATS_CLEAR')"
					:style="AirButtonStyle.PLAIN_NO_ACCENT"
					:size="ButtonSize.SMALL"
					:dataset="{ testid: testId('clear-btn') }"
					@click="clearAll"
				/>
			</div>
		</div>
	`
	});
	function emptySearchPicture() {
		const probe = main_core.Tag.render`<div class="ui-illustration --${ui_system_illustration.IllustrationName.EMPTY_SEARCH}"></div>`;
		main_core.Dom.style(probe, {
			position: 'absolute',
			visibility: 'hidden'
		});
		main_core.Dom.append(probe, document.body);
		const image = getComputedStyle(probe).backgroundImage;
		main_core.Dom.remove(probe);
		return /url\(["']?([^"')]+)["']?\)/.exec(image)?.[1] ?? '';
	}
	function phrase$5(code) {
		return main_core.Loc.getMessage(code) ?? '';
	}
	function presetTabId(presetId) {
		return `${PRESET_TAB_PREFIX}${presetId}`;
	}

	const NO_EXTENSION_ID = 'disk-restrictions-settings-formats-global-no-extension';
	const FormatsSection = ui_vue3.defineComponent({
		name: 'DiskRestrictionsSettingsFormatsSection',
		components: {
			Alert: ui_system_alert_vue.Alert,
			Checkbox: ui_system_checkbox_vue.Checkbox,
			FormatPicker,
			HeadlineXl: ui_system_typography_vue.HeadlineXl,
			TextSm: ui_system_typography_vue.TextSm,
			TextXs: ui_system_typography_vue.TextXs,
			UiButton: ui_vue3_components_button.Button
		},
		props: {
			policy: {
				type: Object,
				required: true
			},
			isSaving: {
				type: Boolean,
				default: false
			},
			canSave: {
				type: Boolean,
				default: false
			},
			failureText: {
				type: String,
				default: ''
			}
		},
		emits: ['saveGlobal'],
		setup() {
			return {
				AirButtonStyle: ui_vue3_components_button.AirButtonStyle,
				AlertDesign: ui_system_alert.AlertDesign,
				ButtonSize: ui_vue3_components_button.ButtonSize,
				CheckboxSize: ui_system_checkbox_vue.CheckboxSize,
				noExtensionId: NO_EXTENSION_ID
			};
		},
		data() {
			return {
				cardHeldFocus: false
			};
		},
		watch: {
			isSaving(isSaving) {
				const card = this.$refs.globalCard;
				if (isSaving) {
					this.cardHeldFocus = card?.contains(document.activeElement) ?? false;
					return;
				}
				if (this.cardHeldFocus) {
					this.cardHeldFocus = false;
					void this.$nextTick(() => {
						card?.querySelector('input')?.focus();
					});
				}
			}
		},
		methods: {
			clearList() {
				this.$refs.globalPicker?.clearAll();
			}
		},
		template: `
		<section class="disk-restrictions-settings-formats" data-testid="disk-restrictions-formats-section">
			<div class="disk-restrictions-settings-formats__heading" data-testid="disk-restrictions-formats-head-box">
				<HeadlineXl tag="h1" class="disk-restrictions-settings-formats__title" data-testid="disk-restrictions-formats-title">
					{{ loc('DISK_RESTRICTIONS_SETTINGS_FORMATS_TITLE') }}
				</HeadlineXl>
				<TextXs class="disk-restrictions-settings-formats__subtitle" data-testid="disk-restrictions-formats-subtitle">
					{{ loc('DISK_RESTRICTIONS_SETTINGS_FORMATS_SECTION_SUBTITLE') }}
				</TextXs>
			</div>
			<div
				ref="globalCard"
				class="disk-restrictions-settings-formats__global"
				data-testid="disk-restrictions-formats-global-card"
			>
				<FormatPicker
					ref="globalPicker"
					:policy="policy"
					:withClear="false"
					:busy="isSaving"
				/>
				<div class="disk-restrictions-settings-formats__actions">
					<div class="disk-restrictions-settings-formats__option">
						<Checkbox
							:id="noExtensionId"
							:modelValue="policy.blockNoExtension"
							:disabled="isSaving"
							:size="CheckboxSize.Md"
							data-testid="disk-restrictions-formats-global-no-extension-checkbox"
							@update:modelValue="policy.setBlockNoExtension($event)"
						/>
						<TextSm tag="label" :for="noExtensionId" data-testid="disk-restrictions-formats-global-no-extension-label">
							{{ loc('DISK_RESTRICTIONS_SETTINGS_FORMATS_NO_EXTENSION') }}
						</TextSm>
					</div>
					<div class="disk-restrictions-settings-formats__buttons">
						<UiButton
							v-if="policy.extensions.length > 0"
							:text="loc('DISK_RESTRICTIONS_SETTINGS_FORMATS_CLEAR')"
							:style="AirButtonStyle.PLAIN_NO_ACCENT"
							:size="ButtonSize.MEDIUM"
							:dataset="{ testid: 'disk-restrictions-formats-clear-btn' }"
							@click="clearList"
						/>
						<div class="disk-restrictions-settings-formats__save">
							<UiButton
								:text="loc('DISK_RESTRICTIONS_SETTINGS_SAVE')"
								:style="AirButtonStyle.FILLED"
								:size="ButtonSize.MEDIUM"
								:disabled="!canSave || isSaving"
								:loading="isSaving"
								:dataset="{ testid: 'disk-restrictions-formats-global-save-btn' }"
								@click="$emit('saveGlobal')"
							/>
						</div>
					</div>
				</div>
				<Alert
					v-if="failureText !== ''"
					:design="AlertDesign.tintedAlert"
					role="alert"
					data-testid="disk-restrictions-formats-save-error"
				>
					{{ failureText }}
				</Alert>
			</div>
		</section>
	`
	});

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
			changedCount: dto.changedCount ?? 0,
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
			if (await removeQuota$1(employee.userId)) {
				reportQuotaRemoval();
			}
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
			if (removal.removed.length > 0) {
				reportQuotaRemoval();
			}
			return [null, toOutcome(removal, employees)];
		} catch (error) {
			return [resolveErrorMessage$1(error), null];
		}
	}
	function reportQuotaRemoval() {
		ui_analytics.sendData({
			tool: 'files',
			category: 'restrictions',
			event: 'save_restriction',
			type: 'personal_quota',
			status: 'success',
			p1: 'action_remove'
		});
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

	function returnFocusIfLost(target) {
		if (document.activeElement !== document.body) {
			return;
		}
		if (main_core.Type.isElementNode(target) && document.contains(target)) {
			target.focus();
		}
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

	const AVATAR_SIZE$1 = 36;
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
					size: AVATAR_SIZE$1,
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
		let changedCount = 0;
		for (const chunk of toChunks(request.userIds, MAX_BATCH_SIZE)) {
			try {
				const part = await assignBatch({
					...request,
					userIds: chunk
				});
				outcome.assigned.push(...part.assigned);
				outcome.failed.push(...part.failed);
				changedCount += part.changedCount;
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
		if (changedCount > 0) {
			ui_analytics.sendData({
				tool: 'files',
				category: 'restrictions',
				event: 'save_restriction',
				type: 'personal_quota',
				status: 'success',
				p1: 'action_apply'
			});
		}
		return outcome;
	}

	const WHOLE_NUMBER = /^\d+$/;
	const PREVIEW_DELAY = 400;
	const LIMIT_INPUT_ID = 'disk-restrictions-quota-limit-input';
	const LIMIT_ERROR_ID = 'disk-restrictions-quota-limit-fault';
	const LIMIT_HINT_ID = 'disk-restrictions-quota-limit-hint';
	const REPLACE_NOTE_ID = 'disk-restrictions-quota-replace-note';
	const APPLY_TEST_ID = 'disk-restrictions-quota-limit-apply-btn';
	const SLIDER_CONTAINER_SELECTOR = '.side-panel-content-container';
	const CONFIRM_BELOW_USAGE_ID = 'disk-restrictions-quota-confirm-below-usage';
	const CONFIRM_UNKNOWN_USAGE_ID = 'disk-restrictions-quota-confirm-unknown-usage';
	const RETRY_TEST_ID = 'disk-restrictions-quota-limit-retry-btn';
	const QuotaLimitStep = ui_vue3.defineComponent({
		name: 'DiskRestrictionsSettingsQuotaLimitStep',
		components: {
			Alert: ui_system_alert_vue.Alert,
			BIcon: ui_iconSet_api_vue.BIcon,
			BInput: ui_system_input_vue.BInput,
			Checkbox: ui_system_checkbox_vue.Checkbox,
			HeadlineSm: ui_system_typography_vue.HeadlineSm,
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
		directives: {
			hint: ui_vue3_directives_hint.hint
		},
		setup() {
			return {
				Outline: ui_iconSet_api_vue.Outline,
				AirButtonStyle: ui_vue3_components_button.AirButtonStyle,
				AlertDesign: ui_system_alert.AlertDesign,
				ButtonSize: ui_vue3_components_button.ButtonSize,
				CheckboxSize: ui_system_checkbox_vue.CheckboxSize,
				InputDesign: ui_system_input_vue.InputDesign,
				InputSize: ui_system_input_vue.InputSize,
				limitInputId: LIMIT_INPUT_ID,
				limitErrorId: LIMIT_ERROR_ID,
				limitHintId: LIMIT_HINT_ID,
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
			totalNoteHint() {
				return () => ({
					text: phrase$3('DISK_RESTRICTIONS_SETTINGS_QUOTA_LIMIT_TOTAL_NOTE'),
					popupOptions: {
						maxWidth: 280,
						targetContainer: this.$el.closest(SLIDER_CONTAINER_SELECTOR) ?? document.body
					}
				});
			},
			limitHint() {
				return () => ({
					text: phrase$3('DISK_RESTRICTIONS_SETTINGS_QUOTA_LIMIT_HINT'),
					popupOptions: {
						maxWidth: 280,
						targetContainer: this.$el.closest(SLIDER_CONTAINER_SELECTOR) ?? document.body
					}
				});
			},
			applyText() {
				if (this.replaceImplied) {
					return phrase$3('DISK_RESTRICTIONS_SETTINGS_QUOTA_EDIT_SUBMIT');
				}
				if (this.needsReplace) {
					return main_core.Loc.getMessage('DISK_RESTRICTIONS_SETTINGS_QUOTA_ADD_SUBMIT_REPLACE', {
						'#COUNT#': formatInteger(this.currentPreview?.existingCount ?? 0)
					}) ?? '';
				}
				return phrase$3('DISK_RESTRICTIONS_SETTINGS_QUOTA_ADD_SUBMIT');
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
				return (!this.needsBelowUsage || this.confirmations.belowUsage) && (!this.needsUnknownUsage || this.confirmations.unknownUsage);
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
			formatInteger,
			sizeText(gigabytes) {
				return phrase$3('DISK_RESTRICTIONS_SETTINGS_QUOTA_LIMIT_STAT_SIZE').replace('#SIZE#', formatInteger(gigabytes ?? 0));
			},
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
					confirmReplace: this.replaceImplied || this.needsReplace,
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
				main_core.Dom.attr(input, 'autocomplete', 'off');
				main_core.Dom.attr(input, 'aria-invalid', this.limitError === null ? null : 'true');
				main_core.Dom.attr(input, 'aria-describedby', this.limitError === null ? LIMIT_HINT_ID : `${LIMIT_ERROR_ID} ${LIMIT_HINT_ID}`);
				const footer = this.footer ?? this.$el;
				const retry = main_core.Type.isElementNode(footer) ? footer.querySelector(`[data-testid="${RETRY_TEST_ID}"]`) : null;
				main_core.Dom.attr(retry, 'aria-label', this.hasResult ? main_core.Loc.getMessage('DISK_RESTRICTIONS_SETTINGS_QUOTA_RETRY_FAILED_ARIA', {
					'#COUNT#': formatInteger(this.failures.length)
				}) : null);
				const apply = main_core.Type.isElementNode(footer) ? footer.querySelector(`[data-testid="${APPLY_TEST_ID}"]`) : null;
				main_core.Dom.attr(apply, 'aria-describedby', this.needsReplace ? REPLACE_NOTE_ID : null);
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
				<!-- The wizard puts the choice of employees here: both fields stand in one card. -->
				<div class="disk-restrictions-settings-quota-limit-step__card" data-testid="disk-restrictions-quota-limit-card">
				<slot name="recipients"/>
				<div
					ref="limitField"
					class="disk-restrictions-settings-quota-limit-step__field"
					data-testid="disk-restrictions-quota-limit-field"
				>
					<div class="disk-restrictions-settings-quota-limit-step__label-row">
						<TextSm tag="label" class="disk-restrictions-settings-quota-limit-step__label" :for="limitInputId">
							{{ loc('DISK_RESTRICTIONS_SETTINGS_QUOTA_ADD_LIMIT_LABEL') }}
						</TextSm>
						<BIcon
							v-hint="limitHint"
							class="disk-restrictions-settings-quota-limit-step__hint-icon"
							:name="Outline.QUESTION"
							:size="18"
							color="var(--ui-color-base-4)"
							tabindex="0"
							role="img"
							:aria-label="loc('DISK_RESTRICTIONS_SETTINGS_QUOTA_LIMIT_HINT')"
							data-testid="disk-restrictions-quota-limit-hint-icon"
						/>
					</div>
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
					<visually-hidden :id="limitHintId" data-testid="disk-restrictions-quota-limit-hint">
						{{ loc('DISK_RESTRICTIONS_SETTINGS_QUOTA_LIMIT_HINT') }}
					</visually-hidden>
				</div>
				</div>
				<div
					v-if="totalText !== ''"
					class="disk-restrictions-settings-quota-limit-step__total"
					data-testid="disk-restrictions-quota-limit-total"
				>
					<div class="disk-restrictions-settings-quota-limit-step__stats" aria-hidden="true">
						<div class="disk-restrictions-settings-quota-limit-step__stat">
							<span class="disk-restrictions-settings-quota-limit-step__stat-icon">
								<BIcon :name="Outline.GROUP" :size="20" color="var(--ui-color-accent-main-primary)"/>
							</span>
							<div class="disk-restrictions-settings-quota-limit-step__stat-text">
								<TextXs class="disk-restrictions-settings-quota-limit-step__stat-label">
									{{ loc('DISK_RESTRICTIONS_SETTINGS_QUOTA_LIMIT_STAT_EMPLOYEES') }}
								</TextXs>
								<HeadlineSm data-testid="disk-restrictions-quota-limit-stat-employees">
									{{ formatInteger(count) }}
								</HeadlineSm>
							</div>
						</div>
						<div class="disk-restrictions-settings-quota-limit-step__stat">
							<span class="disk-restrictions-settings-quota-limit-step__stat-icon">
								<BIcon :name="Outline.STORAGE" :size="20" color="var(--ui-color-accent-main-primary)"/>
							</span>
							<div class="disk-restrictions-settings-quota-limit-step__stat-text">
								<TextXs class="disk-restrictions-settings-quota-limit-step__stat-label">
									{{ loc('DISK_RESTRICTIONS_SETTINGS_QUOTA_LIMIT_STAT_EACH') }}
								</TextXs>
								<HeadlineSm data-testid="disk-restrictions-quota-limit-stat-each">
									{{ sizeText(quotaGb) }}
								</HeadlineSm>
							</div>
						</div>
						<div class="disk-restrictions-settings-quota-limit-step__stat">
							<span class="disk-restrictions-settings-quota-limit-step__stat-icon">
								<BIcon :name="Outline.DATABASE" :size="20" color="var(--ui-color-accent-main-primary)"/>
							</span>
							<div class="disk-restrictions-settings-quota-limit-step__stat-text">
								<div class="disk-restrictions-settings-quota-limit-step__stat-label-row">
									<TextXs class="disk-restrictions-settings-quota-limit-step__stat-label">
										{{ loc('DISK_RESTRICTIONS_SETTINGS_QUOTA_LIMIT_STAT_TOTAL') }}
									</TextXs>
									<BIcon
										v-hint="totalNoteHint"
										class="disk-restrictions-settings-quota-limit-step__hint-icon"
										:name="Outline.INFO_CIRCLE"
										:size="16"
										color="var(--ui-color-base-4)"
										tabindex="0"
										role="img"
										:aria-label="loc('DISK_RESTRICTIONS_SETTINGS_QUOTA_LIMIT_TOTAL_NOTE')"
										data-testid="disk-restrictions-quota-limit-total-note-icon"
									/>
							</div>
							<HeadlineSm data-testid="disk-restrictions-quota-limit-stat-total">
								{{ sizeText(count * quotaGb) }}
							</HeadlineSm>
							</div>
						</div>
					</div>
					<visually-hidden>{{ totalText }}</visually-hidden>
					<visually-hidden>{{ loc('DISK_RESTRICTIONS_SETTINGS_QUOTA_LIMIT_TOTAL_NOTE') }}</visually-hidden>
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
				<div
					v-if="needsBelowUsage || needsUnknownUsage"
					class="disk-restrictions-settings-quota-limit-step__confirmations"
				>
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
				</div>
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
				<div v-else class="disk-restrictions-settings-quota-wizard__panel">
				<!-- The replacement is told beside the button that does it, not in the body of the slider. -->
				<div
					v-if="needsReplace"
					id="disk-restrictions-quota-replace-note"
					class="disk-restrictions-settings-quota-wizard__note"
					data-testid="disk-restrictions-quota-limit-replace"
				>
					<BIcon :name="Outline.INFO_CIRCLE" :size="18" color="var(--ui-color-base-3)" aria-hidden="true"/>
					<TextSm>{{ replaceText }}</TextSm>
				</div>
				<div class="disk-restrictions-settings-quota-wizard__actions">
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

	const QUOTA_SNAPSHOT_ENTITY = 'disk-quota-department-snapshot';
	const USER_ENTITY = 'user';
	const DEPARTMENT_ENTITY = 'department';
	const FLAT_POSTFIX = ':F';
	function quotaSelectorEntities(departmentsAvailable) {
		const userEntity = {
			id: USER_ENTITY,
			options: {
				intranetUsersOnly: false,
				emailUsers: false,
				inviteEmployeeLink: false,
				inviteGuestLink: false
			}
		};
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
			return toDepartmentAddressee(item);
		}
		return null;
	}
	function toQuotaPreselected(addressee) {
		if (addressee.type === 'department-snapshot') {
			return [QUOTA_SNAPSHOT_ENTITY, addressee.id];
		}
		if (addressee.type === 'user') {
			return [USER_ENTITY, addressee.id];
		}
		return addressee.includeNested ? [DEPARTMENT_ENTITY, addressee.id] : [DEPARTMENT_ENTITY, `${addressee.id}${FLAT_POSTFIX}`];
	}
	function toDepartmentAddressee(item) {
		const rawId = String(item.getId());
		const isFlat = rawId.endsWith(FLAT_POSTFIX);
		const id = toWholeId(isFlat ? rawId.slice(0, -FLAT_POSTFIX.length) : item.getId());
		return id === null ? null : {
			type: 'department',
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

	const SELECTOR_EXTENSION = 'ui.entity-selector';
	const SELECTOR_ID = 'disk-restrictions-quota-recipients-selector';
	const SELECTOR_CONTEXT = 'DISK_RESTRICTIONS_QUOTA';
	const INPUT_ID = 'disk-restrictions-quota-recipients-input';
	const COUNT_ID = 'disk-restrictions-quota-recipients-count';
	const NOTICE_ID = 'disk-restrictions-quota-recipients-notice';
	const OVERLAP_ID = 'disk-restrictions-quota-recipients-overlap';
	const QuotaRecipientsStep = ui_vue3.defineComponent({
		name: 'DiskRestrictionsSettingsQuotaRecipientsStep',
		components: {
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
				inputId: INPUT_ID,
				countId: COUNT_ID,
				overlapId: OVERLAP_ID,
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
				const described = [this.notice === null ? null : NOTICE_ID, COUNT_ID, this.selection.hasOverlap ? OVERLAP_ID : null].filter(id => id !== null);
				main_core.Dom.attr(textBox, 'aria-describedby', described.join(' '));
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
				<!-- A repeated choice is a remark on the count, not a warning of its own. -->
				<Text2Xs
					v-if="selection.hasOverlap"
					:id="overlapId"
					class="disk-restrictions-settings-quota-recipients-step__count"
					data-testid="disk-restrictions-quota-recipients-overlap"
				>
					{{ loc('DISK_RESTRICTIONS_SETTINGS_QUOTA_RECIPIENTS_OVERLAP') }}
				</Text2Xs>
			</div>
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
				return getRootRuntime().loadExtension(LAYOUT_EXTENSION).then(async extension => {
					const {
						Layout
					} = extension;
					const layout = await Layout.createContent({
						extensions: ['disk.restrictions-settings'],
						title,
						content: () => content,
						buttons: () => [footer],
						design: {
							section: false,
							alignButtonsLeft: true
						}
					});
					main_core.Dom.addClass(layout, 'disk-restrictions-settings-quota-wizard-layout');
					return layout;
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
			QuotaRecipientsStep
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
				<div
					class="disk-restrictions-settings-quota-wizard__section"
					data-testid="disk-restrictions-quota-wizard-section-2"
				>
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
					>
						<template #recipients>
							<div
								v-if="!hasFailures"
								class="disk-restrictions-settings-quota-wizard__section"
								data-testid="disk-restrictions-quota-wizard-section-1"
							>
								<QuotaRecipientsStep
									ref="recipients"
									:selection="selection"
									:departmentsAvailable="departmentsAvailable"
									:locked="isApplying"
									@pending="isResolving = $event"
								/>
							</div>
						</template>
					</QuotaLimitStep>
				</div>
			</template>
		</div>
	`
	});
	function phrase$1(code) {
		return main_core.Loc.getMessage(code) ?? '';
	}

	const GRID_PAGE_SIZE = 50;
	const AVATAR_SIZE = 36;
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
			HeadlineXl: ui_system_typography_vue.HeadlineXl,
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
				drawInitials(this.$refs.gridSlot);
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
				<HeadlineXl tag="h1" data-testid="disk-restrictions-quota-title">
					{{ loc('DISK_RESTRICTIONS_SETTINGS_QUOTA_TITLE') }}
				</HeadlineXl>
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
	function drawInitials(slot) {
		if (!main_core.Type.isElementNode(slot)) {
			return;
		}
		slot.querySelectorAll('[data-quota-avatar-name]').forEach(node => {
			if (node.childElementCount > 0) {
				return;
			}
			new ui_avatar.AvatarRound({
				size: AVATAR_SIZE,
				userName: node.dataset.quotaAvatarName ?? ''
			}).renderTo(node);
		});
	}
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
			HeadlineXl: ui_system_typography_vue.HeadlineXl,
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
			<HeadlineXl
				v-if="showTitle"
				:id="titleId"
				class="disk-restrictions-settings-section-rail__title"
				data-testid="disk-restrictions-rail-title"
			>
				{{ title }}
			</HeadlineXl>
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
			presetMap: mapPresetMapToModel(answer.presetMap)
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

	const App = ui_vue3.defineComponent({
		name: 'DiskRestrictionsSettingsApp',
		components: {
			Alert: ui_system_alert_vue.Alert,
			BLine: ui_system_skeleton_vue.BLine,
			FormatsSection,
			HeadlineXl: ui_system_typography_vue.HeadlineXl,
			QuotaSection,
			SectionRail,
			TextXs: ui_system_typography_vue.TextXs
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
				AlertDesign: ui_system_alert.AlertDesign
			};
		},
		data() {
			return {
				sections: new Sections(this.availableSections, this.initialSection),
				policy: new FormatPolicy(),
				errorMessage: null,
				saveFailure: null,
				isSaving: false,
				isPolicyRequested: false,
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
			hasUnsavedChanges() {
				return this.policy.isDirty();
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
				hasUnsavedChanges: () => this.hasUnsavedChanges,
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
				try {
					const [errorMessage, loaded] = await loadFormatPolicy();
					this.errorMessage = errorMessage;
					if (loaded === null) {
						return;
					}
					this.policy.setPresetMap(loaded.presetMap);
					this.policy.applySnapshot(loaded.policy);
				} catch {
					this.errorMessage = phrase('DISK_RESTRICTIONS_SETTINGS_LOAD_ERROR');
				}
			},
			presetTitle(id) {
				const preset = this.policy.presetMap.find(candidate => candidate.id === id);
				return preset === undefined || preset.title === '' ? id : preset.title;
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
				const previous = this.policy.snapshot;
				this.policy.applySnapshot(snapshot);
				if (previous !== null && (previous.blockNoExtension !== snapshot.blockNoExtension || !holdsSameItems(previous.extensions, snapshot.extensions))) {
					ui_analytics.sendData({
						tool: 'files',
						category: 'restrictions',
						event: 'save_restriction',
						type: 'upload_format',
						status: 'success',
						p1: this.policy.isEmpty() ? 'action_clear' : 'action_apply'
					});
				}
				ui_notification.Center.notify({
					content: phrase('DISK_RESTRICTIONS_SETTINGS_SAVE_SUCCESS')
				});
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
					<!-- Once the policy is read, the section draws the head itself, with the card under it. -->
					<div
						v-if="isLoading || errorMessage !== null"
						class="disk-restrictions-settings__head"
						data-testid="disk-restrictions-formats-head-box"
					>
						<HeadlineXl tag="h1" data-testid="disk-restrictions-formats-title">
							{{ loc('DISK_RESTRICTIONS_SETTINGS_FORMATS_TITLE') }}
						</HeadlineXl>
						<TextXs
							class="disk-restrictions-settings__subtitle"
							data-testid="disk-restrictions-formats-subtitle"
						>
							{{ loc('DISK_RESTRICTIONS_SETTINGS_FORMATS_SECTION_SUBTITLE') }}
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
						<FormatsSection
							:policy="policy"
							:isSaving="isSaving"
							:canSave="hasUnsavedChanges"
							:failureText="saveFailureText"
							@saveGlobal="handleSave"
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

})(this.BX.Disk = this.BX.Disk || {}, BX.Vue3, BX.Vue3.Mixins, BX, BX.UI.Analytics, BX.UI.Notification, BX.UI.System.Alert, BX.UI.System.Alert.Vue, BX.UI.System.Skeleton.Vue, BX.UI.System.Typography.Vue, BX, BX.UI.System.Checkbox.Vue, BX.UI.System.Checkbox, BX.Vue3.Components, BX.UI.Accessibility, BX.UI.IconSet, BX.UI.System.Chip.Vue, BX.UI.System.Illustration, window, BX.Event, BX.SidePanel, BX.UI, BX.UI.System.Typography, BX.UI, BX.UI.System, BX.UI.Vue3.Components, BX.UI.System.Input.Vue, BX.Vue3.Directives);
//# sourceMappingURL=restrictions-settings.bundle.js.map

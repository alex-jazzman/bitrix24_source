import { Browser, Dom, Event, Loc, Runtime, Tag, Text } from 'main.core';
import { type BaseEvent } from 'main.core.events';
import { defineComponent, type PropType } from 'ui.vue3';
import { FocusNavigator, LiveAnnouncer } from 'ui.a11y';
import { type Dialog, type DialogOptions, type Item, type TagSelector, type TagItem } from 'ui.entity-selector';
import { Outline } from 'ui.icon-set.api.vue';
import { Chip, ChipDesign, ChipSize } from 'ui.system.chip.vue';
import { IllustrationName } from 'ui.system.illustration';
import { AirButtonStyle, Button as UiButton, ButtonSize } from 'ui.vue3.components.button';
import 'ui.icon-set.outline';

import { normalizeExtension, type FormatPolicy } from '../../model/format-policy/format-policy';
import { type FormatPreset } from '../../model/format-policy/types';
import { parseExtensionList } from '../format-input/parse-extensions';

import './format-picker.css';

const GLOBAL_PREFIX = 'global';
const FORMAT_ENTITY = 'disk-format';
const PRESET_ENTITY = 'disk-format-preset';
// Every preset is a tab of the list, and its formats are chosen inside it one by one.
const PRESET_TAB_PREFIX = 'preset-';

// The composition of a preset is a hint under its title, not a list to read through.
const PRESET_PREVIEW_LIMIT = 5;

const SEARCH_DELAY = 200;
const SELECTOR_EXTENSION = 'ui.entity-selector';
const PRESET_SEPARATOR = ' · ';

type Avatar = { icon: string, iconColor: string, bgColor: string };
type SelectorExtension = { TagSelector: typeof TagSelector };

// Avatars as the design system draws an icon on a backing: a circle of the colour and a white icon.
// Such a circle stays seen on a blue tag and on a checked row of the list alike.
const AVATAR_ICON_COLOR = 'var(--ui-color-base-white-fixed)';

// A format of no preset is one the administrator named by hand: a plain file of its own colour.
const ITEM_AVATAR: Avatar = {
	icon: Outline.FILE,
	iconColor: AVATAR_ICON_COLOR,
	bgColor: 'var(--ui-color-accent-main-warning)',
};

// A preset is drawn by what its files are; an unknown one falls back to a plain file.
const PRESET_AVATARS: { [presetId: string]: Avatar } = {
	executables: {
		icon: Outline.APPS,
		iconColor: AVATAR_ICON_COLOR,
		bgColor: 'var(--ui-color-accent-main-primary)',
	},
	video: {
		icon: Outline.VIDEO_RECORD,
		iconColor: AVATAR_ICON_COLOR,
		bgColor: 'var(--ui-color-accent-soft-element-violet)',
	},
	archive: {
		icon: Outline.BOX_WITH_LID,
		iconColor: AVATAR_ICON_COLOR,
		bgColor: 'var(--ui-color-base-3)',
	},
};

type ItemOptions = {
	id: string,
	entityId: string,
	title: string,
	subtitle?: string,
	avatarOptions?: Avatar,
	tabs: string[],
	selected: boolean,
};

/**
 * The forbidden formats as the tags of the design system are: the list of the policy stands as tags
 * of the tag selector, with "+ Add" after them, and its list offers the presets in tabs, finds the
 * known formats by the search, with what is typed added when nothing matches. Every step goes to the
 * policy at once, which alone decides what the resulting list becomes; the marks of the list are then
 * brought in line with it, and the tags follow the marks by themselves.
 */
export const FormatPicker = defineComponent({
	name: 'DiskRestrictionsSettingsFormatPicker',
	components: {
		Chip,
		UiButton,
	},
	props: {
		policy: {
			type: Object as PropType<FormatPolicy>,
			required: true,
		},
		selectorClass: {
			type: Function as unknown as PropType<typeof TagSelector | null>,
			default: null,
		},
		/**
		 * The global rule and the editor of a private rule each have a field of their own on one page.
		 * The global one keeps the test ids of the first version, which the scenarios still look for.
		 */
		testIdPrefix: {
			type: String,
			default: GLOBAL_PREFIX,
		},
		// The card of the global rule puts the clearing in the row of its own save, by clearAll().
		withClear: {
			type: Boolean,
			default: true,
		},
		disabled: {
			type: Boolean,
			default: false,
		},
		// The rule is being saved: the list takes no edits, yet looks as it did, with no flicker.
		busy: {
			type: Boolean,
			default: false,
		},
	},
	// The selector reads through private fields of its own and stays out of the reactive state.
	setup(): {
		AirButtonStyle: typeof AirButtonStyle,
		ButtonSize: typeof ButtonSize,
		ChipDesign: typeof ChipDesign,
		ChipSize: typeof ChipSize,
		searchTimer: ReturnType<typeof setTimeout> | undefined,
		selector: TagSelector | null,
		picker: Dialog | null,
		isSyncing: boolean,
		isPointerInPicker: boolean,
		isNavigatingResults: boolean,
		}
	{
		return {
			AirButtonStyle,
			ButtonSize,
			ChipDesign,
			ChipSize,
			searchTimer: undefined,
			selector: null,
			picker: null,
			isSyncing: false,
			isPointerInPicker: false,
			isNavigatingResults: false,
		};
	},
	data()
	{
		return {
			hasSelector: this.selectorClass !== null,
			isLoadingSelector: false,
			hasSelectorError: false,
			isPickerShown: false,
		};
	},
	computed: {
		isLocked(): boolean
		{
			return this.disabled || this.busy;
		},
		isEmpty(): boolean
		{
			return this.policy.extensions.length === 0;
		},
		previewTags(): { extension: string, avatar: Avatar }[]
		{
			return this.policy.extensions.map((extension) => ({ extension, avatar: this.avatarOf(extension) }));
		},
	},
	watch: {
		disabled(isDisabled: boolean): void
		{
			this.selector?.setLocked(isDisabled);
		},
		busy(isBusy: boolean): void
		{
			const input = this.textBox();
			if (input)
			{
				input.readOnly = isBusy;
			}
		},
		'policy.snapshot'(): void
		{
			this.syncPicker(false);
		},
	},
	mounted(): void
	{
		if (this.selectorClass)
		{
			this.buildSelector(this.selectorClass);
		}
	},
	beforeUnmount(): void
	{
		this.destroySelector();
	},
	methods: {
		testId(name: string): string
		{
			return this.testIdPrefix === GLOBAL_PREFIX
				? `disk-restrictions-formats-${name}`
				: `disk-restrictions-formats-${this.testIdPrefix}-${name}`;
		},
		textBox(): HTMLInputElement | null
		{
			return this.selector?.getTextBox() ?? null;
		},
		// What is typed lives in the search line of the selector alone: the selector clears it itself.
		typed(): string
		{
			return this.textBox()?.value ?? '';
		},
		setTyped(value: string): void
		{
			const textBox = this.textBox();
			if (textBox && textBox.value !== value)
			{
				textBox.value = value;
			}
		},
		async openEditor(): Promise<void>
		{
			if (this.isLocked || this.isLoadingSelector)
			{
				return;
			}

			this.isLoadingSelector = true;
			this.hasSelectorError = false;

			const host = this.$refs.selectorHost as HTMLElement;
			const doc = host.ownerDocument;
			const focusAtStart = doc.activeElement;
			const loading = Runtime.loadExtension(SELECTOR_EXTENSION) as unknown as Promise<SelectorExtension>;
			const extension = await loading.catch((): null => null);
			this.isLoadingSelector = false;
			if (extension === null)
			{
				this.hasSelectorError = true;

				return;
			}

			if (this.$refs.selectorHost !== host)
			{
				return;
			}

			const preview = this.$refs.preview as HTMLElement;
			const shouldOpen = doc.activeElement === focusAtStart || preview.contains(doc.activeElement);
			const selector = this.buildSelector(extension.TagSelector);
			this.hasSelector = true;
			await this.$nextTick();

			if (shouldOpen && this.selector === selector && !this.isLocked)
			{
				selector.getAddButtonLink().click();
			}
		},
		buildSelector(Selector: typeof TagSelector): TagSelector
		{
			const add = phrase('DISK_RESTRICTIONS_SETTINGS_FORMATS_ADD');
			const selector = new Selector({
				id: `disk-restrictions-settings-formats-${this.testIdPrefix}-${Text.getRandom(8).toLowerCase()}`,
				multiple: true,
				locked: this.disabled,
				addButtonCaption: add,
				addButtonCaptionMore: add,
				placeholder: phrase('DISK_RESTRICTIONS_SETTINGS_FORMATS_INPUT_PLACEHOLDER'),
				// The field shows its tags and "+ Add"; the search line appears on the press of it and stays,
				// so that what is typed survives a press into the list.
				textBoxAutoHide: false,
				events: {
					onBeforeTagAdd: (event: BaseEvent): void => this.handleBeforeTagAdd(event),
					onTagAdd: (event: BaseEvent): void => this.markTag(event.getData().tag as TagItem),
					onBeforeTagRemove: (event: BaseEvent): void => {
						if (this.isLocked)
						{
							event.preventDefault();
						}
					},
					onKeyDown: (event: BaseEvent): void => this.handleKeydown(event),
					onMetaEnter: (): void => {
						const picker = this.picker;
						if (picker && picker.getActiveTab() === picker.getSearchTab())
						{
							this.addTypedFormat();
						}
					},
				},
				dialogOptions: this.dialogOptions() as unknown as DialogOptions,
			});

			this.selector = selector;
			this.picker = selector.getDialog();
			this.syncPicker(false);
			selector.renderTo(this.$refs.selectorHost as HTMLElement);
			const input = selector.getTextBox();
			input.setAttribute('aria-label', phrase('DISK_RESTRICTIONS_SETTINGS_FORMATS_INPUT_LABEL'));
			input.readOnly = this.busy;
			Event.bind(input, 'input', this.handleInput, { capture: true });
			Event.bind(input, 'paste', this.handlePaste);
			Event.bind(document, 'pointerdown', this.handleDocumentPointerDown, { capture: true });
			Event.bind(document, 'focusout', this.handleFocusOut, { capture: true });
			Event.bind(document, 'click', this.handleTabClick, { capture: true });

			return selector;
		},
		destroySelector(): void
		{
			const selector = this.selector;
			if (selector === null)
			{
				return;
			}

			clearTimeout(this.searchTimer);
			Event.unbind(document, 'pointerdown', this.handleDocumentPointerDown, { capture: true });
			Event.unbind(document, 'focusout', this.handleFocusOut, { capture: true });
			Event.unbind(document, 'click', this.handleTabClick, { capture: true });
			const input = selector.getTextBox();
			Event.unbind(input, 'input', this.handleInput, { capture: true });
			Event.unbind(input, 'paste', this.handlePaste);
			selector.clearTextBox();
			selector.lock();
			this.picker?.destroy();
			this.picker = null;
			this.selector = null;
			this.isPickerShown = false;
			this.isPointerInPicker = false;
			this.isNavigatingResults = false;
			Dom.remove(selector.getOuterContainer());
		},
		// Written as the dialog reads it at run time: its declared types ask for more than it needs.
		dialogOptions(): { [key: string]: unknown }
		{
			const field = this.$refs.field as HTMLElement;

			const shortcut = Browser.isMac() ? '⌘+Enter' : 'Ctrl+Enter';
			const label = Tag.render`<span class="ui-selector-search-footer-label"></span>`;
			const footer = Tag.render`
				<button type="button" class="ui-selector-search-footer" onclick="${this.addTypedFormat}">
					<span class="ui-selector-search-footer-box">${label}</span>
					<span class="ui-selector-search-footer-cmd">${shortcut}</span>
				</button>
			`;

			return {
				id: `disk-restrictions-settings-formats-${this.testIdPrefix}-${Text.getRandom(8).toLowerCase()}`,
				targetNode: field,
				width: Math.min(Math.max(field.offsetWidth, 360), 560),
				height: 280,
				offsetAnimation: false,
				dropdownMode: true,
				hideOnSelect: false,
				// Avoid clearing the input in an asynchronous post-show focus.
				popupOptions: {
					className: 'disk-restrictions-settings-format-picker-popup',
					animation: false,
					focusTrap: {
						initialFocus: false,
						restoreFocus: false,
						startBoundary: () => this.leavePickerByTab(true),
						endBoundary: () => this.leavePickerByTab(false),
					},
				},
				entities: [
					{ id: PRESET_ENTITY, itemOptions: { default: { avatarOptions: ITEM_AVATAR } } },
					{ id: FORMAT_ENTITY, itemOptions: { default: { avatarOptions: ITEM_AVATAR } } },
				],
				tabs: this.buildTabs(),
				items: this.buildItems(),
				searchTabOptions: {
					footer,
					footerOptions: { containerClass: 'disk-restrictions-settings-format-picker-footer' },
					stubOptions: {
						title: phrase('DISK_RESTRICTIONS_SETTINGS_FORMATS_PICKER_EMPTY_TITLE'),
						subtitle: phrase('DISK_RESTRICTIONS_SETTINGS_FORMATS_PICKER_EMPTY_TEXT'),
						icon: emptySearchPicture(),
						iconOpacity: 100,
					},
				},
				events: {
					'Item:onBeforeSelect': (event: BaseEvent): void => this.guardChoice(event),
					'Item:onBeforeDeselect': (event: BaseEvent): void => this.guardChoice(event),
					'Item:onSelect': (event: BaseEvent): void => this.handleSelect(event.getData().item as Item),
					'Item:onDeselect': (event: BaseEvent): void => this.handleDeselect(event.getData().item as Item),
					'Tab:onSelect': (event: BaseEvent): void => {
						if (event.getData().tab.getId().startsWith(PRESET_TAB_PREFIX))
						{
							clearTimeout(this.searchTimer);
						}
					},
					onSearch: (event: BaseEvent): void => {
						label.textContent = Loc.getMessage('DISK_RESTRICTIONS_SETTINGS_FORMATS_PICKER_CREATE', {
							'#EXTENSION#': event.getData().query,
						}) ?? '';
					},
					onShow: (): void => {
						this.isPickerShown = true;
					},
					onHide: (): void => {
						clearTimeout(this.searchTimer);
						this.isPickerShown = false;
						this.isPointerInPicker = false;
						this.isNavigatingResults = false;
					},
				},
			};
		},
		addTypedFormat(): void
		{
			if (this.isLocked)
			{
				return;
			}

			this.commitQuery();
			this.selector?.focusTextBox();
		},
		// A preset is no tag of its own: choosing it brings its formats, which are the tags.
		handleBeforeTagAdd(event: BaseEvent): void
		{
			if ((event.getData().tag as TagItem).getEntityId() === PRESET_ENTITY)
			{
				event.preventDefault();
			}
		},
		// The tag keeps the test id of the pill it replaced, and says what its removal does.
		markTag(tag: TagItem): void
		{
			const extension = String(tag.getId());
			const container = tag.getContainer();
			Dom.attr(container, 'data-testid', this.testId(`chip-${extension}`));
			Dom.attr(tag.getContentContainer(), 'aria-label', this.removeLabel(extension));
		},
		// While the rule is saved the list stays as it is: no mark of it changes by hand.
		guardChoice(event: BaseEvent): void
		{
			if (this.isLocked && !this.isSyncing)
			{
				event.preventDefault();
			}
		},
		handleInput(event: globalThis.Event): void
		{
			// The dialog's deferred input handler can reopen it after Escape.
			event.stopImmediatePropagation();
			clearTimeout(this.searchTimer);
			this.isNavigatingResults = false;
			if (this.isLocked)
			{
				this.clearQuery();

				return;
			}

			const value = this.typed();
			const lastSeparator = value.lastIndexOf(',');
			if (lastSeparator >= 0)
			{
				this.addExtensions(parseExtensionList(value.slice(0, lastSeparator + 1)));
			}

			this.setTyped(value.slice(lastSeparator + 1).trimStart());
			this.searchTimer = setTimeout(() => {
				if (this.picker?.isOpen())
				{
					this.picker.search(this.typed());
					this.picker.adjustPosition();
				}
			}, SEARCH_DELAY);
		},
		handlePaste(event: ClipboardEvent): void
		{
			const pasted = event.clipboardData?.getData('text/plain') ?? '';
			if (this.isLocked || !pasted.includes(','))
			{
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
		handleKeydown(event: BaseEvent): void
		{
			const { key } = event.getData().event as KeyboardEvent;
			if (this.isLocked)
			{
				return;
			}

			const picker = this.picker;
			const isSearching = picker !== null && picker.getActiveTab() === picker.getSearchTab();
			if (isSearching && (key === 'ArrowDown' || key === 'ArrowUp'))
			{
				this.isNavigatingResults = true;
			}

			const query = this.typed().trim();
			if (key === 'Enter' && query !== '')
			{
				if (
					isSearching
					&& this.isNavigatingResults
					&& picker.getFocusedNode() !== null
					&& picker.getSearchTab().getLastSearchQuery()?.getQuery() === query.replaceAll(/\s\s+/g, ' ')
				)
				{
					return;
				}

				event.stopImmediatePropagation();
				this.commitQuery();

				return;
			}

			// The last tag goes by Backspace in an empty field, as in any field of tags.
			if (key === 'Backspace' && this.typed() === '' && !this.isEmpty)
			{
				this.remove(this.policy.extensions[this.policy.extensions.length - 1]);
			}
		},
		commitQuery(keepPickerOpen: boolean = true): void
		{
			const query = this.typed();
			if (this.isLocked || query.trim() === '')
			{
				return;
			}

			this.addExtensions(parseExtensionList(query), keepPickerOpen);
			this.clearQuery(keepPickerOpen);
		},
		isInPopup(target: EventTarget | null): boolean
		{
			const picker = this.picker;

			return target instanceof Node
				&& picker?.isOpen() === true
				&& (
					picker.getPopup().getPopupContainer().contains(target)
					|| (target instanceof Element
						&& target.getAttribute('data-focus-trap') === picker.getFocusTrap()?.getId())
				);
		},
		isInField(target: EventTarget | null): boolean
		{
			return target instanceof Node && (this.$refs.field as HTMLElement).contains(target);
		},
		handleDocumentPointerDown(event: PointerEvent): void
		{
			this.isPointerInPicker = this.isInPopup(event.target);
			if (!this.isPointerInPicker && !this.isInField(event.target))
			{
				this.commitQuery(false);
			}
		},
		handleFocusOut(event: FocusEvent): void
		{
			const { target, relatedTarget } = event;
			if (
				(!this.isInField(target) && !this.isInPopup(target))
				|| this.isInField(relatedTarget)
				|| this.isInPopup(relatedTarget)
				|| (relatedTarget === null && this.isPointerInPicker)
			)
			{
				return;
			}

			this.commitQuery(false);
		},
		leavePickerByTab(backwards: boolean): HTMLElement | null
		{
			const input = this.textBox();
			if (input === null)
			{
				return null;
			}

			const options = {
				from: input,
				accept: (element: HTMLElement): boolean => element === input
					|| (!this.isInField(element) && !this.isInPopup(element)),
			};
			const { body } = input.ownerDocument;
			const next = backwards ? FocusNavigator.getPrevious(body, options) : FocusNavigator.getNext(body, options);
			if (next === null)
			{
				return input;
			}

			this.commitQuery(false);
			if (this.picker?.isOpen())
			{
				this.picker.hide();
			}

			return next;
		},
		handleTabClick(event: MouseEvent): void
		{
			const { target } = event;
			// Clicking the active tab does not emit Tab:onSelect.
			if (target instanceof Element && target.closest('[role="tab"]') && this.isInPopup(target))
			{
				clearTimeout(this.searchTimer);
			}
		},
		clearQuery(resetSearch: boolean = true): void
		{
			clearTimeout(this.searchTimer);
			this.isNavigatingResults = false;
			this.selector?.clearTextBox();
			if (resetSearch && this.picker?.isOpen())
			{
				this.picker.search('');
			}
		},
		// A tab per preset, marked by the picture of the preset; the first one is open at the start.
		buildTabs(): Object[]
		{
			return this.policy.presetMap.map((preset: FormatPreset): Object => ({
				id: presetTabId(preset.id),
				title: preset.title === '' ? this.describeComposition(preset) : preset.title,
				icon: (PRESET_AVATARS[preset.id] ?? ITEM_AVATAR).icon,
			}));
		},
		// The marks are set by syncPicker() in the order of the list, so that the tags follow it.
		buildItems(): ItemOptions[]
		{
			const presets = this.policy.presetMap.map((preset: FormatPreset): ItemOptions => {
				const composition = this.describeComposition(preset);
				// A portal without the phrase of the language answers with an empty title.
				const title = preset.title === '' ? composition : preset.title;

				const avatar = PRESET_AVATARS[preset.id];

				return {
					id: preset.id,
					entityId: PRESET_ENTITY,
					title,
					subtitle: title === composition ? '' : composition,
					...(avatar ? { avatarOptions: avatar } : {}),
					// The preset heads its own tab: one press takes all its formats at once.
					tabs: [presetTabId(preset.id)],
					selected: false,
				};
			});

			const known = new Set<string>();
			this.policy.presetMap.forEach((preset: FormatPreset) => {
				preset.extensions.forEach((extension) => known.add(normalizeExtension(extension)));
			});
			this.policy.extensions.forEach((extension) => known.add(extension));

			return [...presets, ...[...known].map((extension) => ({ ...this.formatItem(extension), selected: false }))];
		},
		// A format wears the avatar of the preset it belongs to; one of no preset is a plain file.
		avatarOf(extension: string): Avatar
		{
			const preset = this.policy.presetMap.find(
				(item: FormatPreset) => PRESET_AVATARS[item.id] !== undefined
					&& item.extensions.some((raw: string) => normalizeExtension(raw) === extension),
			);

			return preset ? PRESET_AVATARS[preset.id] : ITEM_AVATAR;
		},
		formatItem(extension: string): ItemOptions
		{
			const holders = this.policy.presetMap.filter(
				(item: FormatPreset) => item.extensions.some((raw: string) => normalizeExtension(raw) === extension),
			);

			return {
				id: extension,
				entityId: FORMAT_ENTITY,
				title: extension,
				// A format stands in the tab of every preset that holds it; one of no preset is found by the search.
				tabs: holders.map((item: FormatPreset) => presetTabId(item.id)),
				selected: this.policy.extensions.includes(extension),
				// The tag of the format wears the same avatar as its row.
				avatarOptions: this.avatarOf(extension),
			};
		},
		describeComposition(preset: FormatPreset): string
		{
			const shown = preset.extensions.slice(0, PRESET_PREVIEW_LIMIT).join(PRESET_SEPARATOR);
			const rest = preset.extensions.length - PRESET_PREVIEW_LIMIT;
			if (rest <= 0)
			{
				return shown;
			}

			return Loc.getMessage('DISK_RESTRICTIONS_SETTINGS_FORMATS_PRESET_MORE', {
				'#EXTENSIONS#': shown,
				'#COUNT#': String(rest),
			}) ?? '';
		},
		handleSelect(item: Item): void
		{
			if (this.isSyncing)
			{
				return;
			}

			// What was typed served the search and is done with: left in the field, it would be added too.
			const wasSearching = this.typed() !== '';
			if (item.getEntityId() === PRESET_ENTITY)
			{
				const previousCount = this.policy.extensions.length;
				this.policy.selectPreset(String(item.getId()));
				this.syncPresetChange(previousCount);
			}
			else
			{
				this.addExtensions([String(item.getId())]);
			}

			// Leaving the search opens the first tab again: a choice made in a tab keeps that tab open.
			if (wasSearching)
			{
				this.clearQuery();
			}
		},
		// A mark taken off in the list or the cross of a tag: both come here through the list.
		handleDeselect(item: Item): void
		{
			if (this.isSyncing)
			{
				return;
			}

			const id = String(item.getId());
			if (item.getEntityId() === PRESET_ENTITY)
			{
				const previousCount = this.policy.extensions.length;
				this.policy.deselectPreset(id);
				this.syncPresetChange(previousCount);

				return;
			}

			this.policy.removeExtension(id);
			LiveAnnouncer.announce(Loc.getMessage('DISK_RESTRICTIONS_SETTINGS_FORMATS_REMOVED_ANNOUNCE', {
				'#ITEM#': id,
			}) ?? '');
			this.syncPicker();
		},
		syncPresetChange(previousCount: number): void
		{
			const selector = this.selector;
			if (selector === null || Math.abs(this.policy.extensions.length - previousCount) <= 1)
			{
				this.syncPicker();

				return;
			}

			// Let the item finish notifying its dialog before replacing it.
			void this.$nextTick(() => {
				if (this.selector === selector)
				{
					const picker = this.picker;
					const query = picker && picker.getActiveTab() === picker.getSearchTab() ? this.typed() : '';
					this.rebuildSelector(selector, true, query);
				}
			});
		},
		/**
		 * Serves the list and the scenarios alike: what was added is said out loud, since the list
		 * stands away from where it was typed.
		 */
		addExtensions(rawExtensions: string[], keepPickerOpen: boolean = true): void
		{
			if (this.isLocked)
			{
				return;
			}

			const known = new Set(this.policy.extensions);
			this.policy.addExtensions(rawExtensions);

			const added = this.policy.extensions.filter((extension: string) => !known.has(extension));
			if (added.length > 1 && this.selector !== null)
			{
				this.rebuildSelector(this.selector, keepPickerOpen);
			}
			else
			{
				this.syncPicker();
			}

			if (added.length === 0)
			{
				return;
			}

			LiveAnnouncer.announce(Loc.getMessage('DISK_RESTRICTIONS_SETTINGS_FORMATS_ADDED_ANNOUNCE', {
				'#ITEMS#': added.join(', '),
			}) ?? '');
		},
		rebuildSelector(previousSelector: TagSelector, keepPickerOpen: boolean, query: string = ''): void
		{
			const Selector = previousSelector.constructor as typeof TagSelector;
			const wasOpen = keepPickerOpen && !this.isLocked && this.picker?.isOpen();
			const tabId = this.picker?.getActiveTab()?.getId();
			const focusedItem = query !== '' && this.isNavigatingResults
				? this.picker?.getFocusedNode()?.getItem()
				: null
			;

			this.destroySelector();
			const selector = this.buildSelector(Selector);
			const container = selector.getContainer();
			container.scrollTop = container.scrollHeight;

			const picker = this.picker;
			if (!wasOpen || picker === null)
			{
				return;
			}

			selector.getAddButtonLink().click();
			if (query !== '')
			{
				this.setTyped(query);
				picker.search(query);

				const nodes = picker.getItem(focusedItem)?.getNodes();
				const result = nodes && [...nodes].find((node) => node.getTab() === picker.getSearchTab());
				if (result)
				{
					result.focus();
					result.scrollIntoView();
					this.isNavigatingResults = true;
				}
			}
			else if (tabId?.startsWith(PRESET_TAB_PREFIX))
			{
				picker.selectTab(tabId);
			}
		},
		/**
		 * The marks of the list follow the policy: a preset brings its composition, a format taken
		 * away may leave its preset unmarked. The marks are set without events, so the list never
		 * answers its own sync, and the tags follow the marks in the order of the policy.
		 */
		syncPicker(animate: boolean = true): void
		{
			const picker = this.picker;
			if (picker === null)
			{
				return;
			}

			this.isSyncing = true;
			const quiet = { emitEvents: false, animate };

			picker.getItems().forEach((item: Item) => {
				const id = String(item.getId());
				const isOn = item.getEntityId() === PRESET_ENTITY
					? this.policy.presets.includes(id)
					: this.policy.extensions.includes(id);

				if (!isOn && item.isSelected())
				{
					item.deselect(quiet);
				}
			});

			this.policy.extensions.forEach((extension: string) => {
				const item = picker.getItem([FORMAT_ENTITY, extension])
					?? picker.addItem({ ...this.formatItem(extension), selected: false });
				if (!item.isSelected())
				{
					item.select(quiet);
				}
			});

			this.policy.presets.forEach((presetId: string) => {
				const item = picker.getItem([PRESET_ENTITY, presetId]);
				if (item && !item.isSelected())
				{
					item.select(quiet);
				}
			});

			this.isSyncing = false;
		},
		remove(extension: string): void
		{
			if (this.isLocked)
			{
				return;
			}

			this.policy.removeExtension(extension);
			this.syncPicker();

			LiveAnnouncer.announce(Loc.getMessage('DISK_RESTRICTIONS_SETTINGS_FORMATS_REMOVED_ANNOUNCE', {
				'#ITEM#': extension,
			}) ?? '');

			this.textBox()?.focus();
		},
		removePreviewTag(extension: string): void
		{
			if (this.isLocked)
			{
				return;
			}

			const preview = this.$refs.preview as HTMLElement;
			const hadFocus = preview.contains(preview.ownerDocument.activeElement);
			const index = this.policy.extensions.indexOf(extension);
			this.remove(extension);

			if (hadFocus)
			{
				void this.$nextTick(() => {
					const tags = preview.querySelectorAll<HTMLElement>('[role="button"]');
					(tags[index] ?? tags[index - 1] ?? preview.querySelector('button'))?.focus();
				});
			}
		},
		removeLabel(extension: string): string
		{
			return Loc.getMessage('DISK_RESTRICTIONS_SETTINGS_FORMATS_REMOVE_ARIA', { '#EXTENSION#': extension }) ?? '';
		},
		/**
		 * Empties the list at once: every format and every preset goes. Nothing is written until
		 * the rule is saved, so the list read last comes back by leaving without a save.
		 */
		clearAll(): void
		{
			if (this.isLocked || this.isEmpty)
			{
				return;
			}

			this.policy.clearExtensions();
			this.destroySelector();
			this.hasSelector = false;
			void this.$nextTick(() => {
				const preview = this.$refs.preview as HTMLElement | undefined;
				preview?.querySelector('button')?.focus();
			});

			LiveAnnouncer.announce(Loc.getMessage('DISK_RESTRICTIONS_SETTINGS_FORMATS_CLEARED_ANNOUNCE') ?? '');
		},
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
	`,
});

/**
 * The empty search shows the 3D picture of the design system instead of the default one of the
 * picker. The picker takes a picture by its address only, so the address is read from the public
 * class of the illustration rather than spelled out: the layout of its files is not ours to know.
 */
function emptySearchPicture(): string
{
	const probe = Tag.render`<div class="ui-illustration --${IllustrationName.EMPTY_SEARCH}"></div>`;
	Dom.style(probe, { position: 'absolute', visibility: 'hidden' });
	Dom.append(probe, document.body);
	const image = getComputedStyle(probe).backgroundImage;
	Dom.remove(probe);

	return /url\(["']?([^"')]+)["']?\)/.exec(image)?.[1] ?? '';
}

function phrase(code: string): string
{
	return Loc.getMessage(code) ?? '';
}

function presetTabId(presetId: string): string
{
	return `${PRESET_TAB_PREFIX}${presetId}`;
}

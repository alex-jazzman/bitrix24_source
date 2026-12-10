import { Event, Loc, Text, Type } from 'main.core';
import { defineComponent, type PropType } from 'ui.vue3';
import { LiveAnnouncer } from 'ui.a11y';
import { BInput, InputDesign } from 'ui.system.input.vue';
import { BMenu, type MenuItemOptions, type MenuOptions } from 'ui.system.menu.vue';

import { normalizeExtension, type FormatPolicy } from '../../model/format-policy/format-policy';
import { type FormatPreset } from '../../model/format-policy/types';

import { parseExtensionList } from './parse-extensions';

// The composition of a preset is a hint, not a list to read through: the item shows the
// beginning of it and says how much is left.
const PRESET_PREVIEW_LIMIT = 5;

const PRESET_SEPARATOR = ' \u00B7 ';

const GLOBAL_PREFIX = 'global';

// Both option types require every field of their own, so only the ones filled here are picked.
type PresetMenuItem = Pick<MenuItemOptions, 'id' | 'dataset' | 'title' | 'subtitle' | 'isSelected' | 'onClick'>;
type PresetMenuOptions = Partial<Omit<MenuOptions, 'items'>> & { items: PresetMenuItem[] };

/**
 * The field of the section: an extension is typed into it, a preset is chosen from the list under
 * it. Both ways end in the same place - the policy, which alone decides what the resulting list
 * becomes.
 */
export const FormatInput = defineComponent({
	name: 'DiskRestrictionsSettingsFormatInput',
	components: {
		BInput,
		BMenu,
	},
	props: {
		policy: {
			type: Object as PropType<FormatPolicy>,
			required: true,
		},
		// The hint of the card explains what the field takes, so the field points at it.
		hintId: {
			type: String,
			default: '',
		},
		/**
		 * The global rule and the editor of a private rule each have a field of their own on one page.
		 * The global one keeps the test ids of the first version, which the scenarios still look for.
		 */
		testIdPrefix: {
			type: String,
			default: GLOBAL_PREFIX,
		},
		// Part of the ids the field refers to by aria-*, so two fields never point at one node.
		idPrefix: {
			type: String,
			default: GLOBAL_PREFIX,
		},
		disabled: {
			type: Boolean,
			default: false,
		},
	},
	setup(): { InputDesign: typeof InputDesign }
	{
		return { InputDesign };
	},
	data(): {
		value: string,
		isMenuShown: boolean,
		isMenuOpenedByKeyboard: boolean,
		isMenuPointerDown: boolean,
		menuId: string,
		}
	{
		return {
			value: '',
			isMenuShown: false,
			isMenuOpenedByKeyboard: false,
			isMenuPointerDown: false,
			menuId: newMenuId(this.idPrefix),
		};
	},
	computed: {
		menuOptions(): PresetMenuOptions
		{
			const field = this.getField();
			const inputWrapper = this.getInputWrapper();

			return {
				bindElement: inputWrapper ?? undefined,
				/**
				 * The input is the ARIA trigger; the wrapper keeps the visual position and width.
				 */
				width: this.isMenuShown ? inputWrapper?.offsetWidth : undefined,
				/**
				 * The list takes keyboard focus, so it keeps an explicit name of its own.
				 */
				ariaLabel: Loc.getMessage('DISK_RESTRICTIONS_SETTINGS_FORMATS_PRESETS_ARIA') ?? '',
				/**
				 * An open menu holds the focus, and the field would lose the caret in the middle of
				 * typing. The menu takes the focus only when the keyboard asked for the list - that
				 * is the only way its items are reachable without a mouse.
				 */
				focusTrap: this.isMenuOpenedByKeyboard ? undefined : false,
				items: this.presetItems,
			};
		},
		presetItems(): PresetMenuItem[]
		{
			return this.policy.presetMap.map((preset: FormatPreset): PresetMenuItem => {
				const composition = this.describeComposition(preset);
				// A portal without the phrase of the language answers with an empty title, and the
				// composition is then the only thing left to name the preset by.
				const title = preset.title === '' ? composition : preset.title;

				return {
					id: preset.id,
					dataset: { testid: this.testId(`preset-${preset.id}`) },
					title,
					subtitle: title === composition ? '' : composition,
					isSelected: this.policy.presets.includes(preset.id),
					onClick: (): void => this.togglePreset(preset.id),
				};
			});
		},
	},
	watch: {
		isMenuShown(): void
		{
			this.syncListState();
		},
	},
	mounted(): void
	{
		const field = this.getField();
		if (field !== null && this.hintId !== '')
		{
			field.setAttribute('aria-describedby', this.hintId);
		}

		this.syncListState();
		Event.bind(document, 'pointerdown', this.handleDocumentPointerDown);
	},
	unmounted(): void
	{
		Event.unbind(document, 'pointerdown', this.handleDocumentPointerDown);
	},
	updated(): void
	{
		this.syncListState();
	},
	methods: {
		testId(name: string): string
		{
			return formatsTestId(this.testIdPrefix, name);
		},
		getInputWrapper(): HTMLElement | null
		{
			return (this.$refs.input as { $el?: HTMLElement } | undefined)?.$el ?? null;
		},
		getField(): HTMLInputElement | null
		{
			return this.getInputWrapper()?.querySelector('input') ?? null;
		},
		/**
		 * The menu belongs to the field where the administrator stands, so the field is what tells
		 * that a list of presets is there and whether it is open.
		 */
		syncListState(): void
		{
			const field = this.getField();
			if (field === null)
			{
				return;
			}

			const inputWrapper = this.getInputWrapper();
			inputWrapper?.removeAttribute('aria-haspopup');
			inputWrapper?.removeAttribute('aria-expanded');
			inputWrapper?.removeAttribute('aria-controls');

			field.setAttribute('role', 'combobox');
			field.setAttribute('aria-haspopup', 'menu');
			field.setAttribute('aria-expanded', this.isMenuShown ? 'true' : 'false');

			if (this.isMenuShown)
			{
				field.setAttribute('aria-controls', this.menuId);

				return;
			}

			field.removeAttribute('aria-controls');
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
		togglePreset(presetId: string): void
		{
			if (this.policy.presets.includes(presetId))
			{
				this.policy.deselectPreset(presetId);
			}
			else
			{
				this.policy.selectPreset(presetId);
			}

			this.hideMenu();
		},
		/**
		 * A comma finishes an extension: what stands before the last one leaves the field for the
		 * list, what stands after it stays being typed.
		 */
		handleValueChange(value: string): void
		{
			const lastSeparator = value.lastIndexOf(',');

			this.addExtensions(parseExtensionList(value.slice(0, lastSeparator + 1)));
			this.value = normalizeExtension(value.slice(lastSeparator + 1));

			if (value.trim() !== '')
			{
				this.hideMenu();
			}
		},
		/**
		 * The resulting list stands away from the field and the field empties itself, so what has
		 * just joined the list is said out loud - otherwise nothing answers the typing at all.
		 */
		addExtensions(rawExtensions: string[]): void
		{
			// A character without a comma finishes nothing, and there is no list to compare then.
			if (rawExtensions.length === 0)
			{
				return;
			}

			const known = new Set(this.policy.extensions);
			this.policy.addExtensions(rawExtensions);

			const added = this.policy.extensions.filter((extension: string) => !known.has(extension));
			if (added.length === 0)
			{
				return;
			}

			LiveAnnouncer.announce(Loc.getMessage('DISK_RESTRICTIONS_SETTINGS_FORMATS_ADDED_ANNOUNCE', {
				'#ITEMS#': added.join(', '),
			}) ?? '');
		},
		/**
		 * The field shows what the state holds. Normalization can leave the state as it was - a dot
		 * typed on its own is nothing to remember - and the character would stay on the screen alone.
		 */
		handleInput(event: InputEvent): void
		{
			const field = event.target as HTMLInputElement;
			if (field.value !== this.value)
			{
				field.value = this.value;
			}
		},
		handleKeydown(event: KeyboardEvent): void
		{
			if (this.disabled)
			{
				return;
			}

			if (event.key === 'Enter')
			{
				this.commitValue();

				return;
			}

			if (event.key !== 'ArrowDown')
			{
				return;
			}

			event.preventDefault();

			if (this.isMenuShown && !this.isMenuOpenedByKeyboard)
			{
				this.reopenMenuForKeyboard();

				return;
			}

			this.isMenuOpenedByKeyboard = true;
			this.isMenuShown = true;
		},
		/**
		 * A menu opened by the mouse holds no focus, and an open menu is never rebuilt: the list
		 * would stay on the screen deaf to the arrows. So it is raised anew - now as the keyboard
		 * asked for it, with the focus going into the items.
		 */
		reopenMenuForKeyboard(): void
		{
			this.isMenuShown = false;

			void this.$nextTick(() => {
				// The closing list leaves the screen with an animation and holds its name until it
				// is gone, so the one raised now takes a name of its own.
				this.menuId = newMenuId(this.idPrefix);
				// The closing menu resets both flags on its way out, so they are set after it.
				this.isMenuOpenedByKeyboard = true;
				this.isMenuShown = true;
			});
		},
		/**
		 * A pasted list goes to the end as a whole: the field would otherwise keep the last item of
		 * it waiting for a comma the administrator has no reason to type.
		 */
		handlePaste(event: ClipboardEvent): void
		{
			const pasted = event.clipboardData?.getData('text') ?? '';
			if (!pasted.includes(','))
			{
				return;
			}

			event.preventDefault();
			this.addExtensions(parseExtensionList(this.value + pasted));
			this.value = '';
			this.hideMenu();
		},
		handleClick(): void
		{
			if (this.disabled)
			{
				return;
			}

			this.isMenuOpenedByKeyboard = false;
			this.isMenuShown = true;
		},
		handleMenuClose(): void
		{
			this.hideMenu();
		},
		handleDocumentPointerDown(event: PointerEvent): void
		{
			const menu = document.getElementById(this.menuId);

			this.isMenuPointerDown = this.isMenuShown
				&& menu !== null
				&& Type.isDomNode(event.target)
				&& menu.contains(event.target)
			;
		},
		hideMenu(): void
		{
			this.isMenuShown = false;
			this.isMenuOpenedByKeyboard = false;
			this.isMenuPointerDown = false;
		},
		/**
		 * What is typed joins the list on its own as the field is left: the administrator has no
		 * reason to press Enter before going for the save, and an unconfirmed extension would be
		 * lost with nothing said. Leaving for an item of the presets ends the same way - the
		 * extension is added, and the item then does its own work.
		 *
		 * The list raised by the keyboard is the one exception: it takes the focus itself, and
		 * asking for the presets is a step of looking - an extension half-typed stays being typed.
		 */
		handleBlur(): void
		{
			if (this.isMenuOpenedByKeyboard)
			{
				return;
			}

			const shouldHideMenu = !this.isMenuPointerDown;
			this.isMenuPointerDown = false;

			this.commitValue(shouldHideMenu);
		},
		commitValue(shouldHideMenu: boolean = true): void
		{
			const hasValue = this.value.trim() !== '';

			this.addExtensions(parseExtensionList(this.value));
			this.value = '';

			if (hasValue && shouldHideMenu)
			{
				this.hideMenu();
			}
		},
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
	`,
});

// A name for the list of presets: the field refers to it while the list is open.
function newMenuId(idPrefix: string): string
{
	return `disk-restrictions-settings-formats-${idPrefix}-menu-${Text.getRandom(8).toLowerCase()}`;
}

function formatsTestId(prefix: string, name: string): string
{
	return prefix === GLOBAL_PREFIX
		? `disk-restrictions-formats-${name}`
		: `disk-restrictions-formats-${prefix}-${name}`;
}

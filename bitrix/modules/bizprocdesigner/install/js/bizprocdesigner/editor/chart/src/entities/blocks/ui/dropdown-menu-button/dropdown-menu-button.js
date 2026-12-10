import { Event, Text } from 'main.core';
import { FocusMonitor } from 'ui.a11y';
import { hint } from 'ui.vue3.directives.hint';
import './dropdown-menu-button.css';
import { SplitButton } from '../../../../shared/ui';

type DropdownMenuButtonData = {
	isOpen: boolean,
	hintDescriptionId: string,
	menuId: string,
	focusFirstOptionOnShow: boolean,
};

// The caret of the split button: the menu is opened from it, and the focus comes back to it.
const MENU_BUTTON_SELECTOR = '[data-testid="bizprocdesigner-split-button-menu"]';
const MAIN_BUTTON_SELECTOR = '[data-testid="bizprocdesigner-split-button-main"]';
// What the platform draws over the page in a layer of its own: a dialog, a selector, a hint. Such a
// layer stands outside this node and is still not "past the menu" - it is what the menu itself opened.
const POPUP_SELECTOR = '.popup-window';

/**
 * The press that closes the menu is watched for while it goes DOWN to its target and not on the way
 * back. The canvas of the editor stops `mousedown` from bubbling - the nodes drag and select by it - so
 * a press over the canvas never reached the document and the menu stayed open over the scheme the
 * publisher had just clicked. Capture hears the press before any of that: nobody can hide a click on the
 * page from a watcher whose whole job is to notice one.
 */
const CLOSE_WATCH_OPTIONS = { capture: true };

// An item that answers nothing is plain text and takes no focus, so only the controls are walked.
const OPTION_CONTROL_SELECTOR = 'button.editor-chart-dropdown-menu-option__control';
const HELP_LINK_SELECTOR = '[data-testid="bizprocdesigner-dropdown-menu-help-link"]';
const OPTION_WALK_KEYS = new Set(['ArrowDown', 'ArrowUp', 'Home', 'End']);

// @vue/components
export const DropdownMenuButton = {
	name: 'DropdownMenuButton',
	directives: {
		hint,
	},
	components: {
		SplitButton,
	},
	provide(): Object
	{
		return {
			// An item of the menu may be an action of its own, and then the menu it was chosen in has
			// nothing left to show. Only the button owns whether the menu is open.
			dropdownMenu: {
				close: this.closeDropdown,
			},
		};
	},
	props:
	{
		text:
		{
			type: String,
			default: '',
		},
		icon:
		{
			type: String,
			default: '',
		},
		loading:
		{
			type: Boolean,
			default: false,
		},
		style:
		{
			type: String,
			default: null,
		},
		disabled:
		{
			type: Boolean,
			default: false,
		},
		hint:
		{
			type: Object,
			default: null,
		},
		// The menu shown and kept open from outside the button: while it is held, the menu survives a
		// click anywhere on the page.
		keepOpen:
		{
			type: Boolean,
			default: false,
		},
	},
	emits: ['change'],
	data(): DropdownMenuButtonData
	{
		return {
			isOpen: false,
			hintDescriptionId: `editor-chart-dropdown-menu-button-hint-${Text.getRandom()}`,
			menuId: `editor-chart-dropdown-menu-${Text.getRandom()}`,
			focusFirstOptionOnShow: false,
		};
	},
	computed:
	{
		isMenuShown(): boolean
		{
			return this.keepOpen || this.isOpen;
		},
		// A disabled button is skipped by Tab, so the hover-only hint never reaches a keyboard or screen
		// reader user. The same text is rendered off-screen and bound to the button as its description.
		hintDescription(): ?string
		{
			return this.disabled ? (this.hint?.text ?? null) : null;
		},
		describedBy(): ?string
		{
			return this.hintDescription ? this.hintDescriptionId : null;
		},
	},
	watch:
	{
		// After the render: the panel the caret points at has to be in the document by then.
		isMenuShown:
		{
			handler(): void
			{
				this.syncMenuButtonAttributes();

				if (!this.isMenuShown)
				{
					this.focusFirstOptionOnShow = false;
				}
			},
			flush: 'post',
		},
	},
	created(): void
	{
		this.focusLossTimeout = null;
	},
	mounted()
	{
		Event.bind(document, 'mousedown', this.handleClickOutside, CLOSE_WATCH_OPTIONS);
		this.syncMenuButtonAttributes();
	},
	beforeUnmount()
	{
		Event.unbind(document, 'mousedown', this.handleClickOutside, CLOSE_WATCH_OPTIONS);
		clearTimeout(this.focusLossTimeout);
	},
	methods:
	{
		handleMainClick(): void
		{
			// The waiting state of the platform button is drawn, not enforced: it lets the clicks
			// through. A button that already shows an operation running answers no new one.
			if (this.disabled || this.loading)
			{
				return;
			}

			// Starting the operation is the end of choosing it, so the menu goes away - and where the focus
			// goes afterwards is decided here and not left to the browser. The dialogs of the operation
			// return the focus to the element they were opened from, and that element has to be this button:
			// otherwise it is whatever the click happened to leave focused, which differs between browsers
			// and can be an item of a menu that is about to close. closeDropdown() would send the focus back
			// to the caret, so the main button takes it after.
			this.closeDropdown();
			this.$el?.querySelector(MAIN_BUTTON_SELECTOR)?.focus();

			this.$emit('change');
		},
		onToggleDropdown(): void
		{
			if (this.disabled)
			{
				return;
			}

			// A menu held open from outside is not the caret's to take away: the step of the tour points at
			// an item of it. What the caret must not do either is overwrite the choice of the user, so a
			// menu they opened themselves is still open once the hold is over.
			if (this.keepOpen)
			{
				return;
			}

			this.isOpen = !this.isOpen;

			// A panel opened from the keyboard is entered once it is shown, as a menu opened from the keyboard
			// is: otherwise the keyboard stays on the caret and has to find the panel by Tab. A pointer points
			// at an item itself, so a panel opened by it leaves the focus where the click put it.
			this.focusFirstOptionOnShow = this.isOpen
				&& FocusMonitor.Instance.getModalityTracker().getLastModality() === 'keyboard'
			;
		},
		handleClickOutside(event: MouseEvent): void
		{
			// An operation started from the menu runs over it and answers into it: a press past the menu
			// while it is held is not a reason to take the answer away from the publisher.
			if (this.keepOpen)
			{
				return;
			}

			const dropdown = this.$el;
			if (!dropdown || dropdown.contains(event.target))
			{
				return;
			}

			// A window or a list the menu opened lives in a layer of the platform and not inside this
			// node. Working in it is working with the menu and not past it.
			if (event.target instanceof Element && event.target.closest(POPUP_SELECTOR) !== null)
			{
				return;
			}

			this.closeDropdown();
		},
		// The panel belongs to the caret and the main button next to it: a focus that leaves the three of them -
		// by Tab onto the canvas or to another control of the header - takes the panel away, as the header menu
		// goes away. The focus is already outside the panel then, so closing it leaves the focus where the user
		// moved it. A focus that goes nowhere is lost either to another window or tab of the browser, and then
		// the panel is still there to come back to, or to the page itself: only once the browser has settled the
		// focus is it known which of the two it was.
		handleFocusOut(event: FocusEvent): void
		{
			if (!this.isOpen || this.keepOpen)
			{
				return;
			}

			if (event.relatedTarget)
			{
				if (!this.$el?.contains(event.relatedTarget))
				{
					this.closeDropdown();
				}

				return;
			}

			clearTimeout(this.focusLossTimeout);
			this.focusLossTimeout = setTimeout(() => {
				this.focusLossTimeout = null;

				if (!this.isOpen || this.keepOpen || !document.hasFocus())
				{
					return;
				}

				if (!this.$el?.contains(document.activeElement))
				{
					this.closeDropdown();
				}
			});
		},
		// Escape closes the panel from inside it and from the caret it was opened from. The caret keeps the
		// keyboard until the panel has come to its place, so Escape pressed during the animation is meant for
		// the panel as well. Anywhere else in the button the key is left to the page.
		handleKeydown(event: KeyboardEvent): void
		{
			if (event.key !== 'Escape' || !this.isMenuShown)
			{
				return;
			}

			const isOnCaret = Boolean(event.target.closest?.(MENU_BUTTON_SELECTOR));
			if (!isOnCaret && !this.$refs.dropdownMenu?.contains(event.target))
			{
				return;
			}

			// A panel held open from outside is not the keyboard's to take away either.
			if (!this.keepOpen)
			{
				// The press is spent on the panel: the canvas below would drop the selection of a node on it.
				event.preventDefault();
				event.stopPropagation();
				this.closeDropdown();
			}
		},
		// The panel is a disclosure and Tab walks it as the page, item by item and on to the link. The vertical
		// arrows, Home and End are a shortcut over the items on top of that; any other key is left to the browser.
		handleMenuKeydown(event: KeyboardEvent): void
		{
			if (OPTION_WALK_KEYS.has(event.key))
			{
				event.preventDefault();
				this.focusMenuOption(event.key);
			}
		},
		// The walk goes round: past the last item it comes back to the first and the other way. An item
		// refused for now stays in the walk, as it stays in the Tab order - it tells why it is unavailable.
		focusMenuOption(key: string): void
		{
			const menu = this.$refs.dropdownMenu;
			const options: Array<HTMLElement> = menu ? [...menu.querySelectorAll(OPTION_CONTROL_SELECTOR)] : [];
			if (options.length === 0)
			{
				return;
			}

			const last = options.length - 1;
			const current = options.indexOf(document.activeElement);
			const targets = {
				Home: 0,
				End: last,
				ArrowDown: current === -1 || current === last ? 0 : current + 1,
				ArrowUp: current <= 0 ? last : current - 1,
			};

			options[targets[key]].focus({ preventScroll: true });
		},
		// The first item that can be used takes the focus. When every item is refused for now, the first one
		// takes it all the same: it tells why it is unavailable. A panel with no items leaves the link, and a
		// link that is not shown takes no focus - the focus then stays on the caret.
		focusFirstAvailableOption(): void
		{
			const menu = this.$refs.dropdownMenu;
			if (!menu)
			{
				return;
			}

			const options: Array<HTMLElement> = [...menu.querySelectorAll(OPTION_CONTROL_SELECTOR)];
			const target = (
				options.find((option) => option.getAttribute('aria-disabled') !== 'true')
				?? options[0]
				?? menu.querySelector(HELP_LINK_SELECTOR)
			);

			target?.focus({ preventScroll: true });
		},
		// The panel slides in from beyond the right edge of the editor, and the focus waits until it is in its
		// place. An item focused on the way in is off-screen: the browser keeps still for preventScroll, but
		// the cursor of a screen reader follows the focus and scrolls the page to the item itself, and every
		// panel of the editor then slides in anew. Without an animation the transition ends at once and the
		// hook comes all the same. The focus is taken only from the caret: a focus the user has moved in the
		// meantime - into the panel or away from the button - is left where it is.
		handleMenuAfterEnter(): void
		{
			if (!this.focusFirstOptionOnShow)
			{
				return;
			}

			this.focusFirstOptionOnShow = false;

			if (document.activeElement !== this.$el?.querySelector(MENU_BUTTON_SELECTOR))
			{
				return;
			}

			this.focusFirstAvailableOption();
		},
		closeDropdown(): void
		{
			this.returnFocusToMenuButton();
			this.isOpen = false;
			this.focusFirstOptionOnShow = false;
		},
		// The menu goes away together with the item the keyboard stands on - an item of the menu closes it
		// once its own operation is over - so the focus goes back to the caret the menu was opened from
		// instead of falling onto the page. A focus that is already elsewhere is left where the user put it.
		returnFocusToMenuButton(): void
		{
			if (!this.$refs.dropdownMenu?.contains(document.activeElement))
			{
				return;
			}

			this.$el?.querySelector(MENU_BUTTON_SELECTOR)?.focus({ preventScroll: true });
		},
		// The caret shows and hides the panel next to it, and the panel holds more than a list of choices:
		// modes, an operation and a link. So the caret is a disclosure and not a menu button - it tells
		// whether the panel is expanded and which one it is, and announces no popup. The platform builds
		// the caret itself, so the attributes are written onto its element.
		syncMenuButtonAttributes(): void
		{
			const menuButton = this.$el?.querySelector(MENU_BUTTON_SELECTOR);
			if (!menuButton)
			{
				return;
			}

			menuButton.setAttribute(
				'aria-label',
				this.$Bitrix.Loc.getMessage('BIZPROCDESIGNER_EDITOR_PUBLISH_OPTIONS_ARIA_LABEL'),
			);
			menuButton.setAttribute('aria-expanded', this.isMenuShown ? 'true' : 'false');

			if (this.isMenuShown)
			{
				menuButton.setAttribute('aria-controls', this.menuId);
			}
			else
			{
				menuButton.removeAttribute('aria-controls');
			}
		},
	},
	template: `
		<div
			class="editor-chart-dropdown-menu-button"
			v-hint="hint"
			@keydown="handleKeydown"
			@focusout="handleFocusOut"
		>
			<SplitButton
				:text="text"
				:icon="icon"
				:loading="loading"
				:style="style"
				:disabled="disabled"
				:describedBy="describedBy"
				@mainClick="handleMainClick"
				@menuClick="onToggleDropdown"
			/>
			<span
				v-if="hintDescription"
				:id="hintDescriptionId"
				class="editor-chart-dropdown-menu-button__hint-description"
			>{{ hintDescription }}</span>
			<transition name="publish-menu-fade" @after-enter="handleMenuAfterEnter">
				<div v-if="isMenuShown"
					:id="menuId"
					class="editor-chart-dropdown-menu-button__menu-content"
					data-testid="bizprocdesigner-dropdown-menu"
					ref="dropdownMenu"
					@keydown="handleMenuKeydown"
				>
					<ul class="editor-chart-dropdown-menu-button__list">
						<slot/>
					</ul>
					<div class="editor-chart-dropdown-menu-button__footer">
						<a
							href="#"
							class="editor-chart-dropdown-menu-button__help-link"
							data-testid="bizprocdesigner-dropdown-menu-help-link"
						>
							{{ $Bitrix.Loc.getMessage('BIZPROCDESIGNER_EDITOR_PUBLICATION_LINK') }}
						</a>
					</div>
				</div>
			</transition>
		</div>
	`,
};

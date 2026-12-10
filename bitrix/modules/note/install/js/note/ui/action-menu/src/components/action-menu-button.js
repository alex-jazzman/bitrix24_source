import { Event, Loc, Type } from 'main.core';
import { BIcon, Outline } from 'ui.icon-set.api.vue';
import { markRaw, toRaw } from 'ui.vue3';
import { ActionMenuService } from '../services/action-menu-service';

export const ActionMenuButton = {
	name: 'NoteActionMenuButton',
	components: {
		BIcon,
	},
	props: {
		items: {
			type: Array,
			default: null,
		},
		getItems: {
			type: Function,
			default: null,
		},
		menuKey: {
			type: [String, Number],
			default: '',
		},
		popupClass: {
			type: String,
			default: 'note-action-menu',
		},
		size: {
			type: Number,
			default: 24,
		},
		iconName: {
			type: String,
			default: '',
		},
		ariaLabel: {
			type: String,
			default: '',
		},
		testId: {
			type: String,
			default: '',
		},
		// Where the menu popup lives; the document body when not given.
		targetContainer: {
			default: null,
		},
		// A service shared by several buttons: one open menu among them, the owner creates and
		// destroys it. Without it the button keeps a service of its own.
		service: {
			type: Object,
			default: null,
		},
	},
	emits: ['open', 'close'],
	data()
	{
		return {
			expanded: false,
		};
	},
	computed: {
		triggerIcon(): string
		{
			return Type.isStringFilled(this.iconName) ? this.iconName : Outline.MORE_L;
		},
		triggerLabel(): string
		{
			if (Type.isStringFilled(this.ariaLabel))
			{
				return this.ariaLabel;
			}

			return Loc.getMessage('NOTE_ACTION_MENU_TRIGGER_LABEL') || '';
		},
	},
	created()
	{
		this.ownsService = !this.service;
		this.menuService = this.ownsService
			? markRaw(new ActionMenuService({ popupClass: this.popupClass }))
			: markRaw(toRaw(this.service))
		;
		this.escapePressed = false;
		this.onDocumentKeydown = this.onDocumentKeydown.bind(this);
	},
	beforeUnmount()
	{
		// A shared service outlives the button, the menu hanging on it does not.
		if (this.ownsService || this.expanded)
		{
			this.menuService?.destroy?.();
		}

		this.releaseEscape();
		this.menuService = null;
	},
	methods: {
		onClick(event: MouseEvent): void
		{
			event?.stopPropagation?.();

			const target = event?.currentTarget;
			if (!(target instanceof HTMLElement))
			{
				return;
			}

			const items = Type.isFunction(this.getItems) ? this.getItems() : this.items;
			if (!Array.isArray(items) || items.length === 0)
			{
				return;
			}

			const options = {
				key: String(this.menuKey || ''),
				popupClass: this.popupClass,
				// The menu of a button is reached from the keyboard whatever the portal setting of the focus trap:
				// without the trap main.popup leaves the focus on the button, and the arrows reach no item. With
				// it the keyboard lands on the first item, Escape brings the focus back to the button.
				focusTrap: { initialFocus: 'container' },
				onClose: () => this.onMenuClose(),
			};

			if (this.targetContainer)
			{
				options.targetContainer = this.targetContainer;
			}

			this.escapePressed = false;
			this.menuService?.open(this.wrapItems(items), target, options);

			// The same press can just as well have closed an open menu, so the flag is taken
			// from the menu that is there now, not from the intent of the click.
			this.expanded = this.menuService?.isOpen() === true;

			if (this.expanded)
			{
				this.holdEscape();
			}

			this.$emit('open');
		},
		// An item taken leaves the focus on the removed menu, that is on the body: it goes back to the
		// trigger unless the action of the item has moved it on (a dialog, a field).
		wrapItems(items: Array<Object>): Array<Object>
		{
			return items.map((item) => {
				if (item?.separator === true)
				{
					return item;
				}

				return {
					...item,
					onClick: () => {
						if (Type.isFunction(item?.onClick))
						{
							item.onClick();
						}

						this.restoreFocus();
					},
				};
			});
		},
		onMenuClose(): void
		{
			this.expanded = false;
			this.releaseEscape();

			if (this.escapePressed)
			{
				this.escapePressed = false;
				this.restoreFocus();
			}

			this.$emit('close');
		},
		restoreFocus(): void
		{
			const trigger = this.$el;
			if (!(trigger instanceof HTMLElement) || !trigger.isConnected)
			{
				return;
			}

			const active = document.activeElement;
			const isLost = !active
				|| active === document.body
				|| !active.isConnected
				|| Boolean(active.closest?.(`.${this.popupClass}`))
			;

			if (isLost)
			{
				trigger.focus();
			}
		},
		// The Escape of an open menu closes the menu only: the layer under it (the drawer of the
		// sidebar) skips a press already prevented. main.popup closes the menu on keyup.
		onDocumentKeydown(event: KeyboardEvent): void
		{
			if (event.key !== 'Escape' || !this.expanded)
			{
				return;
			}

			event.preventDefault();
			this.escapePressed = true;
		},
		holdEscape(): void
		{
			Event.unbind(document, 'keydown', this.onDocumentKeydown, true);
			Event.bind(document, 'keydown', this.onDocumentKeydown, true);
		},
		releaseEscape(): void
		{
			Event.unbind(document, 'keydown', this.onDocumentKeydown, true);
		},
	},
	// language=Vue
	template: `
		<button
			type="button"
			class="note-action-menu-trigger"
			:aria-label="triggerLabel"
			aria-haspopup="menu"
			:aria-expanded="expanded ? 'true' : 'false'"
			:data-testid="testId || null"
			@click="onClick"
		>
			<BIcon :name="triggerIcon" :size="size" />
		</button>
	`,
};

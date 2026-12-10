import { bind, unbindAll, Dom, Event, Reflection, Text, Type, Uri, Loc } from 'main.core';
import { type BaseEvent } from 'main.core.events';
import { Popup } from 'main.popup';
import { ButtonColor, ButtonIcon, ButtonManager, ButtonStyle, type Button } from 'ui.buttons';
import 'ui.hint';

import { TitleEditor, TitleEditorEvents, type TitleEditorOptions } from './title-editor';
import { ToolbarStar } from './toolbar-star';

export type ToolbarOptions = {
	titleMinWidth?: number;
	titleMaxWidth?: number;
	filterMinWidth?: number;
	filterMaxWidth?: number;
	id?: string;
	target: HTMLElement;
	buttonIds?: string[];
	titleEditor: TitleEditorOptions;
	fullscreenButton?: boolean;
};

export const ToolbarEvents = {
	beforeStartEditing: 'beforeStartEditing',
	startEditing: 'startEditing',
	finishEditing: 'finishEditing',
};

type AirButtonState = {
	button: Button;
	initiallyCollapsed: boolean;
	initialIcon: ?string;
	initialIconMarkup: ?string;
	initialModernIcon: boolean;
	addedIcon: ?string;
	iconBeforeAdded: ?string;
	owned: boolean;
};

type AirButtonSnapshot = {
	state: AirButtonState;
	collapsed: boolean;
	icon: ?string;
	className: string;
	owned: boolean;
	addedIcon: ?string;
	iconBeforeAdded: ?string;
};

export class Toolbar extends Event.EventEmitter
{
	titleMinWidth: number;
	titleMaxWidth: number;
	filterMinWidth: number;
	filterMaxWidth: number;
	id: string;
	toolbarContainer: HTMLElement;
	buttons: Object;
	buttonIds: string[];
	windowWidth: number;
	#copyLinkButton: HTMLElement;
	#fullscreenButton: HTMLElement | null;
	#titleEditor: ?TitleEditor;
	#airButtons: Map<string, AirButtonState>;
	#airResizeFrame: ?number;

	static TitleEditor = TitleEditor;
	static Star = ToolbarStar;

	constructor(options: ToolbarOptions = {})
	{
		super(options);
		this.setEventNamespace('BX.UI.Toolbar');
		this.titleMinWidth = Type.isNumber(options.titleMinWidth) ? options.titleMinWidth : 158;
		this.titleMaxWidth = Type.isNumber(options.titleMaxWidth) ? options.titleMaxWidth : '';

		this.filterMinWidth = Type.isNumber(options.filterMinWidth) ? options.filterMinWidth : 300;
		this.filterMaxWidth = Type.isNumber(options.filterMaxWidth) ? options.filterMaxWidth : 748;

		this.id = Type.isStringFilled(options.id) ? options.id : Text.getRandom();
		this.toolbarContainer = options.target;

		if (!Type.isDomNode(this.toolbarContainer))
		{
			throw new Error('BX.UI.Toolbar: "target" parameter is required.');
		}

		this.titleContainer = this.toolbarContainer.querySelector('.ui-toolbar-title-box');
		this.filterContainer = this.toolbarContainer.querySelector('.ui-toolbar-filter-box');
		this.filterButtons = this.toolbarContainer.querySelector('.ui-toolbar-filter-buttons');
		this.rightButtons = this.toolbarContainer.querySelector('.ui-toolbar-right-buttons');
		this.afterTitleButtons = this.toolbarContainer.querySelector('.ui-toolbar-after-title-buttons');
		this.#copyLinkButton = this.toolbarContainer.querySelector('#ui-toolbar-copy-link-button');

		if (this.#copyLinkButton)
		{
			Event.bind(this.#copyLinkButton, 'click', this.#getClickOnCopyLinkButtonHandler());
		}

		this.#fullscreenButton = this.toolbarContainer.querySelector('#uiToolbarFullscreen');
		if (this.#fullscreenButton)
		{
			Event.bind(this.#fullscreenButton, 'click', this.#handleFullscreenToggle);
		}

		if (!this.filterContainer)
		{
			this.filterMinWidth = 0;
			this.filterMaxWidth = 0;
		}

		this.buttons = Object.create(null);
		this.buttonIds = Type.isArray(options.buttonIds) ? options.buttonIds : [];
		this.#airButtons = new Map();
		this.#airResizeFrame = null;

		this.buttonIds.forEach((buttonId) => this.#registerButton(buttonId));

		this.windowWidth = document.body.offsetWidth;
		this.reduceItemsWidth();

		bind(window, 'resize', () => {
			if (Dom.hasClass(this.toolbarContainer, '--air'))
			{
				if (this.#airResizeFrame === null)
				{
					this.#airResizeFrame = requestAnimationFrame(() => {
						this.#airResizeFrame = null;
						if (!this.toolbarContainer.isConnected)
						{
							return;
						}

						if (this.isWindowIncreased())
						{
							this.increaseItemsWidth();
						}
						else
						{
							this.reduceItemsWidth();
						}
					});
				}

				return;
			}

			if (this.isWindowIncreased())
			{
				this.increaseItemsWidth();
			}
			else
			{
				this.reduceItemsWidth();
			}
		});

		if (options.titleEditor?.active === true)
		{
			this.#titleEditor = this.#initTitleEditor(options.titleEditor);
		}

		BX.UI.Hint.init(this.getContainer());
	}

	#registerButton(buttonId: string): void
	{
		const originalNode = [...this.toolbarContainer.querySelectorAll('[data-btn-uniqid]')]
			.find((node) => node.dataset.btnUniqid === buttonId);
		const initiallyCollapsed = originalNode ? Dom.hasClass(originalNode, ButtonStyle.COLLAPSED) : false;
		const initialModernIcon = originalNode ? Dom.hasClass(originalNode, '--with-icon') : false;
		const initialIconMarkup = originalNode?.querySelector('.ui-icon-set')?.outerHTML ?? null;
		const button = ButtonManager.createByUniqId(buttonId);
		if (!button)
		{
			console.warn(`BX.UI.Toolbar: the button "${buttonId}" wasn't initialized.`);

			return;
		}

		const container = button.getContainer();
		if (Dom.hasClass(this.toolbarContainer, '--air'))
		{
			if (initiallyCollapsed && !button.isCollapsed())
			{
				button.setCollapsed(true);
			}

			if (initialModernIcon && container.querySelector('.ui-icon-set')?.outerHTML === initialIconMarkup)
			{
				Dom.addClass(container, '--with-icon');
			}
		}

		container.originalWidth = container.offsetWidth;
		if (!button.getIcon() && !Type.isStringFilled(button.getDataSet().toolbarCollapsedIcon))
		{
			if (button.getColor() === ButtonColor.PRIMARY)
			{
				button.setDataSet({ toolbarCollapsedIcon: ButtonIcon.ADD });
			}
			else
			{
				console.warn(
					`BX.UI.Toolbar: the button "${button.getText()}" doesn't have an icon for collapsed mode. `
					+ 'Use the "data-toolbar-collapsed-icon" attribute.',
				);
			}
		}

		this.buttons[buttonId] = button;
		this.#airButtons.set(buttonId, {
			button,
			initiallyCollapsed,
			initialIcon: button.getIcon(),
			initialIconMarkup,
			initialModernIcon,
			addedIcon: null,
			iconBeforeAdded: null,
			owned: false,
		});
	}

	getButtons(): Object
	{
		return this.buttons;
	}

	getButton(id): any | null
	{
		return id in this.buttons ? this.buttons[id] : null;
	}

	getId(): string
	{
		return this.id;
	}

	isWindowIncreased(): boolean
	{
		const previous = this.windowWidth;
		const current = document.body.offsetWidth;
		this.windowWidth = current;

		return current > previous;
	}

	getContainerSize(): number
	{
		return this.toolbarContainer.offsetWidth;
	}

	getInnerTotalWidth(): number
	{
		return this.toolbarContainer.scrollWidth;
	}

	reduceItemsWidth(): void
	{
		const air = Dom.hasClass(this.toolbarContainer, '--air');
		if (this.getInnerTotalWidth() > this.getContainerSize())
		{
			const buttons = Object.values(this.getButtons()).reverse();
			for (const button of buttons)
			{
				if (!button.getIcon() && !Type.isStringFilled(button.getDataSet()?.toolbarCollapsedIcon))
				{
					continue;
				}

				if (button.isCollapsed())
				{
					continue;
				}

				if (air)
				{
					this.#collapseAirButton(this.#airButtons.get(button.getContainer().dataset.btnUniqid));
				}
				else
				{
					button.setCollapsed(true);
					if (!button.getIcon())
					{
						button.setIcon(button.getDataSet().toolbarCollapsedIcon);
					}
				}

				if (this.getInnerTotalWidth() <= this.getContainerSize())
				{
					break;
				}
			}
		}

		if (air)
		{
			this.#updateAirButtons();
		}
	}

	increaseItemsWidth()
	{
		const air = Dom.hasClass(this.toolbarContainer, '--air');
		const buttons = Object.values(this.getButtons());
		for (const button of buttons)
		{
			const item = button.getContainer();
			const state = air ? this.#airButtons.get(item.dataset.btnUniqid) : null;
			if (!button.isCollapsed() || state?.initiallyCollapsed)
			{
				continue;
			}

			const newInnerWidth = this.titleMinWidth
				+ this.filterMinWidth
				+ (this.afterTitleButtons?.offsetWidth || 0)
				+ (this.filterButtons?.offsetWidth || 0)
				+ (this.rightButtons?.offsetWidth || 0)
				+ (item.originalWidth - item.offsetWidth);

			if (newInnerWidth > this.getContainerSize())
			{
				break;
			}

			if (air)
			{
				this.#expandAirButton(state);
			}
			else
			{
				button.setCollapsed(false);
				if (button.getIcon() === button.getDataSet().toolbarCollapsedIcon)
				{
					const icon = Type.isStringFilled(button.options.icon) ? button.options.icon : null;
					button.setIcon(icon);
				}
			}
		}

		if (air)
		{
			this.#updateAirButtons();
		}
	}

	#updateAirButtons(): void
	{
		const root = this.toolbarContainer;
		if (root.getClientRects().length === 0 || root.getBoundingClientRect().width === 0)
		{
			return;
		}

		const multipleRows = [root, this.afterTitleButtons, this.filterButtons, this.rightButtons]
			.some((node) => this.#countAirRows(node) > 1);
		if (!multipleRows)
		{
			return;
		}

		const snapshots = [...this.#airButtons.values()]
			.filter(({ button, initiallyCollapsed, owned }) => (
				owned && !initiallyCollapsed && button.isCollapsed()
				&& !button.isInputType() && Type.isStringFilled(button.getText())
				&& this.#isAirVisible(button.getContainer())
			))
			.map((state) => ({
				state,
				collapsed: state.button.isCollapsed(),
				icon: state.button.getIcon(),
				className: state.button.getContainer().className,
				owned: state.owned,
				addedIcon: state.addedIcon,
				iconBeforeAdded: state.iconBeforeAdded,
			}));
		if (snapshots.length === 0)
		{
			return;
		}

		const candidates = snapshots.map(({ state }) => state);
		for (const state of candidates)
		{
			this.#expandAirButton(state);
		}

		if (this.#areAirButtonsWithinToolbar(candidates))
		{
			return;
		}

		for (const snapshot of snapshots)
		{
			this.#restoreAirSnapshot(snapshot);
		}
	}

	#expandAirButton(state: AirButtonState): void
	{
		const current = state;
		current.button.setCollapsed(false);
		this.#restoreAirIcon(current);
		current.owned = false;
		current.addedIcon = null;
		current.iconBeforeAdded = null;
	}

	#restoreAirSnapshot(snapshot: AirButtonSnapshot): void
	{
		const { state, collapsed, icon, className, owned, addedIcon, iconBeforeAdded } = snapshot;
		state.button.setCollapsed(collapsed);
		if (state.button.getIcon() !== icon)
		{
			state.button.setIcon(icon);
		}

		Dom.attr(state.button.getContainer(), 'class', className);
		state.owned = owned;
		state.addedIcon = addedIcon;
		state.iconBeforeAdded = iconBeforeAdded;
	}

	#areAirButtonsWithinToolbar(states: AirButtonState[]): boolean
	{
		const root = this.toolbarContainer.getBoundingClientRect();
		let withinToolbar = true;

		for (const { button } of states)
		{
			const rect = button.getContainer().getBoundingClientRect();
			if (rect.left < root.left || rect.right > root.right)
			{
				withinToolbar = false;
			}
		}

		return withinToolbar;
	}

	#collapseAirButton(state: AirButtonState): void
	{
		const current = state;
		const { button, addedIcon } = current;
		if (addedIcon
			&& (button.getIcon() !== addedIcon || button.getContainer().querySelector('.ui-icon-set')))
		{
			current.addedIcon = null;
			current.iconBeforeAdded = null;
		}

		if (!button.isCollapsed())
		{
			button.setCollapsed(true);
			current.owned = true;
		}

		if (!button.getIcon() && !button.getContainer().querySelector('.ui-icon-set'))
		{
			const collapsedIcon = button.getDataSet()?.toolbarCollapsedIcon;
			if (Type.isStringFilled(collapsedIcon))
			{
				current.iconBeforeAdded = button.getIcon();
				button.setIcon(collapsedIcon);
				current.addedIcon = collapsedIcon;
			}
		}
	}

	#restoreAirIcon(state: AirButtonState): void
	{
		if (state.addedIcon && state.button.getIcon() === state.addedIcon
			&& !state.button.getContainer().querySelector('.ui-icon-set'))
		{
			state.button.setIcon(state.iconBeforeAdded);
		}
		else if (state.initialModernIcon && state.button.getIcon() === state.initialIcon)
		{
			const node = state.button.getContainer();
			if (node.querySelector('.ui-icon-set')?.outerHTML === state.initialIconMarkup)
			{
				Dom.addClass(node, '--with-icon');
			}
		}
	}

	#isAirVisible(node: HTMLElement): boolean
	{
		return node.getClientRects().length > 0 && getComputedStyle(node).visibility !== 'hidden';
	}

	#countAirRows(container: ?HTMLElement): number
	{
		if (!container)
		{
			return 0;
		}

		const intervals = [...container.children]
			.filter((node) => this.#isAirVisible(node))
			.map((node) => node.getBoundingClientRect())
			.filter((rect) => rect.bottom > rect.top)
			.sort((a, b) => a.top - b.top);
		const rows = [];
		for (const rect of intervals)
		{
			const row = rows.find(({ top, bottom }) => Math.min(bottom, rect.bottom) > Math.max(top, rect.top));
			if (row)
			{
				row.top = Math.max(row.top, rect.top);
				row.bottom = Math.min(row.bottom, rect.bottom);
			}
			else
			{
				rows.push({ top: rect.top, bottom: rect.bottom });
			}
		}

		return rows.length;
	}

	setTitle(title: string): void
	{
		if (!this.titleContainer)
		{
			return;
		}

		const pagetitle = this.titleContainer.querySelector('#pagetitle');
		if (pagetitle)
		{
			pagetitle.textContent = title;
		}
	}

	getContainer(): ?HTMLElement
	{
		return this.toolbarContainer;
	}

	getRightButtonsContainer(): ?HTMLElement
	{
		return this.rightButtons;
	}

	getTitleEditor(): ?TitleEditor
	{
		return this.#titleEditor;
	}

	#handleFullscreenToggle = (): void => {
		const siteTemplate = Reflection.getClass('BX.Intranet.Bitrix24.Template');
		if (!siteTemplate)
		{
			return;
		}

		const willBeFullscreen = !siteTemplate.isFullscreen();
		siteTemplate.toggleFullscreen();

		Dom.attr(this.#fullscreenButton, 'aria-pressed', willBeFullscreen ? 'true' : 'false');

		Dom.toggleClass(this.#fullscreenButton, 'ui-toolbar-fullscreen-active', willBeFullscreen);

		BX.UI.Hint.hide(this.#fullscreenButton);
		unbindAll(this.#fullscreenButton, 'mouseenter');
		unbindAll(this.#fullscreenButton, 'mouseleave');
		this.#fullscreenButton.removeAttribute('data-hint-init');

		if (willBeFullscreen)
		{
			this.#fullscreenButton.removeAttribute('data-hint');

			return;
		}

		const hintText = Loc.getMessage('UI_TOOLBAR_FOCUS_MODE_HINT');
		if (Type.isStringFilled(hintText))
		{
			Dom.attr(this.#fullscreenButton, 'data-hint', hintText);
			BX.UI.Hint.initNode(this.#fullscreenButton);
		}
	};

	#getClickOnCopyLinkButtonHandler(): Function
	{
		let popup: ?Popup = null;

		return () => {
			if (popup !== null)
			{
				return;
			}

			const dataLink = Dom.attr(this.#copyLinkButton, 'data-link');
			const currentPageLink = window.location.href;
			let linkToCopy = Type.isStringFilled(dataLink) ? dataLink : currentPageLink;
			linkToCopy = Uri.removeParam(linkToCopy, ['IFRAME', 'IFRAME_TYPE']);

			const message = Dom.attr(this.#copyLinkButton, 'data-message');

			popup = new Popup({
				bindElement: this.#copyLinkButton,
				angle: true,
				darkMode: true,
				content: message,
				autoHide: true,
				cacheable: false,
			});

			popup.setOffset({
				offsetLeft: Dom.getPosition(this.#copyLinkButton).width / 2,
			});

			popup.show();

			BX.clipboard.copy(linkToCopy);

			setTimeout(() => {
				popup = null;
			}, 1000);
		};
	}

	#initTitleEditor(options: ?TitleEditorOptions): TitleEditor
	{
		const titleEditorOptions = Type.isPlainObject(options) ? options : {};
		const titleEditor = new TitleEditor({ ...titleEditorOptions });

		titleEditor.subscribe(TitleEditorEvents.beforeStartEditing, (editorEvent: BaseEvent) => {
			const toolbarEvent: BaseEvent = new Event.BaseEvent();

			this.emit(TitleEditorEvents.beforeStartEditing, toolbarEvent);
			if (toolbarEvent.isDefaultPrevented())
			{
				editorEvent.preventDefault();
			}
		});

		titleEditor.subscribe(TitleEditorEvents.startEditing, () => {
			this.emit(TitleEditorEvents.startEditing);
		});

		titleEditor.subscribe(TitleEditorEvents.finishEditing, (event: BaseEvent) => {
			const updatedTitle = event.getData().updatedTitle;

			this.emit(TitleEditorEvents.finishEditing, {
				updatedTitle,
			});
		});

		return titleEditor;
	}
}

import { Dom, Event, Loc } from 'main.core';
import { EventEmitter } from 'main.core.events';
import { BitrixVue } from 'ui.vue3';
import { Dialog } from 'ui.system.dialog';
import { NoteThemeContext } from 'note.ui.theme-context';

import { SearchWindowService } from './services/search-window-service';
import { FilterSourceService } from './services/filter-source-service';
import { createSearch } from './feature/search/search';
import { createFilterMenu } from './feature/filter-menu/filter-menu';
import { getSearchMemory } from './model/search-memory';
import { SearchWindowRoot } from './components/search-window-root';
import './styles/search-window.css';

export class SearchWindow extends EventEmitter
{
	static #instance = null;
	#search;
	#dialog = null;
	#app = null;
	#root = null;
	#opened = false;
	#returnFocus = null;
	#backPending = false;
	#pendingOpen = null;
	#pendingNavigation = null;
	#filterSource;
	#openedAt = 0;
	#ignoreOutsideClick = false;

	constructor({ service = new SearchWindowService(), filterSource = new FilterSourceService(), memory = null } = {})
	{
		super();
		this.setEventNamespace('BX.Note.SearchWindow');
		this.#search = createSearch({ service, memory });
		this.#filterSource = filterSource;
	}

	static getInstance()
	{
		SearchWindow.#instance ??= new SearchWindow({ memory: getSearchMemory() });

		return SearchWindow.#instance;
	}

	open(options = {})
	{
		if (this.#backPending)
		{
			this.#pendingOpen = options;

			return;
		}
		this.#search.open(options);
		if (this.#opened)
		{
			this.#root.focusInput();

			return;
		}

		this.#opened = true;
		this.#openedAt = performance.now();
		this.#returnFocus = options.returnFocus ?? document.activeElement;
		const content = document.createElement('div');
		this.#app = BitrixVue.createApp(SearchWindowRoot, {
			model: this.#search,
			resolveItemUrl: options.resolveItemUrl ?? null,
			menus: this.#createMenus(options),
			onOpen: (item) => this.#openItem(item),
		});
		this.#dialog = new Dialog({
			content,
			hasCloseButton: false,
			hasHorizontalPadding: false,
			hasVerticalPadding: false,
			hasOverlay: true,
			disableScrolling: true,
			closeByEsc: false,
			closeByClickOutside: false,
			events: {
				onShow: () => this.#nameDialog(content),
				onHide: () => this.#finishClose(true),
				onAfterHide: () => {
					if (!this.#opened && this.#returnFocus?.isConnected)
					{
						this.#returnFocus.focus({ preventScroll: true });
					}
				},
			},
		});
		NoteThemeContext.themeDialog(this.#dialog, content, { extraClass: 'note-search-window-popup' });
		history.pushState({ ...history.state, noteSearchWindow: true }, '');
		Event.bind(window, 'popstate', this.#onPopstate);
		Event.bind(document, 'keydown', this.#onKeydown);
		Event.bind(document, 'focusin', this.#onFocus);
		Event.bind(document, 'click', this.#onClick);
		Event.bind(document, 'pointerdown', this.#onPointerDown, true);
		this.#dialog.show();
		this.#root = this.#app.mount(content);
	}

	#createMenus(options)
	{
		const common = { source: this.#filterSource, currentUserId: Number(Loc.getMessage('USER_ID')) || 0 };

		return {
			collection: createFilterMenu({
				...common,
				kind: 'collection',
				pageCollection: options.collectionId ? { id: options.collectionId, title: options.collectionTitle } : null,
			}),
			people: createFilterMenu({ ...common, kind: 'people' }),
		};
	}

	close()
	{
		this.#pendingOpen = null;
		this.#pendingNavigation = null;
		this.#finishClose(true);
	}

	isOpen()
	{
		return this.#opened;
	}

	#nameDialog(content)
	{
		const container = content.closest('.popup-window');
		Dom.attr(container, {
			role: 'dialog',
			'aria-modal': 'true',
			'aria-label': Loc.getMessage('NOTE_SEARCH_WINDOW_DIALOG_ARIA_LABEL'),
		});
	}

	#openItem(item)
	{
		if (!this.#search.canOpen())
		{
			return;
		}
		this.close();
		if (this.#backPending)
		{
			this.#pendingNavigation = item;
		}
		else
		{
			this.#emitOpen(item);
		}
	}

	#emitOpen(item)
	{
		this.emit(item.type === 'collection' ? 'open-collection' : 'open-document', { item });
	}

	#finishClose(goBack)
	{
		if (!this.#opened)
		{
			return;
		}
		this.#opened = false;
		this.#search.close();
		Event.unbind(document, 'keydown', this.#onKeydown);
		Event.unbind(document, 'focusin', this.#onFocus);
		Event.unbind(document, 'click', this.#onClick);
		Event.unbind(document, 'pointerdown', this.#onPointerDown, true);
		this.#app.unmount();
		this.#app = null;
		this.#root = null;
		this.#dialog.hide();
		this.#dialog = null;
		if (goBack && history.state?.noteSearchWindow)
		{
			this.#backPending = true;
			history.back();
		}
		else
		{
			Event.unbind(window, 'popstate', this.#onPopstate);
		}
	}

	#onPopstate = () => {
		Event.unbind(window, 'popstate', this.#onPopstate);
		if (this.#backPending)
		{
			this.#backPending = false;
			const options = this.#pendingOpen;
			const item = this.#pendingNavigation;
			this.#pendingOpen = null;
			this.#pendingNavigation = null;
			if (item)
			{
				this.#emitOpen(item);
			}

			if (options)
			{
				this.open(options);
			}
		}
		else
		{
			this.#finishClose(false);
		}
	};

	#onKeydown = (event) => {
		if (event.defaultPrevented || event.isComposing)
		{
			return;
		}

		if (event.key === 'Escape' || ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k'))
		{
			event.preventDefault();
			if (event.key === 'Escape' && this.#root?.isFilterMenuOpen())
			{
				this.#root.closeFilterMenu();
			}
			else
			{
				this.close();
			}
		}
	};

	#onClick = (event) => {
		if (this.#ignoreOutsideClick)
		{
			this.#ignoreOutsideClick = false;

			return;
		}

		if (!this.#root || event.composedPath().includes(this.#root.$el) || event.timeStamp <= this.#openedAt)
		{
			return;
		}

		if (this.#root.isFilterMenuOpen())
		{
			this.#root.closeFilterMenu();
		}
		else
		{
			this.close();
		}
	};

	#onPointerDown = (event) => {
		this.#ignoreOutsideClick = Boolean(this.#root?.isFilterMenuOpen() && !this.#root.$el.contains(event.target));
	};

	// A press on the text of the window focuses its container: the focus stays there, or a selection is lost.
	#onFocus = (event) => {
		if (this.#root && !event.target.closest?.('.note-search-window-popup'))
		{
			this.#root.focusInput();
		}
	};
}

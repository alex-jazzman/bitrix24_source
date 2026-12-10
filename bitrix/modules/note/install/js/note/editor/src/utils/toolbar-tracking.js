import { Event, Type } from 'main.core';
import { calculateToolbarPosition, resolveToolbarTop } from './toolbar-position';

export class ToolbarPositionTracker
{
	#state: Object;
	#getRoot: () => HTMLElement | null;
	#getAnchor: () => HTMLElement | null;
	#resizeObserver: Object | null;
	#boundSchedule: () => void;
	#boundScroll: (event: UIEvent) => void;
	#syncRaf: number;

	constructor({ state, getRoot, getAnchor }: {
		state: Object,
		getRoot: () => HTMLElement | null,
		getAnchor: () => HTMLElement | null,
	})
	{
		this.#state = state;
		this.#getRoot = getRoot;
		this.#getAnchor = getAnchor;
		this.#resizeObserver = null;
		this.#boundSchedule = () => this.scheduleSync();
		this.#boundScroll = (event) => this.#handleScroll(event);
		this.#syncRaf = 0;
	}

	start(): void
	{
		if (!Type.isUndefined(window.ResizeObserver))
		{
			this.#resizeObserver = new window.ResizeObserver(() => {
				this.scheduleSync();
			});
			const root = this.#getRoot();
			if (root instanceof HTMLElement)
			{
				this.#resizeObserver.observe(root);
				const actions = this.#resolveActionsScope(root)?.querySelector('.note-page-document-actions');
				if (actions instanceof HTMLElement)
				{
					this.#resizeObserver.observe(actions);
				}
			}
		}

		this.sync();
		// Captured: in the app the page scrolls in `.content` (note.app), and the scroll of an element does not
		// bubble up to the window.
		Event.bind(window, 'scroll', this.#boundScroll, { passive: true, capture: true });
		Event.bind(window, 'resize', this.#boundSchedule, { passive: true });
	}

	// Only a scroll that moves the editor counts: that of a table, a code block or the sidebar is none of its business.
	#handleScroll(event: UIEvent): void
	{
		const target = event.target;
		const root = this.#getRoot();
		if (target === window || target === document || !(target instanceof Node) || target.contains(root))
		{
			this.scheduleSync();
		}
	}

	#resolveActionsScope(root: HTMLElement): HTMLElement | null
	{
		const scope = root.closest('.note-editor-document-content');

		return scope instanceof HTMLElement ? scope : null;
	}

	stop(): void
	{
		Event.unbind(window, 'scroll', this.#boundScroll, true);
		Event.unbind(window, 'resize', this.#boundSchedule);
		if (this.#syncRaf !== 0)
		{
			cancelAnimationFrame(this.#syncRaf);
			this.#syncRaf = 0;
		}
		if (this.#resizeObserver)
		{
			this.#resizeObserver.disconnect();
			this.#resizeObserver = null;
		}
	}

	// One measurement per frame. A touch scroll delivers its events at frame rate, and a measurement
	// reads three rects and then writes reactive state - so a re-render, and the forced layout that
	// comes with it, landed in every frame the scroll was being composited in.
	scheduleSync(): void
	{
		if (this.#syncRaf !== 0)
		{
			return;
		}

		this.#syncRaf = requestAnimationFrame(() => {
			this.#syncRaf = 0;
			this.sync();
		});
	}

	sync(): void
	{
		const root = this.#getRoot();
		const anchor = this.#getAnchor();
		if (!root || !anchor)
		{
			return;
		}

		const scope = root instanceof HTMLElement ? this.#resolveActionsScope(root) : null;
		const targetTop = resolveToolbarTop(10, scope);
		const {
			shouldFix,
			toolbarMaxWidth,
			toolbarLeft,
		} = calculateToolbarPosition({
			root,
			anchor,
			toolbarTop: targetTop,
		});

		this.#state.toolbarFixed = shouldFix;
		this.#state.toolbarTop = targetTop;
		this.#state.toolbarMaxWidth = toolbarMaxWidth;
		this.#state.toolbarLeft = toolbarLeft;
	}
}

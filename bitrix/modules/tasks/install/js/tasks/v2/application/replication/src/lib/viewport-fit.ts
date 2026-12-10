import { Dom, Runtime, Type } from 'main.core';

// Below this the area stops shrinking: a couple of rows have to stay readable even
// when the window is short, and the page starts scrolling again instead.
const MinAreaHeight = 240;

const ResizeDelay = 100;

/**
 * Keeps the grid area inside the window: the page stays put and the rows scroll.
 *
 * The scroller is the grid wrapper, not the container inside it. A sticked cell is
 * positioned against `.main-grid-fade`, which lives inside the wrapper, so it only
 * travels along with its row while the wrapper is the element being scrolled.
 *
 * The budget is what is left of the window below the area, and not how much taller
 * the document is: the page footer sits below a full-height page and keeps the
 * document overflowing no matter how short the grid is made.
 *
 * The height is set, not capped, so that the card reaches the bottom of the window
 * on any number of rows - an area shorter than the window would end in mid-air.
 */
export class ViewportFit
{
	#getSection;
	#handleResize;
	#observer;
	#observed = false;

	/**
	 * @param {function(): ?HTMLElement} getSection - the root node of the section
	 */
	constructor(getSection)
	{
		this.#getSection = getSection;
		this.#handleResize = Runtime.debounce(this.apply.bind(this), ResizeDelay);
		// The grid finishes its pagination and action panel after the rows arrive, so the
		// tail below the scroller reaches its height a while after a reload.
		this.#observer = new ResizeObserver(this.#handleResize);

		window.addEventListener('resize', this.#handleResize);
	}

	destroy()
	{
		window.removeEventListener('resize', this.#handleResize);
		this.#observer.disconnect();
		this.#release();
	}

	apply()
	{
		const wrapper = this.#getWrapper();
		if (!wrapper)
		{
			return;
		}

		this.#observe();

		const rect = wrapper.getBoundingClientRect();
		const budget = document.documentElement.clientHeight - rect.top - this.#getTailHeight(rect.bottom);
		const height = `${Math.max(Math.round(budget), MinAreaHeight)}px`;

		// Writing the same height back would keep the observer answering itself
		if (wrapper.style.height === height)
		{
			return;
		}

		Dom.style(wrapper, 'height', height);
		Dom.style(wrapper, 'overflow-y', 'auto');
	}

	/**
	 * Everything the section keeps below the scrolling rows - the pagination and the
	 * group action panel of the grid. Measured instead of collected by class name:
	 * which of them the grid renders depends on its parameters and on the rows. The
	 * height of the scroller itself does not enter into it, so the measurement holds
	 * without resetting that height first.
	 *
	 * @param {number} scrollerBottom
	 * @returns {number}
	 */
	#getTailHeight(scrollerBottom)
	{
		const section = this.#getSection();

		return Type.isDomNode(section) ? section.getBoundingClientRect().bottom - scrollerBottom : 0;
	}

	#observe()
	{
		const section = this.#getSection();
		if (this.#observed || !Type.isDomNode(section))
		{
			return;
		}

		this.#observed = true;
		this.#observer.observe(section);
	}

	#release()
	{
		const wrapper = this.#getWrapper();
		if (!wrapper)
		{
			return;
		}

		Dom.style(wrapper, 'height', null);
		Dom.style(wrapper, 'overflow-y', null);
	}

	#getWrapper()
	{
		const section = this.#getSection();

		return Type.isDomNode(section) ? section.querySelector('.main-grid-wrapper') : null;
	}
}

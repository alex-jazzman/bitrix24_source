import { Dom, Runtime } from 'main.core';
import { EventEmitter } from 'main.core.events';

export class HeaderMartaButton
{
	#observer = null;
	#counter = null;
	#counterValue = 0;
	#clone = null;

	constructor()
	{
		this.slot = null;
	}

	init()
	{
		this.slot = document.getElementById('air-header-marta-slot');
		if (!this.slot)
		{
			return;
		}

		this.createClone();
	}

	createClone()
	{
		const button = document.querySelector('.aiassistant-marta:not([data-role="header-marta-clone"])');
		const currentClone = this.slot.querySelector('.aiassistant-marta[data-role="header-marta-clone"]');

		if (currentClone)
		{
			Dom.remove(currentClone);
		}

		if (!button)
		{
			Dom.removeClass(this.slot, '--ready');
			this.waitForButton();

			return;
		}

		const clone = button.cloneNode(true);
		Dom.style(clone, 'z-index', null);

		Dom.adjust(clone, {
			attrs: {
				'data-role': 'header-marta-clone',
				'aria-label': button.getAttribute('aria-label') || button.title || 'Marta AI',
			},
			events: {
				click: (event) => {
					event.preventDefault();
					event.stopPropagation();
					button.click();
				},
				mouseenter: () => {
					button.dispatchEvent(new MouseEvent('mouseenter', { bubbles: true }));
				},
			},
		});

		this.#clone = clone;
		this.#updateCounterDescription();
		Dom.append(clone, this.slot);
		Dom.addClass(this.slot, '--ready');
		if (Dom.hasClass(button, '--bitrixgpt') && Dom.hasClass(button, '--unread-indicator'))
		{
			EventEmitter.subscribe('IM.Counters:onUpdate', (event) => {
				this.#counterValue = event.getData().copilot;
				this.#counter?.update(this.#counterValue);
				this.#updateCounterDescription();
			});
			// IM sends the initial counters once, possibly before the button appeared
			EventEmitter.emit('IM.Counters:onUpdateRequest');
			void this.#renderCounter(clone);
		}
	}

	async #renderCounter(clone): Promise<void>
	{
		const { Counter, CounterStyle } = await Runtime.loadExtension('ui.cnt');
		this.#counter = new Counter({
			value: this.#counterValue,
			useAirDesign: true,
			hideIfZero: true,
			style: CounterStyle.FILLED_ALERT,
		});
		// aria-label of the button hides inner text from screen readers, so the counter is linked as a description
		Dom.attr(this.#counter.getContainer(), 'id', 'air-header-marta-counter');
		const wrapper = Dom.create('span', { props: { className: 'air-header__marta-counter' } });
		Dom.append(this.#counter.getContainer(), wrapper);
		Dom.append(wrapper, clone);
		this.#updateCounterDescription();
	}

	// the clone also copies the description of the original button, so it is always set explicitly
	#updateCounterDescription(): void
	{
		const isDescribed = this.#counter !== null && this.#counterValue > 0;
		Dom.attr(this.#clone, 'aria-describedby', isDescribed ? 'air-header-marta-counter' : null);
	}

	waitForButton()
	{
		if (this.#observer)
		{
			return;
		}

		const root = document.querySelector('.js-app');
		if (!root)
		{
			return;
		}

		this.#observer = new MutationObserver((mutations) => {
			const appeared = mutations.some((mutation) => {
				return [...mutation.addedNodes].some((node) => {
					return node.nodeType === Node.ELEMENT_NODE
						&& node.matches('.aiassistant-marta:not([data-role="header-marta-clone"])');
				});
			});

			if (!appeared)
			{
				return;
			}

			this.#observer.disconnect();
			this.#observer = null;
			this.createClone();
		});

		this.#observer.observe(root, { childList: true });
	}
}

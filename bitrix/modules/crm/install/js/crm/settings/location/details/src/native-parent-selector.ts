import { Dom, Event } from 'main.core';

export type NativeParentSelectorOptions = {
	containerId: string,
	controlId: string,
};

type SaleSelector = {
	bindEvent: (name: string, callback: (...args: unknown[]) => void) => void,
	getValue: () => string | number | false,
	hideDropdown: () => void,
	remove: () => void,
};

type SaleSelectorRegistry = {
	locationsDeferred?: Record<string, () => void>,
	locationSelectors?: Record<string, SaleSelector>,
	removeCustomEvent: (target: SaleSelector, name: string, callback: (...args: unknown[]) => void) => void,
};

let nextListboxId = 0;

function saleRegistry(): SaleSelectorRegistry
{
	return (window as unknown as { BX: SaleSelectorRegistry }).BX;
}

export class NativeParentSelector
{
	readonly #container: HTMLElement;
	readonly #selector: SaleSelector;
	readonly #controlId: string;
	readonly #input: HTMLInputElement;
	readonly #clear: HTMLElement;
	readonly #pane: HTMLElement;
	readonly #variants: HTMLElement;
	readonly #listboxId: string;
	readonly #observer: MutationObserver;
	readonly #nativeEvents: Array<{ name: string, callback: (...args: unknown[]) => void }> = [];
	#isOpen = false;

	readonly #onClearKeydown = (event: KeyboardEvent): void => {
		if (event.key !== 'Enter' && event.key !== ' ')
		{
			return;
		}

		event.preventDefault();
		this.#clear.click();
		this.#input.focus();
	};

	readonly #onInputKeydown = (event: KeyboardEvent): void => {
		if (event.key === 'ArrowUp' || event.key === 'ArrowDown')
		{
			this.#syncOptions();
		}
	};

	constructor(host: HTMLElement, options: NativeParentSelectorOptions, onChange: (id: string) => void)
	{
		const container = document.getElementById(options.containerId);
		const registry = saleRegistry();
		const initialize = registry?.locationsDeferred?.[options.controlId];
		if (!container || !initialize)
		{
			throw new Error('Sale location selector is unavailable');
		}

		host.append(container);
		container.hidden = false;
		delete registry.locationsDeferred?.[options.controlId];
		initialize();

		const selector = registry.locationSelectors?.[options.controlId];
		if (!selector)
		{
			throw new Error('Sale location selector did not initialize');
		}

		this.#container = container;
		this.#selector = selector;
		this.#controlId = options.controlId;
		const input = container.querySelector<HTMLInputElement>('.bx-ui-sls-fake');
		const clear = container.querySelector<HTMLElement>('.bx-ui-sls-clear');
		const pane = container.querySelector<HTMLElement>('.bx-ui-sls-pane');
		const variants = container.querySelector<HTMLElement>('.bx-ui-sls-variants');
		if (!input || !clear || !pane || !variants)
		{
			throw new Error('Sale location selector controls are unavailable');
		}

		this.#input = input;
		this.#clear = clear;
		this.#pane = pane;
		this.#variants = variants;
		this.#listboxId = `crm-location-parent-listbox-${++nextListboxId}`;
		container.querySelector('.bx-ui-sls-route')?.setAttribute('aria-hidden', 'true');

		clear.setAttribute('role', 'button');
		clear.setAttribute('aria-label', clear.title);
		clear.tabIndex = 0;
		Event.bind(clear, 'keydown', this.#onClearKeydown);

		variants.id = this.#listboxId;
		variants.setAttribute('role', 'listbox');
		input.setAttribute('role', 'combobox');
		input.setAttribute('aria-autocomplete', 'list');
		input.setAttribute('aria-controls', this.#listboxId);
		input.setAttribute('aria-expanded', 'false');
		Event.bind(input, 'keydown', this.#onInputKeydown);

		const sync = (): void => onChange(String(selector.getValue() || '0'));
		this.#bindNative('after-select-item', sync);
		this.#bindNative('after-deselect-item', sync);
		this.#bindNative('after-page-display', () => this.#syncOptions());
		this.#bindNative('after-popup-toggled', (open: unknown) => {
			this.#isOpen = open === true;
			this.#syncOptions();
		});

		this.#observer = new MutationObserver(() => this.#syncOptions());
		this.#observer.observe(variants, { childList: true });
		this.#syncOptions();
	}

	destroy(): void
	{
		this.#observer.disconnect();
		Event.unbind(this.#clear, 'keydown', this.#onClearKeydown);
		Event.unbind(this.#input, 'keydown', this.#onInputKeydown);
		const registry = saleRegistry();
		for (const { name, callback } of this.#nativeEvents)
		{
			registry.removeCustomEvent(this.#selector, `bx-ui-sls-${name}`, callback);
		}

		this.#selector.hideDropdown();
		this.#selector.remove();
		if (registry?.locationSelectors?.[this.#controlId] === this.#selector)
		{
			delete registry.locationSelectors[this.#controlId];
		}
		this.#container.remove();
	}

	#bindNative(name: string, callback: (...args: unknown[]) => void): void
	{
		this.#selector.bindEvent(name, callback);
		this.#nativeEvents.push({ name, callback });
	}

	#syncOptions(): void
	{
		const options = this.#variants.querySelectorAll<HTMLElement>('.bx-ui-sls-variant');
		let active: HTMLElement | null = null;
		let index = 0;
		for (const option of options)
		{
			option.setAttribute('id', `${this.#listboxId}-option-${index++}`);
			option.setAttribute('role', 'option');
			const selected = this.#isOpen && Dom.hasClass(option, 'bx-ui-sls-variant-active');
			option.setAttribute('aria-selected', selected ? 'true' : 'false');
			if (selected)
			{
				active = option;
			}
		}

		this.#input.setAttribute('aria-expanded', this.#isOpen ? 'true' : 'false');
		if (this.#isOpen && active !== null && this.#pane.contains(active))
		{
			this.#input.setAttribute('aria-activedescendant', active.id);
		}
		else
		{
			this.#input.removeAttribute('aria-activedescendant');
		}
	}
}

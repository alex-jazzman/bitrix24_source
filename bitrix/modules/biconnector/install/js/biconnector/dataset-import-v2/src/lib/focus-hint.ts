import { Event, Loc } from 'main.core';
import { Hint } from 'ui.hint';
import { FocusHint } from 'biconnector.focus-hint';

const HINT_ATTRIBUTE = 'data-hint';
const HINT_HTML_ATTRIBUTE = 'data-hint-html';
const DESCRIPTION_CLASS = 'biconnector-dataset-import-v2-focus-hint__description';

let descriptionCounter = 0;

function getHintPlainText(holder: HTMLElement): string
{
	const text = holder.getAttribute(HINT_ATTRIBUTE) ?? '';
	if (!holder.hasAttribute(HINT_HTML_ATTRIBUTE))
	{
		return text.trim();
	}

	const container = document.createElement('div');
	container.innerHTML = text;

	return (container.textContent ?? '').trim();
}

function createDescription(holder: HTMLElement): HTMLElement
{
	descriptionCounter++;
	// A hidden node still describes the carrier, but its text stays out of the visible text of the button
	const description = document.createElement('div');
	description.id = `biconnector-dataset-import-v2-focus-hint-${descriptionCounter}`;
	description.className = DESCRIPTION_CLASS;
	description.hidden = true;
	holder.append(description);

	return description;
}

// Ctrl+Enter and the like are shortcuts of the slider (the save), the hint does not take them
function hasCommandModifier(event: KeyboardEvent): boolean
{
	return event.ctrlKey || event.metaKey || event.altKey;
}

function hideHintIcons(holder: HTMLElement): void
{
	holder.querySelectorAll('.ui-hint-icon').forEach((icon: Element) => {
		icon.setAttribute('aria-hidden', 'true');
	});
}

/**
 * Names the carrier of a hint by what the hint is about: the owner may be renamed while the hint stays bound.
 */
export function nameFocusHint(holder: HTMLElement, ownerText: string): void
{
	holder.setAttribute(
		'aria-label',
		Loc.getMessage('DATASET_IMPORT_V2_HINT_ARIA', { '#OWNER#': ownerText }) || ownerText,
	);
}

export function bindFocusHint(holder: HTMLElement, ownerText: string): () => void
{
	const previousLabel = holder.getAttribute('aria-label');
	const previousDescribedBy = holder.getAttribute('aria-describedby');
	const description = createDescription(holder);

	const syncDescription = (): void => {
		description.textContent = getHintPlainText(holder);
	};

	const hint = FocusHint.bind(holder, { focusVisibleOnly: true, escapePreventsDefault: true });
	// The description follows the hint, which the owner may have changed since the binding
	const show = (): void => {
		syncDescription();
		hint?.show(holder);
	};

	const onFocus = (): void => {
		syncDescription();
	};

	const onKeyDown = (event: KeyboardEvent): void => {
		if ((event.key === 'Enter' || event.key === ' ') && !hasCommandModifier(event))
		{
			event.preventDefault();
			show();
		}
	};

	// The mouse keeps the ui.hint behaviour; these only track that the hint is open
	const onMouseEnter = (): void => {
		hint?.adopt(holder);
	};

	const onMouseLeave = (): void => {
		if (document.activeElement !== holder)
		{
			hint?.forget();
		}
	};

	nameFocusHint(holder, ownerText);
	holder.setAttribute('aria-describedby', description.id);
	syncDescription();
	hideHintIcons(holder);

	Event.bind(holder, 'focus', onFocus);
	Event.bind(holder, 'keydown', onKeyDown);
	Event.bind(holder, 'mouseenter', onMouseEnter);
	Event.bind(holder, 'mouseleave', onMouseLeave);

	return (): void => {
		Event.unbind(holder, 'focus', onFocus);
		Event.unbind(holder, 'keydown', onKeyDown);
		Event.unbind(holder, 'mouseenter', onMouseEnter);
		Event.unbind(holder, 'mouseleave', onMouseLeave);
		hint?.destroy();
		description.remove();
		if (previousLabel === null)
		{
			holder.removeAttribute('aria-label');
		}
		else
		{
			holder.setAttribute('aria-label', previousLabel);
		}

		if (previousDescribedBy === null)
		{
			holder.removeAttribute('aria-describedby');
		}
		else
		{
			holder.setAttribute('aria-describedby', previousDescribedBy);
		}
	};
}

const FIELD_HINT_ATTRIBUTE = 'data-biconnector-field-hint';

let fieldHintCounter = 0;

function getPlainText(html: string): string
{
	const container = document.createElement('div');
	container.innerHTML = html;

	return (container.textContent ?? '').replaceAll(/\s+/g, ' ').trim();
}

function getDescribedByIds(field: HTMLElement): Array<string>
{
	return (field.getAttribute('aria-describedby') ?? '').split(/\s+/).filter((id) => id !== '');
}

function setDescribedByIds(field: HTMLElement, ids: Array<string>): void
{
	if (ids.length > 0)
	{
		field.setAttribute('aria-describedby', ids.join(' '));
	}
	else
	{
		field.removeAttribute('aria-describedby');
	}
}

class FieldHint
{
	#field: HTMLElement;
	#anchor: HTMLElement;
	#html: string;
	#onMore: () => void;
	#key: string;
	#description: HTMLElement;
	#observer: MutationObserver;
	#isShown: boolean = false;

	constructor(field: HTMLElement, anchor: HTMLElement, html: string, onMore: () => void)
	{
		fieldHintCounter++;
		this.#field = field;
		this.#anchor = anchor;
		this.#html = html;
		this.#onMore = onMore;
		this.#key = String(fieldHintCounter);

		// A hidden node still describes the field, but stays out of the name the label gives it
		this.#description = field.ownerDocument.createElement('div');
		this.#description.id = `biconnector-dataset-import-v2-field-hint-${this.#key}`;
		this.#description.hidden = true;
		this.#description.textContent = getPlainText(html);
		anchor.append(this.#description);

		// The owner re-renders the own descriptions of the field (its error), the reason must stay with them
		this.#observer = new MutationObserver(() => this.#syncDescribedBy());
	}

	bind(): void
	{
		this.#syncDescribedBy();
		this.#observer.observe(this.#field, { attributes: true, attributeFilter: ['aria-describedby'] });

		Event.bind(this.#field, 'focus', this.#onFocus);
		Event.bind(this.#field, 'blur', this.#onBlur);
		Event.bind(this.#field, 'keydown', this.#onKeyDown);
		Event.bind(this.#anchor, 'mouseenter', this.#onFocus);
		Event.bind(this.#anchor, 'mouseleave', this.#onMouseLeave);
	}

	destroy(): void
	{
		this.#observer.disconnect();
		Event.unbind(this.#field, 'focus', this.#onFocus);
		Event.unbind(this.#field, 'blur', this.#onBlur);
		Event.unbind(this.#field, 'keydown', this.#onKeyDown);
		Event.unbind(this.#anchor, 'mouseenter', this.#onFocus);
		Event.unbind(this.#anchor, 'mouseleave', this.#onMouseLeave);
		this.#hide();
		this.#description.remove();
		setDescribedByIds(
			this.#field,
			getDescribedByIds(this.#field).filter((id) => id !== this.#description.id),
		);
	}

	#syncDescribedBy(): void
	{
		const ids = getDescribedByIds(this.#field);
		if (!ids.includes(this.#description.id))
		{
			setDescribedByIds(this.#field, [...ids, this.#description.id]);
		}
	}

	#getLink(): HTMLAnchorElement | null
	{
		const content = this.#field.ownerDocument.querySelector(`[${FIELD_HINT_ATTRIBUTE}="${this.#key}"]`);

		return content?.querySelector('a') ?? null;
	}

	#isInHint(node: EventTarget | null): boolean
	{
		const content = this.#field.ownerDocument.querySelector(`[${FIELD_HINT_ATTRIBUTE}="${this.#key}"]`);
		const popup = content?.closest('.popup-window') ?? content;

		return Boolean(popup && node instanceof Node && popup.contains(node));
	}

	// The hint renders its content anew on each show; the same listener is not added twice
	#bindLink(): HTMLAnchorElement | null
	{
		const link = this.#getLink();
		if (link)
		{
			Event.bind(link, 'click', this.#onLinkClick);
			Event.bind(link, 'keydown', this.#onLinkKeyDown);
			Event.bind(link, 'focusout', this.#onLinkFocusOut);
		}

		return link;
	}

	#show(): void
	{
		Hint.show(this.#anchor, `<span ${FIELD_HINT_ATTRIBUTE}="${this.#key}">${this.#html}</span>`, false);
		this.#isShown = true;
		this.#bindLink();
	}

	#hide(): void
	{
		if (this.#isShown)
		{
			this.#isShown = false;
			Hint.hide();
		}
	}

	#onFocus = (): void => {
		this.#show();
	};

	#onBlur = (event: FocusEvent): void => {
		if (!this.#isInHint(event.relatedTarget))
		{
			this.#hide();
		}
	};

	#onKeyDown = (event: KeyboardEvent): void => {
		if (event.key === 'Enter' && !hasCommandModifier(event))
		{
			event.preventDefault();
			if (!this.#isShown)
			{
				this.#show();
			}

			this.#bindLink()?.focus();

			return;
		}

		if (event.key === 'Escape' && this.#isShown)
		{
			event.preventDefault();
			event.stopPropagation();
			this.#hide();
		}
	};

	#onMouseLeave = (): void => {
		const activeElement = this.#field.ownerDocument.activeElement;
		if (activeElement === this.#field || this.#isInHint(activeElement))
		{
			return;
		}

		this.#isShown = false;
		// With the anchor an interactive hint stays while the pointer is over it
		Hint.hide(this.#anchor);
	};

	#onLinkClick = (event: MouseEvent): void => {
		event.preventDefault();
		this.#field.focus();
		this.#onMore();
	};

	#onLinkKeyDown = (event: KeyboardEvent): void => {
		if (event.key === 'Escape' || event.key === 'Tab')
		{
			event.preventDefault();
			event.stopPropagation();
			this.#field.focus();
			this.#hide();
		}
	};

	#onLinkFocusOut = (event: FocusEvent): void => {
		if (event.relatedTarget !== this.#field && !this.#isInHint(event.relatedTarget))
		{
			this.#hide();
		}
	};
}

/**
 * The hint of a held field: shown by the focus, Enter moves the focus onto its link,
 * Esc and Tab in the hint bring the focus back into the field and close it.
 */
export function bindFieldHint(
	field: HTMLElement,
	anchor: HTMLElement,
	html: string,
	onMore: () => void,
): () => void
{
	const hint = new FieldHint(field, anchor, html, onMore);
	hint.bind();

	return (): void => hint.destroy();
}

import { Dom, Event, Loc, Tag, Text, Type } from 'main.core';
import { PopupManager } from 'main.popup';
import { Hint } from 'ui.hint';

import { type ScenarioAvailability } from '../../const/types';
import { mapScenario } from '../../infrastructure/service/mappers';
import { LaunchAvailability } from '../../infrastructure/service/launch-availability';
import './launch-control.css';

type AttributeChange = { name: string; before: string | null; applied: string };
type Binding = { release: () => void };

export class LaunchControl
{
	#bindings: Map<HTMLElement, Binding> = new Map();
	#disposed: boolean = false;

	apply(element: HTMLElement, availability: ScenarioAvailability | null = null): HTMLElement
	{
		if (this.#disposed)
		{
			return element;
		}

		this.#bindings.get(element)?.release();
		this.#bindings.delete(element);
		const validated = mapScenario(availability);
		if (!LaunchAvailability.isEnabled() || validated?.allowed)
		{
			return element;
		}

		const description = this.describe(validated);
		const id = `crm-ai-launch-availability-${Text.getRandom(16)}`;
		const wrapper = Tag.render`<span class="crm-ai-launch-availability__wrapper" tabindex="0" role="group"></span>`;
		const status = Tag.render`<span class="crm-ai-launch-availability__description"></span>`;
		status.id = `${id}-description`;
		status.textContent = description;
		wrapper.setAttribute('aria-label', element.getAttribute('aria-label') || element.textContent || description);
		wrapper.setAttribute('aria-disabled', 'true');
		wrapper.setAttribute('aria-describedby', status.id);
		if (element.parentNode)
		{
			Dom.insertBefore(wrapper, element);
		}

		Dom.append(element, wrapper);
		Dom.append(status, wrapper);

		const changes: AttributeChange[] = [];
		const setAttribute = (name: string, value: string): void => {
			changes.push({ name, before: element.getAttribute(name), applied: value });
			element.setAttribute(name, value);
		};
		setAttribute('aria-disabled', 'true');
		setAttribute('tabindex', '-1');
		setAttribute('aria-describedby', [element.getAttribute('aria-describedby'), status.id].filter(Boolean).join(' '));
		if (element.matches('button, input'))
		{
			setAttribute('disabled', '');
		}

		this.#bindings.set(element, this.#bind(element, wrapper, changes, description, id));

		return wrapper;
	}

	#bind(
		element: HTMLElement,
		wrapper: HTMLElement,
		changes: AttributeChange[],
		description: string,
		id: string,
	): Binding
	{
		const hint = Hint.createInstance({ id });
		let active = true;
		const show = (): void => {
			if (active && !this.#disposed)
			{
				hint.show(wrapper, Text.encode(description).replaceAll(/\r?\n/g, '<br>'), false);
			}
		};
		const hide = (): void => hint.hide();
		const blockClick = (event: MouseEvent): void => {
			event.preventDefault();
			event.stopImmediatePropagation();
		};

		const blockKey = (event: KeyboardEvent): void => {
			if (event.key === 'Enter' || event.key === ' ' || event.key === 'Spacebar')
			{
				event.preventDefault();
				event.stopImmediatePropagation();
			}
			else if (event.key === 'Escape')
			{
				hide();
			}
		};
		Event.bind(wrapper, 'click', blockClick, true);
		Event.bind(wrapper, 'keydown', blockKey, true);
		Event.bind(wrapper, 'keyup', blockKey, true);
		Event.bind(wrapper, 'mouseenter', show);
		Event.bind(wrapper, 'mouseleave', hide);
		Event.bind(wrapper, 'focusin', show);
		Event.bind(wrapper, 'focusout', hide);

		return {
			release: () => {
				active = false;
				Event.unbind(wrapper, 'click', blockClick, true);
				Event.unbind(wrapper, 'keydown', blockKey, true);
				Event.unbind(wrapper, 'keyup', blockKey, true);
				Event.unbind(wrapper, 'mouseenter', show);
				Event.unbind(wrapper, 'mouseleave', hide);
				Event.unbind(wrapper, 'focusin', show);
				Event.unbind(wrapper, 'focusout', hide);
				const popup = PopupManager.getPopupById(id);
				popup?.setAnimation(false);
				hint.hide();
				// Let ui.hint finish its queued positioning before destroying this popup.
				setTimeout(() => popup?.destroy(), 0);
				this.#restore(element, wrapper, changes, `${id}-description`);
			},
		};
	}

	#restore(element: HTMLElement, wrapper: HTMLElement, changes: AttributeChange[], descriptionId: string): void
	{
		for (const change of changes)
		{
			this.#restoreAttribute(element, change, descriptionId);
		}

		if (element.parentNode === wrapper)
		{
			if (wrapper.parentNode)
			{
				Dom.insertBefore(element, wrapper);
			}
			else
			{
				Dom.remove(element);
			}
		}

		Dom.remove(wrapper);
	}

	#restoreAttribute(element: HTMLElement, change: AttributeChange, descriptionId: string): void
	{
		const current = element.getAttribute(change.name);
		if (change.name === 'aria-describedby' && current !== change.applied)
		{
			const remaining = (current || '').split(/\s+/).filter((token) => token !== descriptionId).join(' ');
			if (remaining)
			{
				element.setAttribute(change.name, remaining);
			}
			else
			{
				element.removeAttribute(change.name);
			}

			return;
		}

		if (current !== change.applied)
		{
			return;
		}

		if (Type.isNull(change.before))
		{
			element.removeAttribute(change.name);
		}
		else
		{
			element.setAttribute(change.name, change.before);
		}
	}

	describe(availability: ScenarioAvailability | null = null): string
	{
		const validated = mapScenario(availability);
		if (validated?.allowed)
		{
			return '';
		}

		const messages = [...new Set(validated?.reasons.map((reason) => reason.message) || [])];
		for (const permission of validated?.missingPermissions || [])
		{
			if (!messages.some((message) => message.includes(permission.name)))
			{
				messages.push(permission.name);
			}
		}

		return messages.join('\n') || Loc.getMessage('CRM_AI_LAUNCH_AVAILABILITY_ARIA_STATUS') || '';
	}

	dispose(): void
	{
		this.#disposed = true;
		for (const binding of this.#bindings.values())
		{
			binding.release();
		}

		this.#bindings.clear();
	}
}

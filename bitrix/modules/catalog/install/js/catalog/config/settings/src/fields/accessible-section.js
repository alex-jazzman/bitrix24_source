import { Dom, Event, Type } from 'main.core';

/**
 * Gives the header of a collapsible ui.section the semantics of a disclosure button: a tab stop,
 * role="button", aria-expanded and aria-controls, toggling by Enter and Space.
 *
 * ui.section toggles the section by a click on a plain <div> and fires no event, so aria-expanded
 * follows the open-state class of the wrapper through a MutationObserver: it stays in sync with
 * a click as well as with the keyboard, and the methods of the section are left untouched.
 */
export function makeSectionAccessible(section: Object): void
{
	if (!section || section.canCollapse !== true || Type.isStringFilled(section.singleLink?.href))
	{
		return;
	}

	const wrapper = section.render();
	const header = wrapper.querySelector(':scope > .ui-section__header');
	if (!header || Dom.hasClass(header, '--hidden') || header.getAttribute('role') === 'button')
	{
		return;
	}

	const body = wrapper.querySelector(':scope > .ui-section__section-body_inner');
	if (body && !Type.isStringFilled(body.id))
	{
		body.id = `${section.getId()}_body`;
	}

	Dom.attr(header, {
		role: 'button',
		tabindex: '0',
		'aria-controls': body ? body.id : null,
	});
	Dom.addClass(header, 'catalog-settings-section-header');

	const icon = header.querySelector('.ui-section__collapse-icon');
	if (icon)
	{
		Dom.attr(icon, 'aria-hidden', 'true');
	}

	const syncExpanded = () => {
		Dom.attr(header, 'aria-expanded', section.isOpen === true ? 'true' : 'false');
	};
	syncExpanded();

	(new MutationObserver(syncExpanded)).observe(wrapper, { attributes: true, attributeFilter: ['class'] });

	Event.bind(header, 'keydown', (event: KeyboardEvent) => {
		if (event.target !== header || (event.key !== 'Enter' && event.key !== ' '))
		{
			return;
		}

		// Space scrolls the page by default.
		event.preventDefault();
		section.toggle();
	});
}

import { Event, Type } from 'main.core';
import { SidePanel } from 'main.sidepanel';

Event.bind(document, 'click', (event: MouseEvent): void => {
	const target = event.target;
	if (!Type.isElementNode(target))
	{
		return;
	}

	if (!target.matches('input[name="cancel"]'))
	{
		return;
	}

	const formId = target.closest('form')?.id;
	if (formId !== 'form_CRM_TAX_EDIT_FORM' && formId !== 'form_CRM_VAT_EDIT')
	{
		return;
	}

	const slider = SidePanel.Instance.getSliderByWindow(window);
	if (!slider?.isOpen())
	{
		return;
	}

	event.preventDefault();
	event.stopPropagation();
	slider.close();
}, true);

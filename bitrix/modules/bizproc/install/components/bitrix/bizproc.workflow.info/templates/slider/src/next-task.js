import { Dom, Runtime, Tag, Text, Type } from 'main.core';

import { TEST_ID } from './test-id';

/**
 * Writes the name and the description of the next task into the skeleton of the card and returns the node of the
 * description, if there is one. Both views of the card keep the same hooks, so the next task is drawn without
 * asking which view is on screen: the name goes into the first subject (the status of a process is a later one).
 */
export function renderNextTaskHeader(
	workflowContent: HTMLElement,
	taskName: string,
	description: string,
): ?HTMLElement
{
	const subject = workflowContent.querySelector('.bp-workflow-info__subject');
	if (subject)
	{
		subject.innerText = taskName;
	}

	const desc = workflowContent.querySelector('.bp-workflow-info__desc-inner');
	if (desc)
	{
		const descWrap = desc.closest('.bp-workflow-info__tabs-block');
		if (description.length > 0)
		{
			Dom.removeClass(descWrap, 'block-hidden');
		}
		else
		{
			Dom.addClass(descWrap, 'block-hidden');
		}

		desc.innerHTML = description;
	}

	return desc;
}

/**
 * Draws the rows of the fields of the next task into the form, or hides the block of the fields when the task has
 * none. The widgets of the rows of the previous task are destroyed by the card before the call.
 */
export function renderNextTaskFields(workflowContent: HTMLElement, taskForm: ?HTMLFormElement, data: Object): void
{
	const taskFields = workflowContent.querySelector('.bp-workflow-info__editor');
	if (Type.isArray(data.html) && data.html.length > 0)
	{
		Dom.removeClass(taskFields, 'block-hidden');
		Dom.clean(taskForm);
		data.html.forEach((renderedControl, controlId) => {
			const fieldData = data.additionalParams?.FIELDS?.[controlId];
			if (fieldData)
			{
				const labelClass = fieldData.Required ? 'ui-form-label --required' : 'ui-form-label';
				const description = Type.isStringFilled(fieldData.Description) ? fieldData.Description.trim() : '';
				const hintNode = description === ''
					? ''
					: Tag.render`
						<span
							class="bp-workflow-info__field-hint"
							data-testid="task-field-hint"
							data-hint="${Text.encode(description)}"
						></span>
					`;
				// the marker of a row drops the `[]` of a multi-value field, so the row of a field
				// is reached by one and the same marker in both renders of the form
				const testId = TEST_ID.field + String(fieldData.Id).replace('[]', '');
				const node = Tag.render`
					<div
						class="ui-form-row"
						data-cid="${Text.encode(fieldData.Id)}"
						data-testid="${Text.encode(testId)}"
					>
						<div class="${labelClass}">
							<div class="ui-ctl-label-text">${Text.encode(fieldData.Name)}${hintNode}</div>
						</div>
						<div class="ui-form-content"></div>
					</div>
				`;

				Runtime.html(node.querySelector('.ui-form-content'), renderedControl);
				taskForm.append(node);
			}
		});
	}
	else
	{
		Dom.addClass(taskFields, 'block-hidden');
	}
}

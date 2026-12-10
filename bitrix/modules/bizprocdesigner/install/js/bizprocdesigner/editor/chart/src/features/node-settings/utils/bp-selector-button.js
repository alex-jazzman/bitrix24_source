import { ValueSelector } from '../../../entities/common-node-settings';

const SELECTOR_BUTTON_ROLE = 'bp-selector-button';

function findSelectorButton(target: ?EventTarget): ?HTMLElement
{
	if (!(target instanceof HTMLElement))
	{
		return null;
	}

	const button = target.closest(`[data-role="${SELECTOR_BUTTON_ROLE}"]`);

	return button instanceof HTMLElement ? button : null;
}

function findTargetInput(form: ?HTMLElement, button: HTMLElement): ?HTMLElement
{
	const propsAttribute = button.getAttribute('data-bp-selector-props');
	if (propsAttribute)
	{
		const controlId = (JSON.parse(propsAttribute))?.controlId ?? null;
		if (controlId && form)
		{
			const controlById = form.querySelector(`#${CSS.escape(controlId)}`);
			if (controlById)
			{
				return controlById;
			}
		}
	}

	return button
		.closest('.field-row')
		?.querySelector('input[type="text"], textarea')
		?? null
	;
}

async function insertSelectedValue(button: HTMLElement, context): Promise<void>
{
	const {
		form, store, block, portId, connectedBlocks = null, evaluationStage, sourceContext = null, onChange,
	} = context;
	const inputElement = findTargetInput(form, button);
	if (!inputElement)
	{
		return;
	}

	const selector = new ValueSelector(store, block, portId, connectedBlocks, evaluationStage, sourceContext);
	try
	{
		const value = await selector.show(button);
		const beforePart = inputElement.value.slice(0, inputElement.selectionEnd || 0);
		const afterPart = inputElement.value.slice(inputElement.selectionEnd || 0);

		inputElement.value = beforePart + value + afterPart;
		inputElement.selectionEnd = beforePart.length + value.length;
		inputElement.focus();
		// Reported for the spec of the insert: the click hands control back before the value lands.
		context.onValueInserted?.({ button, inputElement, value });
		inputElement.dispatchEvent(new window.Event('change', { bubbles: true }));
		onChange();
	}
	catch (error)
	{
		console.error(error);
	}
}

// The very check handleBpSelectorButtonClick makes, exposed so a form-wide handler can filter the
// click before it builds a context of its own.
export function isBpSelectorButtonTarget(target: ?EventTarget): boolean
{
	return findSelectorButton(target) !== null;
}

export function handleBpSelectorButtonClick(event: MouseEvent, context): void
{
	const button = findSelectorButton(event.target);
	if (!button)
	{
		return;
	}

	event.stopPropagation();
	void insertSelectedValue(button, context);
}

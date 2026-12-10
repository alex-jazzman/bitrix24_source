import { Dom, Type } from 'main.core';

const DEFAULT_CONTROL_SELECTOR = 'input:not([type="hidden"]), select, textarea';

export type LabelFormControlsOptions = {
	blockSelector: string,
	labelSelector: string,
	contentSelector?: string,
	controlSelector?: string,
	groupSelector?: string,
};

export type LabelControlsOptions = {
	controlSelector?: string,
	groupSelector?: string,
};

function readLabel(text: string): string
{
	return text.replaceAll('*', '').replace(/:\s*$/, '').trim();
}

function hasAccessibleName(control: HTMLElement): boolean
{
	const labels = (control as HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement).labels;

	return Boolean(
		control.getAttribute('aria-label')
		|| control.getAttribute('aria-labelledby')
		|| (labels !== null && labels !== undefined && labels.length > 0),
	);
}

function querySelfAndDescendants(node: HTMLElement, selector: string): HTMLElement[]
{
	const descendants = [...node.querySelectorAll<HTMLElement>(selector)];

	return node.matches(selector) ? [node, ...descendants] : descendants;
}

function applyLabel(container: HTMLElement, label: string, options: LabelControlsOptions): void
{
	const controlSelector = Type.isStringFilled(options.controlSelector)
		? (options.controlSelector as string)
		: DEFAULT_CONTROL_SELECTOR;

	container.querySelectorAll<HTMLElement>(controlSelector).forEach((control) => {
		if (!hasAccessibleName(control))
		{
			Dom.attr(control, 'aria-label', label);
		}
	});

	if (!Type.isStringFilled(options.groupSelector))
	{
		return;
	}

	// a composite selector keeps the names of its own buttons, the field title names the whole of it
	querySelfAndDescendants(container, options.groupSelector as string).forEach((group) => {
		if (hasAccessibleName(group))
		{
			return;
		}

		if (!group.hasAttribute('role'))
		{
			Dom.attr(group, 'role', 'group');
		}

		Dom.attr(group, 'aria-label', label);
	});
}

export function labelFormControls(root: HTMLElement, options: LabelFormControlsOptions): void
{
	if (!Type.isDomNode(root))
	{
		return;
	}

	if (!Type.isStringFilled(options?.blockSelector) || !Type.isStringFilled(options?.labelSelector))
	{
		return;
	}

	// inner blocks go first: the title closest to a control wins, an untitled inner block gets the outer one
	const blocks = querySelfAndDescendants(root, options.blockSelector).reverse();

	blocks.forEach((block) => {
		const labelNode = block.querySelector<HTMLElement>(options.labelSelector);
		if (!labelNode)
		{
			return;
		}

		const label = readLabel(labelNode.textContent ?? '');
		if (label === '')
		{
			return;
		}

		// the start form keeps controls right inside the block, the task card wraps them
		const content = Type.isStringFilled(options.contentSelector)
			? block.querySelector<HTMLElement>(options.contentSelector as string)
			: block;
		if (!content)
		{
			return;
		}

		applyLabel(content, label, options);
	});
}

/**
 * Names the controls of a container by a title the caller renders next to them.
 */
export function labelControls(container: HTMLElement, label: string, options: LabelControlsOptions = {}): void
{
	if (!Type.isDomNode(container) || !Type.isString(label))
	{
		return;
	}

	const text = readLabel(label);
	if (text === '')
	{
		return;
	}

	applyLabel(container, text, options ?? {});
}

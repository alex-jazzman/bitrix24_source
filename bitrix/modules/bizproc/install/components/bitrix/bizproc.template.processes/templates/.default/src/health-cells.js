import { Dom, Loc, Reflection, Type } from 'main.core';

// The classes of these extensions are read off their globals when a cell is filled, not bound by a named
// import: a named import hands the bundle an external that is read as soon as the script runs, and a page
// that has not loaded the extension (the unit harness of the template does not) would fail on it at once.
// The bare imports keep both extensions among the dependencies of the template.
import 'ui.buttons';
import 'ui.system.label';

type HealthState = 'attention' | 'ok' | 'unknown';

type ForgottenCellOptions = {
	format: (value: number) => string,
	onOpen?: (anchor: HTMLElement, templateId: number) => void,
};

/** What a number becomes when nobody counted it: the cell does not make a zero up. */
const NO_NUMBER = '—';

const STATE_PHRASES: { [HealthState]: string } = {
	attention: 'BIZPROC_TEMPLATE_PROCESSES_STATE_ATTENTION',
	ok: 'BIZPROC_TEMPLATE_PROCESSES_STATE_OK',
	unknown: 'BIZPROC_TEMPLATE_PROCESSES_STATE_UNKNOWN',
};

const STATE_LABEL_STYLES: { [HealthState]: string } = {
	attention: 'TINTED_WARNING',
	ok: 'TINTED_SUCCESS',
	unknown: 'TINTED_NO_ACCENT',
};

/**
 * Lays out the state of a template as a label of the design system. A value the client does not know
 * reads as "no data" rather than as a state the server never answered.
 */
export function fillStateCell(cell: HTMLElement, state: HealthState | null): void
{
	const knownState = Object.keys(STATE_PHRASES).includes(state) ? state : 'unknown';
	const { Label, LabelStyle, LabelSize } = Reflection.getClass('BX.UI.System.Label');

	const label = new Label({
		value: Loc.getMessage(STATE_PHRASES[knownState]),
		style: LabelStyle[STATE_LABEL_STYLES[knownState]],
		size: LabelSize.SM,
	});

	replaceValue(cell, label.render());
	settle(cell);
}

/**
 * Lays out the number of the forgotten processes of a template. Only a positive number opens the list:
 * a zero has nothing to show, and a missing number is a failed count, which is not a zero either.
 */
export function fillForgottenCell(cell: HTMLElement, forgotten: number | null, options: ForgottenCellOptions): void
{
	if (Type.isNumber(forgotten) && forgotten > 0)
	{
		replaceValue(cell, renderOpenButton(templateIdOf(cell), options.format(forgotten), options.onOpen));
	}
	else
	{
		const text = forgotten === 0 ? Loc.getMessage('BIZPROC_TEMPLATE_PROCESSES_FORGOTTEN_NONE') : NO_NUMBER;
		replaceValue(cell, null).textContent = text;
	}

	settle(cell);
}

function renderOpenButton(
	templateId: number,
	text: string,
	onOpen?: (anchor: HTMLElement, templateId: number) => void,
): HTMLElement
{
	const { Button, AirButtonStyle, ButtonSize } = Reflection.getClass('BX.UI');

	const button = new Button({
		text,
		useAirDesign: true,
		style: AirButtonStyle.PLAIN_ACCENT,
		size: ButtonSize.EXTRA_SMALL,
		noCaps: true,
		dataset: { role: 'open-forgotten' },
		// The cell stands inside the form of the grid, where a button without a type submits the form.
		props: {
			type: 'button',
			'aria-haspopup': 'dialog',
			'aria-label': Loc.getMessage('BIZPROC_TEMPLATE_PROCESSES_FORGOTTEN_COUNT_LABEL', { '#COUNT#': text }),
		},
		// The grid ticks the checkbox of a row on any click that bubbles up to the row, and Enter or Space
		// on the button clicks it as well: opening the list is not a choice of the row.
		onclick: (clickedButton, event: MouseEvent) => {
			event.stopPropagation();

			if (Type.isFunction(onOpen))
			{
				onOpen(button.getContainer(), templateId);
			}
		},
	});

	return button.render();
}

/** The server draws the value slot with a skeleton in it; a cell without the slot is filled as a whole. */
function replaceValue(cell: HTMLElement, node: HTMLElement | null): HTMLElement
{
	const slot = cell.querySelector('[data-role="value"]') ?? cell;

	Dom.clean(slot);

	if (node)
	{
		Dom.append(node, slot);
	}

	return slot;
}

function settle(cell: HTMLElement): void
{
	Dom.attr(cell, 'aria-busy', null);
}

function templateIdOf(cell: HTMLElement): number
{
	const templateId = Number(cell.dataset.templateId);

	return Number.isInteger(templateId) ? templateId : 0;
}

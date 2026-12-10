/**
 * A setting a constructor only follows - the mode of the response fields (AC-014), the deadline switch
 * (AC-032) - is an ordinary SELECT of the settings form, rendered by the dialog itself. The control is
 * looked up inside the form the constructor belongs to, so a second form on the page - another node
 * opened next to this one - cannot answer for this one. The dialog always renders its markup inside a
 * form of its own, so a constructor without one has no control to follow rather than the whole document.
 */
export function findFormControl(container: HTMLElement | null, name: string): HTMLSelectElement | null
{
	const form = container?.closest('form') ?? null;

	return form === null ? null : form.querySelector<HTMLSelectElement>(`select[name="${name}"]`);
}

/**
 * Value of an ordinary field of the settings form - the name of the task, its description, its executors.
 * The dialog renders them itself, so the preview of the task reads them from the form the constructor
 * belongs to. A field the map of the activity does not hold - and a constructor the dialog rendered
 * outside a form - reads as an empty one, never as a field of a neighbouring form.
 */
export function readFormFieldValue(container: HTMLElement | null, name: string): string
{
	const control = container?.closest('form')?.querySelector<HTMLInputElement>(`[name="${name}"]`);

	return control?.value ?? '';
}

/**
 * The nodes of the standard controls the dialog rendered for the constructors, provided by the class of
 * the activity and injected by the constructor that shows one. The application owns them: a constructor
 * only borrows a node while it is on screen, so hiding the constructor keeps the control and its value.
 */
export const FORM_CONTROLS_KEY: string = 'bizprocTaskNodeFormControls';

/**
 * Holders of those controls by logical name, as the dialog names them (`controlIds`). A holder the dialog
 * did not render is left out: a constructor without its control shows nothing instead of failing to open.
 */
export function resolveFormControls(controlIds: Record<string, string>): Record<string, HTMLElement>
{
	const controls: Record<string, HTMLElement> = {};

	Object.entries(controlIds).forEach(([name, elementId]: [string, string]) => {
		const control = document.getElementById(elementId);
		if (control !== null)
		{
			controls[name] = control;
		}
	});

	return controls;
}

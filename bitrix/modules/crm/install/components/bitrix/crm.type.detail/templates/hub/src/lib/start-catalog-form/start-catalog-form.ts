import { type HubBaseline } from '../hub-baseline/hub-baseline';

// One CRM form of this smart process, as the component prepared it for the form.
export type StartCatalogForm = {
	id: number;
	name: string;
};

// A line of the choice: the empty one takes the form off the smart process.
export type StartCatalogChoice = {
	id: number | null;
	name: string;
};

// What became of the form saved in the settings (BindingState of the server).
export type StartCatalogBindingState = 'none' | 'live' | 'deleted' | 'inactive' | 'unsuitable';

export type StartCatalogMeta = {
	forms: StartCatalogForm[];
	isNew: boolean;
	entityTypeId: number;
	bindingState: StartCatalogBindingState;
	boundFormId: number;
};

const DEFAULT_META: StartCatalogMeta = Object.freeze({
	forms: [],
	isNew: true,
	entityTypeId: 0,
	bindingState: 'none',
	boundFormId: 0,
});

const BINDING_WARNINGS: Partial<Record<StartCatalogBindingState, string>> = Object.freeze({
	deleted: 'CRM_TYPE_DETAIL_HUB_START_CATALOG_WARNING_DELETED',
	inactive: 'CRM_TYPE_DETAIL_HUB_START_CATALOG_WARNING_INACTIVE',
	unsuitable: 'CRM_TYPE_DETAIL_HUB_START_CATALOG_WARNING_UNSUITABLE',
});

// The decisions of the control, kept out of it on purpose: a Vue control of the hub cannot be
// imported by the unit harness (it pulls the design system in at load), and these are exactly the
// answers the screen is judged by.
export function readStartCatalogMeta(baseline: HubBaseline): StartCatalogMeta
{
	const meta = baseline.startCatalogMeta;
	if (!isObjectLike(meta))
	{
		return DEFAULT_META;
	}

	const raw = meta as Record<string, unknown>;

	return {
		forms: readForms(raw.forms),
		isNew: Boolean(raw.isNew),
		entityTypeId: toPositiveNumber(raw.entityTypeId) ?? 0,
		bindingState: readBindingState(raw.bindingState),
		boundFormId: toPositiveNumber(raw.boundFormId) ?? 0,
	};
}

export function readStartCatalogForms(baseline: HubBaseline): StartCatalogForm[]
{
	return readStartCatalogMeta(baseline).forms;
}

export function readStartCatalogFormId(baseline: HubBaseline, valueKey: string): number | null
{
	return toPositiveNumber(baseline[valueKey]);
}

// The form the choice shows as selected. A form that is no longer among the forms of the smart
// process (deleted, switched off, re-pointed) counts as no choice at all, the same way the catalog
// itself treats it.
export function findSelectedStartCatalogForm(baseline: HubBaseline, valueKey: string): StartCatalogForm | null
{
	const formId = readStartCatalogFormId(baseline, valueKey);
	if (formId === null)
	{
		return null;
	}

	return readStartCatalogForms(baseline).find((form) => form.id === formId) ?? null;
}

// A smart process that does not exist yet has no forms of its own: the choice and the creation of a
// form wait until it is saved.
export function isStartCatalogFormDisabled(baseline: HubBaseline): boolean
{
	return readStartCatalogMeta(baseline).isNew;
}

// The saved form the smart process can no longer open. It stays in the choice as an item of its own,
// so saving the other settings does not drop the binding the employee has not touched.
export function readUnavailableStartCatalogFormId(baseline: HubBaseline): number | null
{
	const meta = readStartCatalogMeta(baseline);

	return (BINDING_WARNINGS[meta.bindingState] && meta.boundFormId > 0) ? meta.boundFormId : null;
}

export function readStartCatalogChoices(baseline: HubBaseline, unavailableName: string): StartCatalogForm[]
{
	const forms = readStartCatalogForms(baseline);
	const unavailableId = readUnavailableStartCatalogFormId(baseline);

	return unavailableId === null ? forms : addStartCatalogForm(forms, { id: unavailableId, name: unavailableName });
}

// Phrase code of the warning, shown while the unavailable form is still the chosen one.
export function findStartCatalogBindingWarning(baseline: HubBaseline, valueKey: string): string | null
{
	const unavailableId = readUnavailableStartCatalogFormId(baseline);
	if (unavailableId === null || readStartCatalogFormId(baseline, valueKey) !== unavailableId)
	{
		return null;
	}

	return BINDING_WARNINGS[readStartCatalogMeta(baseline).bindingState] ?? null;
}

export function buildStartCatalogMenuChoices(forms: StartCatalogForm[], emptyName: string): StartCatalogChoice[]
{
	return [{ id: null, name: emptyName }, ...forms];
}

export function addStartCatalogForm(forms: StartCatalogForm[], created: StartCatalogForm): StartCatalogForm[]
{
	return forms.some((form) => form.id === created.id) ? forms : [...forms, created];
}

function readForms(raw: unknown): StartCatalogForm[]
{
	if (!Array.isArray(raw))
	{
		return [];
	}

	return raw
		.map((item) => {
			const form = isObjectLike(item) ? (item as Record<string, unknown>) : {};
			const id = toPositiveNumber(form.id);

			return id === null ? null : { id, name: String(form.name ?? '') };
		})
		.filter(Boolean) as StartCatalogForm[]
	;
}

function readBindingState(raw: unknown): StartCatalogBindingState
{
	const states: StartCatalogBindingState[] = ['none', 'live', 'deleted', 'inactive', 'unsuitable'];

	return states.find((state) => state === raw) ?? 'none';
}

function toPositiveNumber(raw: unknown): number | null
{
	const value = Number(raw ?? 0);

	return Number.isFinite(value) && value > 0 ? value : null;
}

function isObjectLike(value: unknown): boolean
{
	return value !== null && Object(value) === value;
}

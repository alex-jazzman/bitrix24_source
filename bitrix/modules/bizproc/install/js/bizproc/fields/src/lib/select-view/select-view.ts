import { Type } from 'main.core';
import { type Property } from '../../const/type';

/**
 * Which shape a list field is drawn in. `Dropdown` is the text control whose options are picked in
 * a menu; `List` is the group of radios or checkboxes. Both are values of the property: the
 * dropdown one is `Select::VIEW_TYPE_MENU`, what the backend writes, while `'checkbox'` has no
 * server constant and is written only by whoever wants the field drawn as a list.
 */
export const SelectView = Object.freeze({
	List: 'checkbox',
	Dropdown: 'menu',
});

export type SelectViewValue = typeof SelectView[keyof typeof SelectView];

const VIEW_SETTING = 'ViewType';

/**
 * The view a property asks for. Only a strict `'checkbox'` asks for the list; the dropdown is the
 * default for an absent key and the fallback for an unknown value, so a field is never left in a
 * shape the core cannot draw.
 */
export function readSelectView(property: Property): SelectViewValue
{
	const settings = property.Settings;
	const view = Type.isPlainObject(settings) ? settings[VIEW_SETTING] : null;

	return view === SelectView.List ? SelectView.List : SelectView.Dropdown;
}

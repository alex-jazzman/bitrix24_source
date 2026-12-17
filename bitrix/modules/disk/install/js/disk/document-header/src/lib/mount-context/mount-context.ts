import { HeaderElement, type HeaderElementValue } from '../../const/element';
import { mapCompositionDtoToModel } from '../../infrastructure/service/document-header/mappers';

/**
 * Elements the header serves by asking the controller, and the controller knows the opening by its session.
 * The renaming is not one of them: an opening without a session renames by the object.
 */
const SessionBoundElements: ReadonlySet<HeaderElementValue> = new Set([HeaderElement.Presence]);

/**
 * Whether the opening cannot be served without the session of the document: the page carried no
 * usable description, or the description asks for an element fetched from the controller.
 */
export function requiresDocumentSession(response: unknown): boolean
{
	const composition = mapCompositionDtoToModel(response);

	return composition === null
		|| composition.elements.some((element: HeaderElementValue) => SessionBoundElements.has(element))
	;
}

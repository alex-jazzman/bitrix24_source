import { Core } from 'im.v2.application.core';
import { FooterElementBehavior, type AnyFooterElement, type FooterRow } from 'im.v2.const';

const supportedBehaviors: Set<string> = new Set(Object.values(FooterElementBehavior));

// The rule the server holds: FooterElement::isAllowedFor().
const isAddressedToCurrentUser = (element: AnyFooterElement): boolean => {
	return element.forUsers === undefined || element.forUsers.includes(Core.getUserId());
};

/**
 * Rows as the author laid them out, minus the elements this client must not draw: an unknown
 * behaviour is silently skipped rather than shown as an error (AC-021, ERR-008), and an element
 * addressed to other users is skipped the same way. A row left empty by that filter is dropped so
 * it takes no space. The footer it was given stays as the server sent it: the choice is made on
 * every draw, so a new list of users brings the element back without touching the store.
 */
export const supportedRows = (footer?: FooterRow[] | null): FooterRow[] => {
	return (footer ?? [])
		.map((row: FooterRow) => {
			return row.filter((element) => {
				return supportedBehaviors.has(element.type) && isAddressedToCurrentUser(element);
			});
		})
		.filter((row: FooterRow) => row.length > 0);
};

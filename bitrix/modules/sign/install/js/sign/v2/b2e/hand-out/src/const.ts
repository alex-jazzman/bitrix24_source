/** An item of a selector as it is addressed from the outside: the entity it belongs to and its own id. */
export type SelectorItemId = [string, number | string];

/** The source of the field of the documents - templates and the sets they are grouped into (API-06). */
export const DOCUMENT_ENTITY_ID = 'sign-template';

/** A set of templates as its source marks it apart from a single template. */
export const DOCUMENT_SET_ENTITY_TYPE = 'folder';

export const RECIPIENT_SIGNERS_LIST_ENTITY_ID = 'signers-list';

/**
 * The recipients of the hand-out: people, departments and groups of employees. A group is never unfolded
 * into people here - the composition behind it is read on the server (AC-002, AC-003).
 */
export const RECIPIENT_ENTITIES = [
	{
		id: 'user',
		options: { intranetUsersOnly: true },
	},
	{
		id: 'structure-node',
		options: {
			selectMode: 'usersAndDepartments',
			fillRecentTab: true,
			allowFlatDepartments: true,
		},
	},
	{
		id: RECIPIENT_SIGNERS_LIST_ENTITY_ID,
	},
];

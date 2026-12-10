import { Type } from 'main.core';

// The shapes are written out rather than imported: a lib knows nothing of the model.
type AddresseeType = 'user' | 'department' | 'team';

export type SelectedAddressee = {
	type: AddresseeType,
	id: number,
	// Whether the nested departments or teams are reached too; an employee has none.
	includeNested: boolean,
	title: string,
	avatar: string | null,
	isAvailable: boolean,
};

/**
 * The item of the recipient field of a limit that stands for a department drawn out of rows marked
 * in the list. It comes from no provider of the picker: it is put into the field as it is, holds
 * the rows it was drawn from and is never resolved anew.
 */
export const QUOTA_SNAPSHOT_ENTITY = 'disk-quota-department-snapshot';

export type SnapshotAddressee = {
	type: 'department-snapshot',
	id: string,
	includeNested: boolean,
	title: string,
	avatar: null,
	isAvailable: true,
};

// An addressee of a limit: an employee, a department of the intranet structure or a snapshot.
export type QuotaAddressee = SelectedAddressee | SnapshotAddressee;

// What the picker is to show chosen: an addressee of the editor or one the picker handed over.
export type PreselectedAddressee = {
	type: string,
	id: number,
	includeNested?: boolean,
};

const USER_ENTITY = 'user';
const DEPARTMENT_ENTITY = 'department';
const NODE_ENTITY = 'structure-node';
const TEAM_NODE_TYPE = 'team';
// The picker names the item of a department or a team without its nested ones by this postfix.
const FLAT_POSTFIX = ':F';

// The item of ui.entity-selector as far as the rule reads it. Written out here so that the picker,
// fetched on demand, is not named among the dependencies of the section.
export type SelectorItem = {
	getEntityId: () => string,
	getId: () => number | string,
	getTitle: () => string,
	getAvatar: () => string | null,
	getCustomData: () => { get: (key: string) => unknown },
};

export type SelectorEntity = {
	id: string,
	options: Record<string, unknown>,
};

export type SelectorAvailability = {
	departmentsAvailable: boolean,
	teamsAvailable: boolean,
};

// Employees always; departments of the intranet structure and teams of the HR structure where the portal has them.
export function selectorEntities(availability: SelectorAvailability): SelectorEntity[]
{
	// External users and guests write to Disk too; a mail user has nothing to write to.
	const entities: SelectorEntity[] = [{
		id: USER_ENTITY,
		options: {
			intranetUsersOnly: false,
			emailUsers: false,
			inviteEmployeeLink: false,
			inviteGuestLink: false,
		},
	}];

	if (availability.departmentsAvailable)
	{
		entities.push({
			id: DEPARTMENT_ENTITY,
			options: {
				selectMode: 'departmentsOnly',
				allowFlatDepartments: true,
				allowSelectRootDepartment: true,
			},
		});
	}

	// Departments of the HR structure are not offered: a department is chosen from the intranet one.
	// Without multiple tabs the provider puts every node on the departments tab, which the dialog lacks.
	if (availability.teamsAvailable)
	{
		entities.push({
			id: NODE_ENTITY,
			options: {
				selectMode: 'departmentsOnly',
				includedNodeEntityTypes: [TEAM_NODE_TYPE],
				useMultipleTabs: true,
			},
		});
	}

	return entities;
}

/**
 * Employees always and departments of the intranet structure where the portal has them, picked
 * either as a whole department or employee by employee from inside it. A limit is never assigned
 * to a team of the HR structure, so teams are not offered.
 */
export function quotaSelectorEntities(departmentsAvailable: boolean): SelectorEntity[]
{
	const [userEntity] = selectorEntities({ departmentsAvailable: false, teamsAvailable: false });
	if (!departmentsAvailable)
	{
		return [userEntity];
	}

	return [userEntity, {
		id: DEPARTMENT_ENTITY,
		options: {
			selectMode: 'usersAndDepartments',
			allowFlatDepartments: true,
			allowSelectRootDepartment: true,
		},
	}];
}

// The addressee of a limit the chosen item stands for, or nothing where it is none.
export function toQuotaAddressee(item: SelectorItem): QuotaAddressee | null
{
	const entityId = item.getEntityId();

	if (entityId === QUOTA_SNAPSHOT_ENTITY)
	{
		return {
			type: 'department-snapshot',
			id: String(item.getId()),
			includeNested: Boolean(item.getCustomData().get('includeNested')),
			title: item.getTitle(),
			avatar: null,
			isAvailable: true,
		};
	}

	if (entityId !== USER_ENTITY && entityId !== DEPARTMENT_ENTITY)
	{
		return null;
	}

	return toAddressee(item);
}

export function toQuotaPreselected(addressee: QuotaAddressee): [string, number | string]
{
	return addressee.type === 'department-snapshot'
		? [QUOTA_SNAPSHOT_ENTITY, addressee.id]
		: toPreselected(addressee);
}

// The addressee the chosen item stands for, or nothing where the item is no addressee of a rule.
export function toAddressee(item: SelectorItem): SelectedAddressee | null
{
	const entityId = item.getEntityId();

	if (entityId === USER_ENTITY)
	{
		const id = toWholeId(item.getId());
		const avatar = item.getAvatar();

		return id === null ? null : {
			type: 'user',
			id,
			includeNested: false,
			title: item.getTitle(),
			avatar: Type.isStringFilled(avatar) ? avatar : null,
			isAvailable: true,
		};
	}

	if (entityId === DEPARTMENT_ENTITY)
	{
		return toScopedAddressee(item, 'department');
	}

	if (entityId === NODE_ENTITY && item.getCustomData().get('nodeEntityType') === TEAM_NODE_TYPE)
	{
		return toScopedAddressee(item, 'team');
	}

	return null;
}

export function toPreselected(addressee: PreselectedAddressee): [string, number | string]
{
	if (addressee.type === 'user')
	{
		return [USER_ENTITY, addressee.id];
	}

	const entityId = addressee.type === 'team' ? NODE_ENTITY : DEPARTMENT_ENTITY;

	return addressee.includeNested === false
		? [entityId, `${addressee.id}${FLAT_POSTFIX}`]
		: [entityId, addressee.id];
}

function toScopedAddressee(item: SelectorItem, type: 'department' | 'team'): SelectedAddressee | null
{
	const rawId = String(item.getId());
	const isFlat = rawId.endsWith(FLAT_POSTFIX);
	const id = toWholeId(isFlat ? rawId.slice(0, -FLAT_POSTFIX.length) : item.getId());

	return id === null ? null : {
		type,
		id,
		includeNested: !isFlat,
		title: item.getTitle(),
		avatar: null,
		isAvailable: true,
	};
}

function toWholeId(id: number | string): number | null
{
	const value = Type.isNumber(id) ? id : (/^\d+$/.test(String(id)) ? Number(id) : Number.NaN);

	return Number.isInteger(value) && value > 0 ? value : null;
}

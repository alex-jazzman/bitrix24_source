export type TypePlacement = 'primary' | 'additional';

export type TypeLists = {
	typeIds: number[],
	additionalTypeIds: number[],
};

export type TypeListAction = 'addTypeId' | 'removeTypeId' | 'addAdditionalTypeId' | 'removeAdditionalTypeId';

// Where a type picked in this workplace goes. A type whose primary workplace is another one stays primary there and
// becomes an additional type here; a type of CRM or of this workplace is primary here.
export function resolveTypePlacement(itemAutomatedSolutionId: number, currentAutomatedSolutionId: number): TypePlacement
{
	const itemId = Number(itemAutomatedSolutionId) || 0;
	const currentId = Number(currentAutomatedSolutionId) || 0;

	if (itemId > 0 && itemId !== currentId)
	{
		return 'additional';
	}

	return 'primary';
}

// The list the type is bound through now, null for a type bound through none.
export function findTypePlacement(typeId: number, lists: TypeLists): TypePlacement | null
{
	if (lists.typeIds.includes(typeId))
	{
		return 'primary';
	}

	if (lists.additionalTypeIds.includes(typeId))
	{
		return 'additional';
	}

	return null;
}

export function resolveTypeListAction(placement: TypePlacement, checked: boolean): TypeListAction
{
	if (placement === 'additional')
	{
		return checked ? 'addAdditionalTypeId' : 'removeAdditionalTypeId';
	}

	return checked ? 'addTypeId' : 'removeTypeId';
}

// The rights warning follows the primary types only: the additional ones do not take part in the rights.
export function hasPrimaryTypesChanged(typeIds: number[], originalTypeIds: number[]): boolean
{
	return typeIds.some((id) => !originalTypeIds.includes(id))
		|| originalTypeIds.some((id) => !typeIds.includes(id));
}

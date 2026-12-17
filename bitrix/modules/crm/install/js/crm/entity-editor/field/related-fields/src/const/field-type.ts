// The dictionary of the value types of the related fields: the type of a value (block data) and of a descriptor.
// A window control exists for all of them but crm_requisite (the registry of the controls); a new type goes
// into this dictionary and into the registry together.
export const FieldType = Object.freeze({
	String: 'string',
	Integer: 'integer',
	Double: 'double',
	Boolean: 'boolean',
	Url: 'url',
	Date: 'date',
	Datetime: 'datetime',
	Enumeration: 'enumeration',
	CrmStatus: 'crm_status',
	Employee: 'employee',
	User: 'user',
	Money: 'money',
	CrmEntity: 'crm_entity',
	CrmMultifield: 'crm_multifield',
	CrmAddress: 'crm_address',
	CrmRequisite: 'crm_requisite',
});

const KNOWN_TYPES: ReadonlySet<string> = new Set(Object.values(FieldType));

// A type outside the dictionary breaks the contract: the core shows such a field read-only
export function isKnownType(type: string): boolean
{
	return KNOWN_TYPES.has(type);
}

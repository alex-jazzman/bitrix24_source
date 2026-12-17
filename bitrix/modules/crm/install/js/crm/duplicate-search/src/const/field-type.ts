// Wire values of `RuleField.type` — mirrors ValueNormalizer::TYPE_* on the server. Only the types
// the client actually reasons about are listed; everything else stays an opaque string.
export const FieldType = Object.freeze({
	Phone: 'phone',
	Email: 'email',
	Requisite: 'requisite',
	Link: 'link',
});

export type FieldTypeValue = typeof FieldType[keyof typeof FieldType];

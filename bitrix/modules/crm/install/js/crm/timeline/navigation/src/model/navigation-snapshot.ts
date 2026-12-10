import { Text, Type } from 'main.core';

export type NavigationOwner = {
	entityTypeId: number,
	entityId: number,
	categoryId: number,
};
export const TypeMode = Object.freeze({
	Only: 'only',
	Except: 'except',
});
export type TypeModeValue = 'only' | 'except';
export type NavigationSnapshotV2 = {
	schemaVersion: 2,
	viewId: string,
	scopeId: string,
	owner: NavigationOwner,
	native:
	{
		fields: Record<string, unknown>,
		find: string,
		preset:
		{
			id: string | null,
			fingerprint: string | null
		},
	},
	crm:
	{
		typeMode: TypeModeValue,
		typeKeys: string[],
		typeIdentities: Record<string, string>,
	},
};
export type NativeSnapshot = NavigationSnapshotV2['native'];
export type SnapshotExpectation = {
	viewId?: string,
	scopeId?: string,
	owner?: NavigationOwner
};
const UUID_V4 = /^[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/i;
export function createViewId(): string
{
	const bytes = new Uint8Array(16);
	if (Type.isFunction(globalThis.crypto?.getRandomValues))
	{
		globalThis.crypto.getRandomValues(bytes);
	}
	else
	{
		const seed = Text.getRandom(32);
		for (let index = 0; index < bytes.length; index++)
		{
			bytes[index] = (seed.codePointAt(index) ?? 0) ^ (seed.codePointAt(index + bytes.length) ?? 0);
		}
	}

	bytes[6] = (bytes[6] & 0x0F) | 0x40;
	bytes[8] = (bytes[8] & 0x3F) | 0x80;
	const hex = [...bytes].map((byte) => byte.toString(16).padStart(2, '0')).join('');

	return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export function createSnapshot(
	owner: NavigationOwner,
	scopeId: string,
	viewId: string,
	native: Partial<NativeSnapshot> | null = null,
): NavigationSnapshotV2
{
	return {
		schemaVersion: 2,
		viewId,
		scopeId,
		owner:
		{
			...owner,
		},
		native:
		{
			fields:
			{
				...native?.fields,
			},
			find: String(native?.find ?? ''),
			preset:
			{
				id: Type.isNil(native?.preset?.id) ? null : String(native.preset.id),
				fingerprint: native?.preset?.fingerprint ?? null,
			},
		},
		crm:
		{
			typeMode: TypeMode.Only,
			typeKeys: [],
			typeIdentities: {},
		},
	};
}

export function validateSnapshot(
	value: unknown,
	expected: SnapshotExpectation | null = null,
): value is NavigationSnapshotV2
{
	if (!Type.isPlainObject(value))
	{
		return false;
	}
	const snapshot: any = value;
	const keys = Object.keys(snapshot).sort().join(',');
	if (keys !== 'crm,native,owner,schemaVersion,scopeId,viewId' || snapshot.schemaVersion !== 2)
	{
		return false;
	}

	if (!UUID_V4.test(snapshot.viewId) || !Type.isStringFilled(snapshot.scopeId))
	{
		return false;
	}

	if (
		!snapshot.owner
		|| !Number.isInteger(snapshot.owner.entityTypeId) || snapshot.owner.entityTypeId <= 0
		|| !Number.isInteger(snapshot.owner.entityId) || snapshot.owner.entityId <= 0
		|| !Number.isInteger(snapshot.owner.categoryId) || snapshot.owner.categoryId < 0
		|| !snapshot.native || !Type.isPlainObject(snapshot.native.fields)
		|| !Type.isString(snapshot.native.find) || snapshot.native.find.length > 255
		|| !snapshot.native.preset
		|| !snapshot.crm || !Object.values(TypeMode).includes(snapshot.crm.typeMode)
		|| !Array.isArray(snapshot.crm.typeKeys)
		|| !Type.isPlainObject(snapshot.crm.typeIdentities)
		|| snapshot.crm.typeKeys.length > 2048
		|| new Set(snapshot.crm.typeKeys).size !== snapshot.crm.typeKeys.length
		|| snapshot.crm.typeKeys.some((key: unknown) => (
			!Type.isString(key)
			|| key.length === 0
			|| key.length > 256
		))
	)
	{
		return false;
	}
	const selected = new Set(snapshot.crm.typeKeys);
	if (Object.entries(snapshot.crm.typeIdentities).some(([key, identity]) => (
		key === 'technical'
		|| !selected.has(key)
		|| !Type.isStringFilled(identity)
		|| identity.length > 4096
	)))
	{
		return false;
	}

	return !expected || (
		(!expected.viewId || expected.viewId === snapshot.viewId)
		&& (!expected.scopeId || expected.scopeId === snapshot.scopeId)
		&& (!expected.owner || (
			expected.owner.entityTypeId === snapshot.owner.entityTypeId
			&& expected.owner.entityId === snapshot.owner.entityId
			&& expected.owner.categoryId === snapshot.owner.categoryId
		))
	);
}

export function serializeSnapshot(snapshot: NavigationSnapshotV2): string
{
	if (!validateSnapshot(snapshot))
	{
		throw new TypeError('Invalid timeline navigation snapshot');
	}
	const serialized = JSON.stringify(snapshot);
	if (new TextEncoder().encode(serialized).length > 65536)
	{
		throw new RangeError('Timeline navigation snapshot is too large');
	}

	return serialized;
}

export function restoreSnapshot(serialized: string | null, expected: SnapshotExpectation): NavigationSnapshotV2 | null
{
	try
	{
		const value = JSON.parse(serialized ?? 'null');

		return validateSnapshot(value, expected) ? value : null;
	}
	catch
	{
		return null;
	}
}

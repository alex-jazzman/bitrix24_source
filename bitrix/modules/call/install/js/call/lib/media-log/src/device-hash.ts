import { Type } from 'main.core';
import { type DeviceDescription } from './types';

type DeviceLike = {
	label?: string,
	deviceId?: string,
	groupId?: string,
	readyState?: string,
	enabled?: boolean,
	muted?: boolean,
	getSettings?: () => { deviceId?: string, groupId?: string },
};

const FNV_OFFSET_BASIS = 0x811C9DC5;
const FNV_PRIME = 0x01000193;

export function hashFnv1a(value: string, salt: string): string
{
	if (!value)
	{
		return '';
	}

	const input = `${salt}:${value}`;
	let hash = FNV_OFFSET_BASIS;
	for (const char of input)
	{
		hash ^= char.codePointAt(0) ?? 0;
		hash = Math.imul(hash, FNV_PRIME) >>> 0;
	}

	return hash.toString(16).padStart(8, '0');
}

export function describeDevice(device: DeviceLike, salt: string): DeviceDescription
{
	const settings = Type.isFunction(device.getSettings) ? device.getSettings() : device;
	const description: DeviceDescription = {
		label: String(device.label ?? ''),
		deviceId: hashFnv1a(String(settings.deviceId ?? ''), salt),
		groupId: hashFnv1a(String(settings.groupId ?? ''), salt),
	};

	if (Type.isString(device.readyState))
	{
		description.readyState = device.readyState;
		description.enabled = Boolean(device.enabled);
		description.muted = Boolean(device.muted);
	}

	return description;
}

const DEVICE_ID_KEYS = new Set(['deviceId', 'groupId']);

function hashIds(value: unknown, salt: string): unknown
{
	if (Type.isString(value))
	{
		return hashFnv1a(value, salt);
	}

	if (Type.isArray(value))
	{
		return value.map((item) => hashIds(item, salt));
	}

	if (Type.isPlainObject(value))
	{
		return Object.fromEntries(
			Object.entries(value).map(([key, item]) => [key, hashIds(item, salt)]),
		);
	}

	return value;
}

export function describeConstraints(constraints: unknown, salt: string): string
{
	return JSON.stringify(
		constraints,
		(key: string, value: unknown) => (DEVICE_ID_KEYS.has(key) ? hashIds(value, salt) : value),
	) ?? '';
}

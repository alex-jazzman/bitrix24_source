import { Type } from 'main.core';

// Решает ровно один вопрос: рисовать ли строку адреса в паспорте ЦРМ. Оба условия обязательны —
// дескрипторная запись (addressRecord: раздел вообще поддерживает адрес на этом шаге) и уже
// резолвленная сервером строка (addressUrl).
//
// Тут нарочно нет своего "resolvePassportAddress": строку тип-гардом уже один раз проверяет
// readSectionUrl() (../read-section-url/read-section-url.ts) при сборке snapshot в app.ts, и
// второй guard над тем же полем был бы дублем той же логики на том же значении, просто на
// шаг ниже по потоку данных. Компонент читает snapshot.intranetCustomSectionUrl инлайново
// (тривиальный typeof-гард на границе своего props) и передаёт сюда готовую строку.
export function hasPassportAddress(addressUrl: string, addressRecord: unknown): boolean
{
	return addressRecord !== null && addressRecord !== undefined && addressUrl !== '';
}

// The fixed part of the section address before its code (the intranet section root template).
export const ADDRESS_PREFIX = '/page/';

// The field the server binds the workplace address errors to (customData.field).
const ADDRESS_FIELD = 'CODE';
const ADDRESS_ERROR_CODES: ReadonlySet<string> = new Set(['INVALID_ADDRESS', 'ADDRESS_ALREADY_EXISTS', 'ADDRESS_BUSY']);

export type FieldError = {
	message: string,
	code?: string | number | null,
	customData?: unknown,
};

export type AddressEditing = {
	isSupported: boolean,
	readOnly: boolean,
	isCreateMode: boolean,
	addressUrl: string,
	addressRecord: unknown,
};

// On settings the field edits the resolved address; on creation there is none yet, and an empty field lets the server
// generate it from the title.
export function canEditAddress({
	isSupported,
	readOnly,
	isCreateMode,
	addressUrl,
	addressRecord,
}: AddressEditing): boolean
{
	if (!isSupported || readOnly || addressRecord === null || addressRecord === undefined)
	{
		return false;
	}

	return isCreateMode || addressUrl !== '';
}

export function shouldWarnAboutAddress(isEditable: boolean, isCreateMode: boolean): boolean
{
	return isEditable && !isCreateMode;
}

export function isAddressError(error: FieldError): boolean
{
	const field = Type.isPlainObject(error.customData) ? error.customData.field : null;

	return field === ADDRESS_FIELD && ADDRESS_ERROR_CODES.has(String(error.code ?? ''));
}

// The address errors are shown under the field, the rest stay in the common alert, so none is shown twice.
export function splitAddressErrors<T extends FieldError>(errors: T[]): { addressError: string, otherErrors: T[] }
{
	const addressErrors = errors.filter((error) => isAddressError(error));

	return {
		addressError: addressErrors[0]?.message ?? '',
		otherErrors: errors.filter((error) => !addressErrors.includes(error)),
	};
}

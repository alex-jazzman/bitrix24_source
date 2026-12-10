import { Type } from 'main.core';
import { type CommentEditorConfig, type CommentEditorConfigDto, type CommentEditorConfigError } from './types';

const NETWORK_ERROR_CODE = 'NETWORK_ERROR';

export function mapConfigDto(dto: CommentEditorConfigDto): CommentEditorConfig
{
	const config: CommentEditorConfig = {
		text: Type.isString(dto?.text) ? dto.text : '',
		attachedIds: toArray(dto?.attachedIds).map((id) => Number(id)),
		files: toArray(dto?.files),
		missingAttachedIds: toArray(dto?.missingAttachedIds).map((id) => Number(id)),
		missingInlineReferences: toArray(dto?.missingInlineReferences).map((reference) => String(reference)),
		sizedStubInlineReferences: toArray(dto?.sizedStubInlineReferences).map((reference) => String(reference)),
		mention: Type.isPlainObject(dto?.mention) ? dto.mention : {},
	};

	if (Type.isPlainObject(dto?.copilot))
	{
		config.copilot = dto.copilot;
	}

	return config;
}

export function mapConfigError(response: unknown): CommentEditorConfigError
{
	const errors: unknown = Type.isPlainObject(response) ? (response as { errors?: unknown }).errors : null;
	const firstError: unknown = Type.isArrayFilled(errors) ? errors[0] : null;
	if (!Type.isPlainObject(firstError) || firstError.code === NETWORK_ERROR_CODE)
	{
		return { code: '', message: '' };
	}

	return {
		code: Type.isNil(firstError.code) ? '' : String(firstError.code),
		message: Type.isNil(firstError.message) ? '' : String(firstError.message),
	};
}

function toArray<T>(value: T[] | undefined | null): T[]
{
	return Type.isArray(value) ? value : [];
}

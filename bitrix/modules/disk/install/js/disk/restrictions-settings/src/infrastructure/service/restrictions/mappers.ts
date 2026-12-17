import {
	type FormatPolicyDraft,
	type FormatPolicySnapshot,
	type FormatPreset,
} from '../../../model/format-policy/types';

import {
	type FormatPolicyDraftDto,
	type FormatPolicySnapshotDto,
	type FormatPresetDto,
	type RestrictionsErrorDto,
} from './types';

/**
 * The items the server named back. Both fields are lists here whatever the answer left out, so
 * the section reads them without asking first whether they arrived at all.
 */
export type RestrictionsRejection = {
	extensions: string[],
	presets: string[],
};

/**
 * The lists are copied and not passed on: the model edits its own, and an array shared with the
 * answer of the transport would be edited from two sides.
 */
export function mapSnapshotToModel(dto: FormatPolicySnapshotDto): FormatPolicySnapshot
{
	return {
		version: dto.version,
		extensions: [...dto.extensions],
		presets: [...dto.presets],
		blockNoExtension: dto.blockNoExtension === true,
		savedAt: dto.savedAt,
	};
}

export function mapPresetMapToModel(dto: FormatPresetDto[]): FormatPreset[]
{
	return dto.map((preset) => ({
		id: preset.id,
		title: preset.title,
		extensions: [...preset.extensions],
	}));
}

export function mapDraftToDto(draft: FormatPolicyDraft): FormatPolicyDraftDto
{
	return {
		extensions: [...draft.extensions],
		presets: [...draft.presets],
		blockNoExtension: draft.blockNoExtension,
	};
}

export function mapRejectionToModel(dto: RestrictionsErrorDto): RestrictionsRejection
{
	return {
		extensions: [...(dto.extensions ?? [])],
		presets: [...(dto.presets ?? [])],
	};
}

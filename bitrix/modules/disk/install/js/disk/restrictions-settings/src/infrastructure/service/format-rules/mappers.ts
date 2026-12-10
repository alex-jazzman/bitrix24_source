import { Type } from 'main.core';

import { FormatRule } from '../../../model/format-rule/format-rule';
import {
	type Addressee,
	type AddresseeType,
	type EffectivePolicy,
	type EffectivePolicyLevel,
	type EffectivePolicySource,
	type FormatRuleDraft,
	type FormatRuleMode,
} from '../../../model/format-rule/types';

import {
	type AddresseeDto,
	type EffectivePolicyResponseDto,
	type EffectivePolicySourceDto,
	type FormatRuleErrorDto,
	type RuleDraftDto,
	type RuleDto,
} from './types';

/**
 * A refusal as the editor reads it: the code and text of the server, the rule it ran into and the
 * items it named back. The fields the refusal did not name are left out.
 */
export type FormatRuleSaveFailure = {
	code: string,
	message: string,
	ruleId?: number,
	reason?: string,
	limit?: number,
	rejectedExtensions: string[],
	rejectedPresets: string[],
};

const ADDRESSEE_TYPES: ReadonlyArray<AddresseeType> = ['user', 'department', 'team'];
const LEVELS: ReadonlyArray<EffectivePolicyLevel> = ['user', 'team', 'department', 'global'];

// An addressee of a kind the portal no longer offers stays with its rule, shown as unavailable.
const UNKNOWN_ADDRESSEE_TYPE: AddresseeType = 'department';

export function mapRuleToModel(dto: RuleDto): FormatRule
{
	return FormatRule.fromData({
		id: dto.id,
		addressee: mapAddresseeToModel(dto.addressee),
		mode: mapModeToModel(dto.mode),
		includeNested: dto.addressee.includeNested === true,
		extensions: [...dto.extensions],
		presets: [...dto.presets],
		blockNoExtension: dto.blockNoExtension === true,
		savedAt: dto.savedAt,
	});
}

export function mapDraftToDto(draft: FormatRuleDraft): RuleDraftDto
{
	const dto: RuleDraftDto = {
		addressee: {
			type: draft.addressee.type,
			id: draft.addressee.id,
			includeNested: draft.includeNested,
		},
		mode: draft.mode,
		extensions: [...draft.extensions],
		presets: [...draft.presets],
		blockNoExtension: draft.blockNoExtension,
		confirmEmptyReplace: draft.confirmEmptyReplace,
	};

	if (draft.id !== null)
	{
		dto.id = draft.id;
	}

	return dto;
}

export function mapEffectivePolicyToModel(dto: EffectivePolicyResponseDto): EffectivePolicy
{
	return {
		extensions: [...dto.extensions],
		blockNoExtension: dto.blockNoExtension === true,
		level: LEVELS.find((level) => level === dto.level) ?? 'global',
		usesGlobal: dto.usesGlobal === true,
		sources: dto.sources
			.map((source) => mapSourceToModel(source))
			.filter((source) => source !== null),
	};
}

export function mapFailureToModel(code: string, message: string, dto: FormatRuleErrorDto): FormatRuleSaveFailure
{
	const failure: FormatRuleSaveFailure = {
		code,
		message,
		rejectedExtensions: [...(dto.extensions ?? [])],
		rejectedPresets: [...(dto.presets ?? [])],
	};

	if (Type.isInteger(dto.ruleId))
	{
		failure.ruleId = dto.ruleId;
	}

	if (Type.isStringFilled(dto.reason))
	{
		failure.reason = dto.reason;
	}

	if (Type.isInteger(dto.limit))
	{
		failure.limit = dto.limit;
	}

	return failure;
}

function mapAddresseeToModel(dto: AddresseeDto): Addressee
{
	const type = ADDRESSEE_TYPES.find((known) => known === dto.type) ?? null;

	return {
		type: type ?? UNKNOWN_ADDRESSEE_TYPE,
		id: dto.id,
		title: dto.title,
		avatar: Type.isStringFilled(dto.avatar) ? dto.avatar : null,
		isAvailable: type !== null && dto.isAvailable === true,
	};
}

// The server stores no mode but these two; anything else is read as the default one.
function mapModeToModel(dto: string | undefined): FormatRuleMode
{
	return dto === 'replace' ? 'replace' : 'append';
}

function mapSourceToModel(dto: EffectivePolicySourceDto): EffectivePolicySource | null
{
	if (dto.kind === 'global')
	{
		return { kind: 'global' };
	}

	if (dto.kind !== 'rule' || !Type.isInteger(dto.ruleId) || !Type.isPlainObject(dto.addressee))
	{
		return null;
	}

	return {
		kind: 'rule',
		ruleId: dto.ruleId,
		addressee: mapAddresseeToModel(dto.addressee),
		includeNested: dto.addressee.includeNested === true,
		mode: mapModeToModel(dto.mode),
	};
}

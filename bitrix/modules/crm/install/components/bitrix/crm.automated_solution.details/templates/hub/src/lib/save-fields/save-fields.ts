import { Runtime, Type } from 'main.core';
import { canShowVibe, type VibeVisibility } from '../vibe-state/vibe-state';

export type AddressContext = {
	isSupported: boolean,
	// The stored code the draft is compared with.
	savedCode: string | null,
};

type SolutionFields = {
	typeIds: number[],
	additionalTypeIds?: number[],
	description?: unknown,
	[field: string]: unknown,
};

// Fields of the add/update request: a copy of the state with the description passed through the field rule. The state
// keeps what was typed, so an error leaves the field as it was. The rule is injected: the template's unit harness does
// not load crm.settings-hub, whose normalizeHubDescription the app hands in.
// The page switch travels only while its section is visible; without the visibility the section counts as hidden.
export function buildSaveFields(
	automatedSolution: SolutionFields,
	normalizeDescription: (value: unknown) => string,
	vibeVisibility: VibeVisibility | null = null,
	address: AddressContext | null = null,
): Record<string, unknown>
{
	const fields: Record<string, unknown> = Runtime.clone(automatedSolution);
	fields.description = normalizeDescription(automatedSolution.description);

	delete fields.vibeId;
	if (!vibeVisibility || !canShowVibe(vibeVisibility))
	{
		delete fields.isVibeEnabled;
	}

	// The code is sent only as an explicit edit: an unchanged one is left out, so a rename keeps the address. An erased
	// saved code goes out as '' for the server to refuse; without a saved one an empty field is no input, the server
	// generates the code.
	if (!address || !address.isSupported || !isCodeEdited(automatedSolution.code, address.savedCode))
	{
		delete fields.code;
	}

	if (automatedSolution.typeIds.length <= 0)
	{
		// we cant send an empty array in form data
		fields.typeIds = false;
	}

	// The server reads false as an empty set; a left out field would keep the current additional types.
	if (Array.isArray(automatedSolution.additionalTypeIds) && automatedSolution.additionalTypeIds.length <= 0)
	{
		fields.additionalTypeIds = false;
	}

	return fields;
}

function isCodeEdited(code: unknown, savedCode: string | null): boolean
{
	if (Type.isNil(code) || (savedCode === null && code === ''))
	{
		return false;
	}

	return code !== savedCode;
}

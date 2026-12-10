import { Loc, Type } from 'main.core';

import { PORT_TYPES } from '../../../shared/constants';
import { type Port } from '../../../shared/types';
import { formatPhrase } from '../../../shared/utils/format-phrase';
import { normalizeAuxPortTitle } from './aux-ports';

const PORT_KIND_PHRASE_IDS: { [string]: string } = Object.freeze({
	[PORT_TYPES.input]: 'BIZPROCDESIGNER_EDITOR_A11Y_PORT_INPUT',
	[PORT_TYPES.inputRelation]: 'BIZPROCDESIGNER_EDITOR_A11Y_PORT_INPUT',
	[PORT_TYPES.output]: 'BIZPROCDESIGNER_EDITOR_A11Y_PORT_OUTPUT',
	[PORT_TYPES.outputRelation]: 'BIZPROCDESIGNER_EDITOR_A11Y_PORT_OUTPUT',
	[PORT_TYPES.aux]: 'BIZPROCDESIGNER_EDITOR_A11Y_PORT_AUX',
	[PORT_TYPES.topAux]: 'BIZPROCDESIGNER_EDITOR_A11Y_PORT_AUX',
});

const PORT_NAMED_PHRASE_ID = 'BIZPROCDESIGNER_EDITOR_A11Y_PORT_NAMED';

function getPortTitle(port: Port): string
{
	const title = port.type === PORT_TYPES.aux
		? normalizeAuxPortTitle(port.id, port.title)
		: port.title
	;

	return Type.isString(title) ? title.trim() : '';
}

/**
 * The name a screen reader reads for a port: its kind, and the title shown next to it when there is
 * one - the branch of an output, the code of an aux port. A kind without a phrase names nothing.
 */
export function describePort(port: Port): string
{
	const kindPhraseId = PORT_KIND_PHRASE_IDS[port.type];

	if (kindPhraseId === undefined)
	{
		return '';
	}

	const kind = formatPhrase(Loc.getMessage(kindPhraseId));
	const title = getPortTitle(port);

	if (kind === '' || title === '')
	{
		return kind;
	}

	return formatPhrase(Loc.getMessage(PORT_NAMED_PHRASE_ID), { PORT: kind, TITLE: title });
}

/**
 * Attributes for the port element. An empty name sets neither the role nor the label: an image
 * without a name is worse for a screen reader than a decoration it skips.
 */
export function describePortAttrs(port: Port): Object
{
	const name = describePort(port);

	return name === '' ? {} : { role: 'img', 'aria-label': name };
}

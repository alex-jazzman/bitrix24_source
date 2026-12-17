import {Loc, Text, Type} from 'main.core';

export const TUNNEL_HINT_LINK_TEST_ID = 'crm-sales-tunnels-tunnel-hint-link';

function getPhrase(code: string): string
{
	const message = Loc.getMessage(code);

	return Type.isStringFilled(message) ? message : '';
}

export function makeTunnelHintContent(): string
{
	const text = getPhrase('CRM_ST_TUNNEL_BUTTON_HINT');
	if (text === '')
	{
		return '';
	}

	const label = getPhrase('CRM_ST_TUNNEL_BUTTON_HINT_LINK');
	if (label === '')
	{
		return Text.encode(text);
	}

	const link = `<a href="#" data-testid="${TUNNEL_HINT_LINK_TEST_ID}">${Text.encode(label)}</a>`;

	return `${Text.encode(text)}<br>${link}`;
}

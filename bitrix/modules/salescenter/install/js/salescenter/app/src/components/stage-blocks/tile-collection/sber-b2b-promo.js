import { Loc, Type, Uri } from 'main.core';

export type SberB2bPromo = {
	isVisible: boolean,
	canConnect: boolean,
	connectLink: string,
};

const ACTION_FILE_PARAM = 'ACTION_FILE';

function getSberB2bPromo(options: ?Object): SberB2bPromo | null
{
	const promo = options?.paySystemList?.sberB2bPromo;
	if (!Type.isPlainObject(promo) || promo.isVisible !== true || !Type.isStringFilled(promo.connectLink))
	{
		return null;
	}

	return {
		isVisible: true,
		canConnect: promo.canConnect === true,
		connectLink: promo.connectLink,
	};
}

function isSberB2bConnectLink(link: string, promo: SberB2bPromo): boolean
{
	if (!Type.isStringFilled(link))
	{
		return false;
	}

	const actionFile = new Uri(promo.connectLink).getQueryParam(ACTION_FILE_PARAM);

	return Type.isStringFilled(actionFile) && new Uri(link).getQueryParam(ACTION_FILE_PARAM) === actionFile;
}

const SberB2bPromoBanner = {
	computed: {
		text(): string
		{
			return Loc.getMessage('SALESCENTER_APP_SBERB2B_PROMO_TEXT');
		},
	},
	template: `
		<span class="salescenter-app-sberb2b-promo__banner" data-testid="salescenter-app-sberb2b-promo">
			<span class="salescenter-app-sberb2b-promo__icon" aria-hidden="true"></span>
			<span class="salescenter-app-sberb2b-promo__text">{{ text }}</span>
		</span>
	`,
};

export {
	getSberB2bPromo,
	isSberB2bConnectLink,
	SberB2bPromoBanner,
};

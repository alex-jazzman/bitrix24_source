/**
 * @namespace {BX.UI}
 */
export default class AirButtonStyle
{
	static FILLED = '--style-filled' as const;
	static FILLED_WHITE = '--style-filled-white' as const;
	static FILLED_BITRIX_GPT = '--style-filled-bitrix-gpt' as const;
	static TINTED = '--style-tinted' as const;
	static TINTED_ALERT = '--style-tinted-alert' as const;
	static TINTED_BITRIX_GPT = '--style-tinted-bitrix-gpt' as const;
	static OUTLINE_ACCENT_1 = '--style-outline-accent-1' as const;
	static OUTLINE_ACCENT_2 = '--style-outline-accent-2' as const;
	static OUTLINE = '--style-outline' as const;
	static OUTLINE_NO_ACCENT = '--style-outline-no-accent' as const;
	static OUTLINE_BITRIX_GPT = '--style-outline-bitrix-gpt' as const;
	static PLAIN_ACCENT = '--style-plain-accent' as const;
	static PLAIN = '--style-plain' as const;
	static PLAIN_NO_ACCENT = '--style-plain-no-accent' as const;
	static SELECTION = '--style-selection' as const;
	static FILLED_COPILOT = '--style-filled-copilot' as const;
	static FILLED_SUCCESS = '--style-filled-success' as const;
	static FILLED_ALERT = '--style-filled-alert' as const;
	static FILLED_BOOST = '--style-filled-boost' as const;
}

export type AirButtonStyleValue = (typeof AirButtonStyle)[Exclude<keyof typeof AirButtonStyle, 'prototype'>];

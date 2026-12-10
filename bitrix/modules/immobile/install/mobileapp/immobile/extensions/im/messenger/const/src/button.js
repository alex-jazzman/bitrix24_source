/**
 * @module im/messenger/const/button
 */
jn.define('im/messenger/const/button', (require, exports, module) => {
	// Everything the native button (DSButtonDesign) draws. A value outside the list is left without
	// colors by the application, so the client never sends one.
	const ButtonDesignType = Object.freeze({
		filled: 'filled',
		tinted: 'tinted',
		outline: 'outline',
		outlineAccent1: 'outline-accent-1',
		outlineAccent2: 'outline-accent-2',
		outlineNoAccent: 'outline-no-accent',
		plain: 'plain',
		plainAccent: 'plain-accent',
		plainNoAccent: 'plain-no-accent',
		filledBitrixGpt: 'filled-bitrix-gpt',
		outlineBitrixGpt: 'outline-bitrix-gpt',
	});

	// Everything the native chip (DSChipsDesign) draws: a chip takes a color and a fill separately.
	const ChipDesignType = Object.freeze({
		primary: 'primary',
		success: 'success',
		alert: 'alert',
		black: 'black',
		grey: 'grey',
		disabledAlike: 'disabled-alike',
		bitrixGpt: 'bitrix-gpt',
	});

	const ChipModeType = Object.freeze({
		solid: 'solid',
		outline: 'outline',
		tinted: 'tinted',
	});

	const ChipSizeType = Object.freeze({
		s: 's',
		m: 'm',
	});

	module.exports = {
		ButtonDesignType,
		ChipDesignType,
		ChipModeType,
		ChipSizeType,
	};
});

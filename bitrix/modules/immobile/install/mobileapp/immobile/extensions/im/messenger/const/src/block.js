/**
 * @module im/messenger/const/block
 */
jn.define('im/messenger/const/block', (require, exports, module) => {
	const { Icon } = require('assets/icons');
	const {
		ButtonDesignType,
		ChipDesignType,
		ChipModeType,
		ChipSizeType,
	} = require('im/messenger/const/button');

	const BlockElementType = Object.freeze({
		text: 'text',
		title: 'title',
		lineDivider: 'lineDivider',
		spaceDivider: 'spaceDivider',
		map: 'map',
		unorderedList: 'unorderedList',
		orderedList: 'orderedList',
		gallery: 'gallery',
		file: 'file',
		audio: 'audio',
		table: 'table',
		card: 'card',
		aiAssistantSearch: 'aiAssistantSearch',
		form: 'form',
		markdownTable: 'markdownTable',
		markdownCode: 'markdownCode',
		markdownQuote: 'markdownQuote',
	});

	const BlockButtonType = Object.freeze({
		eventButton: 'eventButton',
		requestButton: 'requestButton',
		linkButton: 'linkButton',
	});

	const BlockButtonDesignMap = Object.freeze({
		FILLED: ButtonDesignType.filled,
		TINTED: ButtonDesignType.tinted,
		OUTLINE: ButtonDesignType.outline,
		OUTLINE_ACCENT_1: ButtonDesignType.outlineAccent1,
		OUTLINE_ACCENT_2: ButtonDesignType.outlineAccent2,
		OUTLINE_NO_ACCENT: ButtonDesignType.outlineNoAccent,
		PLAIN: ButtonDesignType.plain,
		PLAIN_ACCENT: ButtonDesignType.plainAccent,
		PLAIN_NO_ACCENT: ButtonDesignType.plainNoAccent,
		FILLED_BITRIX_GPT: ButtonDesignType.filledBitrixGpt,
		OUTLINE_BITRIX_GPT: ButtonDesignType.outlineBitrixGpt,
	});

	// Behaviour of a footer element as the server names it. The footer converter keeps the elements
	// of this list only, and the tap routing of the footer answers for the same list.
	const BlockFooterElementBehaviour = Object.freeze({
		linkButton: BlockButtonType.linkButton,
		eventButton: BlockButtonType.eventButton,
	});

	// Kind of a footer element as the server names it. The application draws one kind for the whole
	// footer and picks it by the payload key, so the kind lives on the client side only.
	const BlockFooterKind = Object.freeze({
		button: 'button',
		chip: 'chip',
	});

	// Size of a footer chip as the server names it to the size the native chip takes. The server
	// spells the two it knows the way the application does, so the pair reads as a pass-through; it is
	// written out all the same, because the spelling of either side may change without the other.
	const BlockFooterChipSizeMap = Object.freeze({
		s: ChipSizeType.s,
		m: ChipSizeType.m,
	});

	// What a chip is drawn in when the server names no size - the size footer chips have been drawn in
	// all along, and the one the server calls its default.
	const BlockFooterChipSize = ChipSizeType.s;

	// Icon of a footer element as the server names it to the native icon. An entry is
	// { iconName, fallbackIcon? }: fallbackIcon is the icon a build that does not know iconName draws
	// instead, so a newly added icon gets one from the long-standing assets/icons set. An icon the
	// application has no counterpart for is missing here on purpose: the element is then drawn with
	// its title and without an icon. Entries are left unfrozen, the way the chip design entries are.
	const BlockFooterIconMap = Object.freeze({
		stop: { iconName: Icon.STOP.getIconName() },
		refresh: { iconName: Icon.REFRESH.getIconName() },
		copy: { iconName: Icon.COPY.getIconName() },
		like: { iconName: Icon.LIKE.getIconName() },
		dislike: { iconName: Icon.DISLIKE.getIconName() },
		link: { iconName: Icon.LINK.getIconName() },
		share: { iconName: Icon.SHARE.getIconName() },
		edit: { iconName: Icon.EDIT.getIconName() },
		ai_stars: { iconName: Icon.AI_STARS.getIconName() },
		play: { iconName: Icon.PLAY.getIconName() },
	});

	// Id of the sources chip the client builds out of the sources of the block. The server knows
	// nothing about it, so the id is reserved on the client side and the tap on it is resolved here.
	const BlockSourceChipId = '__source_chip__';

	// Server design of a chip to the color and the fill the native chip takes. A design the
	// application has no counterpart for is missing here on purpose: it falls back to the design the
	// server itself uses by default.
	const BlockChipDesignMap = Object.freeze({
		FILLED: { design: ChipDesignType.primary, mode: ChipModeType.solid },
		FILLED_SUCCESS: { design: ChipDesignType.success, mode: ChipModeType.solid },
		FILLED_ALERT: { design: ChipDesignType.alert, mode: ChipModeType.solid },
		FILLED_NO_ACCENT: { design: ChipDesignType.grey, mode: ChipModeType.solid },
		FILLED_BITRIX_GPT: { design: ChipDesignType.bitrixGpt, mode: ChipModeType.solid },
		TINTED: { design: ChipDesignType.primary, mode: ChipModeType.tinted },
		TINTED_SUCCESS: { design: ChipDesignType.success, mode: ChipModeType.tinted },
		TINTED_ALERT: { design: ChipDesignType.alert, mode: ChipModeType.tinted },
		TINTED_NO_ACCENT: { design: ChipDesignType.grey, mode: ChipModeType.tinted },
		TINTED_BITRIX_GPT: { design: ChipDesignType.bitrixGpt, mode: ChipModeType.tinted },
		OUTLINE: { design: ChipDesignType.black, mode: ChipModeType.outline },
		OUTLINE_ACCENT: { design: ChipDesignType.primary, mode: ChipModeType.outline },
		OUTLINE_ACCENT_2: { design: ChipDesignType.primary, mode: ChipModeType.outline },
		OUTLINE_SUCCESS: { design: ChipDesignType.success, mode: ChipModeType.outline },
		OUTLINE_ALERT: { design: ChipDesignType.alert, mode: ChipModeType.outline },
		OUTLINE_NO_ACCENT: { design: ChipDesignType.grey, mode: ChipModeType.outline },
		OUTLINE_BITRIX_GPT: { design: ChipDesignType.bitrixGpt, mode: ChipModeType.outline },
		DISABLED: { design: ChipDesignType.disabledAlike, mode: ChipModeType.solid },
	});

	const BlockChipDefaultDesign = BlockChipDesignMap.FILLED;

	module.exports = {
		BlockElementType,
		BlockButtonType,
		BlockButtonDesignMap,
		BlockFooterElementBehaviour,
		BlockFooterKind,
		BlockFooterChipSize,
		BlockFooterChipSizeMap,
		BlockFooterIconMap,
		BlockSourceChipId,
		BlockChipDesignMap,
		BlockChipDefaultDesign,
	};
});

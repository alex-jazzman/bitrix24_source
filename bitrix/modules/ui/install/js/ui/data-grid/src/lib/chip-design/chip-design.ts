import { ChipDesign } from 'ui.system.chip.vue';
import { LabelStyle } from 'ui.system.label';

/** Chips have no violet, extra or collab design: such a label goes as the accent chip. */
const DESIGN_BY_LABEL_STYLE: { [style: string]: string } = {
	[LabelStyle.FILLED]: ChipDesign.Filled,
	[LabelStyle.FILLED_SUCCESS]: ChipDesign.FilledSuccess,
	[LabelStyle.FILLED_WARNING]: ChipDesign.FilledWarning,
	[LabelStyle.FILLED_ALERT]: ChipDesign.FilledAlert,
	[LabelStyle.FILLED_NO_ACCENT]: ChipDesign.FilledNoAccent,
	[LabelStyle.FILLED_INVERTED]: ChipDesign.FilledInverted,
	[LabelStyle.FILLED_SUCCESS_INVERTED]: ChipDesign.FilledSuccessInverted,
	[LabelStyle.FILLED_WARNING_INVERTED]: ChipDesign.FilledWarningInverted,
	[LabelStyle.FILLED_ALERT_INVERTED]: ChipDesign.FilledAlertInverted,
	[LabelStyle.FILLED_NO_ACCENT_INVERTED]: ChipDesign.FilledNoAccentInverted,
	[LabelStyle.FILLED_BITRIX_GPT]: ChipDesign.FilledBitrixGpt,
	[LabelStyle.TINTED]: ChipDesign.Tinted,
	[LabelStyle.TINTED_SUCCESS]: ChipDesign.TintedSuccess,
	[LabelStyle.TINTED_WARNING]: ChipDesign.TintedWarning,
	[LabelStyle.TINTED_ALERT]: ChipDesign.TintedAlert,
	[LabelStyle.TINTED_NO_ACCENT]: ChipDesign.TintedNoAccent,
	[LabelStyle.TINTED_BITRIX_GPT]: ChipDesign.TintedBitrixGpt,
	[LabelStyle.OUTLINE_NO_ACCENT]: ChipDesign.OutlineNoAccent,
	[LabelStyle.OUTLINE_BITRIX_GPT]: ChipDesign.OutlineBitrixGpt,
};

/**
 * The chip of a value a source gives in a style of ui.system.label, such as an item of a list: the sources
 * keep the styles of the labels, the grid draws them as chips. A value without a style is filled, as a label is.
 */
export function getChipDesign(style?: string | null): string
{
	return DESIGN_BY_LABEL_STYLE[style || LabelStyle.FILLED] ?? ChipDesign.Tinted;
}

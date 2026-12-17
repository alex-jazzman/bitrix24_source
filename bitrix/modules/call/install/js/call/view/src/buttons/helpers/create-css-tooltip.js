// The tooltip text is the body of a single-quoted CSS string and may carry CSS escapes on purpose
// (\2318 for the Mac command key, \A for a line break), so text from users is escaped before it goes in.
export const escapeCssString = (text) => String(text)
	.replaceAll(/["'\\]/g, '\\$&')
	.replaceAll(/\r\n|[\n\f\r]/g, '\\A ');

export const createCssTooltip = (options = {}) => {
	const {
		width: tooltipWidth = 'max-content',
		position: tooltipPosition = 'top',
		getText: getTooltipText = () => '',
	} = options;

	const hasTooltip = Object.keys(options).length > 0;
	const tooltipText = getTooltipText();
	const tooltipPositionClass = tooltipPosition === 'bottom' ? '-bottom' : '-top';
	const tooltipClass = `bx-videocall-tooltip ${tooltipPositionClass}`;
	const tooltipTextVarName = '--data-tooltip-text';

	return {
		hasTooltip,
		tooltipClass: hasTooltip ? tooltipClass : '',
		tooltipText,
		tooltipStyle: `--data-tooltip-width:${tooltipWidth}; ${tooltipTextVarName}:'${tooltipText}'`,
		getTooltipText,
		tooltipTextVarName,
	};
};

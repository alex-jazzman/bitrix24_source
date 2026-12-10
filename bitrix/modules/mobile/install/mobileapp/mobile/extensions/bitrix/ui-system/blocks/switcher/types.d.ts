// the style of the track or the thumb in each position of the switch, merged over the one of the mode;
// a border of the track is drawn by a layer over it, the rest of the style goes to the track itself
interface SwitcherPositionStyle
{
	true?: Partial<ElementStyle>;
	false?: Partial<ElementStyle>;
}

interface SwitcherProps
{
	testId: string;
	checked?: boolean;
	disabled?: boolean;
	// on by default; off makes the switch presentational: taps do nothing, the checked prop sets its position
	useState?: boolean;
	// SwitcherMode.SOLID by default
	mode?: SwitcherMode;
	// SwitcherSize.M by default
	size?: SwitcherSize;
	/** @deprecated use size: SwitcherSize.S */
	compact?: boolean;
	trackColor?: SwitcherPositionStyle;
	thumbColor?: SwitcherPositionStyle;
	// style of the view that wraps the switch, the switch itself keeps the size
	style?: Partial<ElementStyle>;
	// takes the state after the tap, a disabled switch keeps it;
	// false, like no handler, leaves the switch unclickable (the wrapper passes false itself)
	onClick?: ((checked: boolean) => void) | false;
}

interface SwitcherState
{
	checked: boolean;
}

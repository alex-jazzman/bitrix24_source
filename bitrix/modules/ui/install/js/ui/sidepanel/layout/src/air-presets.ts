import {
	AddButton,
	AirButtonStyle,
	ApplyButton,
	BaseButton,
	Button,
	ButtonColor,
	CancelButton,
	CloseButton,
	CreateButton,
	SaveButton,
	SendButton,
	SettingsButton,
	SplitButton,
	type AirButtonStyleValue,
	type ButtonOptions,
} from 'ui.buttons';

// A mixin base must take any[]: the presets differ in their option and chain types.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type ButtonClass = new (...args: any[]) => BaseButton;

function withAirDesign<T extends ButtonClass>(ButtonType: T, style: AirButtonStyleValue | null = null): T
{
	return class extends ButtonType
	{
		getDefaultOptions(): Partial<ButtonOptions>
		{
			return {
				...(super.getDefaultOptions() as Partial<ButtonOptions>),
				useAirDesign: true,
				...(style ? { style } : {}),
			};
		}
	};
}

export type ButtonPresets = {
	Button: typeof Button;
	AddButton: typeof AddButton;
	ApplyButton: typeof ApplyButton;
	CreateButton: typeof CreateButton;
	SaveButton: typeof SaveButton;
	SendButton: typeof SendButton;
	SettingsButton: typeof SettingsButton;
	CancelButton: typeof CancelButton;
	CloseButton: typeof CloseButton;
};

let airPresets: ButtonPresets | null = null;

// The button classes buttons() gets: the same presets, only air by default.
export function getAirPresets(): ButtonPresets
{
	airPresets ??= {
		Button: withAirDesign(Button),
		AddButton: withAirDesign(AddButton),
		ApplyButton: withAirDesign(ApplyButton),
		CreateButton: withAirDesign(CreateButton),
		SaveButton: withAirDesign(SaveButton),
		SendButton: withAirDesign(SendButton),
		SettingsButton: withAirDesign(SettingsButton),
		CancelButton: withAirDesign(CancelButton, AirButtonStyle.OUTLINE),
		CloseButton: withAirDesign(CloseButton, AirButtonStyle.OUTLINE),
	};

	return airPresets;
}

const COLOR_STYLES: Record<string, AirButtonStyleValue> = {
	[ButtonColor.PRIMARY]: AirButtonStyle.FILLED,
	[ButtonColor.PRIMARY_DARK]: AirButtonStyle.FILLED,
	[ButtonColor.CURTAIN_PRIMARY]: AirButtonStyle.FILLED,
	[ButtonColor.SUCCESS]: AirButtonStyle.FILLED,
	[ButtonColor.SUCCESS_DARK]: AirButtonStyle.FILLED,
	[ButtonColor.DANGER]: AirButtonStyle.FILLED_ALERT,
	[ButtonColor.DANGER_DARK]: AirButtonStyle.FILLED_ALERT,
	[ButtonColor.DANGER_LIGHT]: AirButtonStyle.TINTED_ALERT,
	[ButtonColor.WARNING_LIGHT]: AirButtonStyle.TINTED_ALERT,
	[ButtonColor.SUCCESS_LIGHT]: AirButtonStyle.TINTED,
	[ButtonColor.SECONDARY]: AirButtonStyle.TINTED,
	[ButtonColor.SECONDARY_LIGHT]: AirButtonStyle.TINTED,
	[ButtonColor.LINK]: AirButtonStyle.PLAIN,
	[ButtonColor.LIGHT]: AirButtonStyle.OUTLINE,
	[ButtonColor.LIGHT_BORDER]: AirButtonStyle.OUTLINE,
	[ButtonColor.BASE_LIGHT]: AirButtonStyle.OUTLINE,
	[ButtonColor.PRIMARY_BORDER]: AirButtonStyle.OUTLINE,
	[ButtonColor.AI]: AirButtonStyle.FILLED_COPILOT,
};

function getAirStyle(button: Button): AirButtonStyleValue
{
	// The secondary actions of a footer: the air design draws them outlined, as MessageBox does.
	if (button instanceof CancelButton || button instanceof CloseButton)
	{
		return AirButtonStyle.OUTLINE;
	}

	return COLOR_STYLES[button.getColor() ?? ''] ?? AirButtonStyle.FILLED;
}

// A footer rendered again gets the same instances: a style set at runtime must survive it.
const airDesignApplied: WeakSet<Button> = new WeakSet();

/**
 * Brings a footer button to the air design, its classic color turned into the matching style.
 * A button that asks for useAirDesign: false stays classic, as does a classic split button;
 * an explicit style stays as it is.
 */
export function applyAirDesign(button: BaseButton): void
{
	if (!(button instanceof Button) || airDesignApplied.has(button))
	{
		return;
	}

	airDesignApplied.add(button);
	const options = button.options as ButtonOptions;
	if (!button.hasAirDesign())
	{
		// setAirDesign() of a split button switches only its switcher: its parts would stay classic.
		if (options.useAirDesign === false || button instanceof SplitButton)
		{
			return;
		}

		button.setAirDesign(true);
		button.setNoCaps(true);
	}

	// A classic button has no style yet, an air one got its style option or FILLED from the constructor:
	// a style set at runtime since then stays as it is.
	const style = button.getStyle();
	if (!style || style === (options.style || AirButtonStyle.FILLED))
	{
		button.setStyle(options.style ?? getAirStyle(button));
	}
}

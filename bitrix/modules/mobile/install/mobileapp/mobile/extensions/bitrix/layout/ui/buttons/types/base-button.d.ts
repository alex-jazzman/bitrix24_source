// Icon and the styles are declared in dev/janative/types; an inline import keeps this file ambient,
// so the names below stay visible to JSDoc in .js — a top-level import would turn the file into a module
type BaseButtonIcon = import('../../../../../../../../../dev/janative/types/enum/icon').Icon;
type BaseButtonStyle = Partial<import('../../../../../../../../../dev/janative/types/style/element').ElementStyle>;
type BaseButtonTextStyle = Partial<import('../../../../../../../../../dev/janative/types/style/element').TextStyle>;

// props of BaseButton and its inheritors: ActionButton, CancelButton, PrimaryButton, SuccessButton
type BaseButtonProps = {
	text: string;
	onClick: () => void;
	// the class name in upper case by default
	testId?: string;
	// outline or filled design instead of a plain one
	rounded?: boolean;
	// a string icon is the legacy svg content: the design-system button does not draw it
	icon?: BaseButtonIcon | string;
	// only button reaches the design-system button; text and icon are legacy and ignored
	style?: {
		button?: BaseButtonStyle;
		text?: BaseButtonTextStyle;
		icon?: BaseButtonStyle;
	};
};

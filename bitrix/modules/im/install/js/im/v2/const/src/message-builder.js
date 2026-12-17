import { type AirButtonStyle } from 'ui.vue3.components.button';

type BaseBlock = {
	id: string | number,
	type: string,
	footer?: Array<FooterRow>,
	// Gap between the content of the block and its footer; no field draws the default step. Comes
	// beside the footer and not inside it: the footer is an array of rows for every client reading it.
	footerSpacing?: $Values<typeof FooterSpacing>,
	// Only text and list blocks are given sources today, the way only some blocks are given a
	// footer; both are read off the union of block types, so both are declared here.
	sources?: SourcesMap,
};

/**
 * One source of a block, the way the server sends it: `metaData` is null when the server knows
 * nothing about the source beyond its address.
 */
export type SourceItem = {
	url: string,
	metaData?: { title?: string, description?: string } | null,
};

// Sources of a block, addressed by the id the server gave each of them.
export type SourcesMap = { [key: string]: SourceItem };

export type TitleBlockType = BaseBlock & {
	text: string,
	size: 1 | 2,
	color?: $Values<typeof MessageBuilderPlainColorToken> | $Values<typeof MessageBuilderGradientColorToken>,
};

export type TextBlockType = BaseBlock & {
	text: string,
};

type IconItem = {
	type?: 'bullet' | 'number' | 'arrow' | 'search',
	color: $Values<typeof MessageBuilderPlainColorToken>,
};
type ListItem = { text: string, color: $Values<typeof MessageBuilderPlainColorToken>, icon?: IconItem };
type Fold = { title: string, isOpened: boolean };

export type OrderedListBlockType = BaseBlock & {
	color: $Values<typeof MessageBuilderPlainColorToken>,
	elements: Array<ListItem>,
	fold?: Fold,
};

export type UnorderedListBlockType = BaseBlock & {
	color: $Values<typeof MessageBuilderPlainColorToken>,
	icon?: IconItem,
	elements: Array<ListItem>,
	fold?: Fold,
};

export type MapBlockAction = {
	type: typeof FooterElementBehavior.linkButton,
	url: string,
};

export type MapBlockType = BaseBlock & {
	imageUrl: string,
	text?: string,
	status?: string,
	action?: MapBlockAction,
};

export type LineDividerBlockType = BaseBlock;

export type SpaceDividerBlockType = BaseBlock & {
	size: 's' | 'm' | 'l',
};

export type TableBlockType = BaseBlock & {
	rows: Array<Array<{ text: string }>>,
};

type BaseButton = {
	id: string | number,
	title: string,
	design: $Keys<typeof AirButtonStyle>,
};

export type EventButtonBlockType = BaseButton & {
	type: 'eventButton',
	actionId: string,
	actionParams?: { [string]: any },
};

export type LinkButtonBlockType = BaseButton & {
	type: 'linkButton',
	url: string,
};

export type RequestButtonBlockType = BaseButton & {
	type: 'requestButton',
	actionId: string,
	actionParams?: { [string]: any },
	disabled: boolean,
};

export type AnyButtonBlock = EventButtonBlockType | LinkButtonBlockType | RequestButtonBlockType;

type BaseFooterElement = {
	id: string,
	kind: $Values<typeof FooterElementKind>,
	title: string,
	// Design token of the element's kind; an unknown one falls back to the kind's default (AC-036).
	design: string,
	// Users allowed to act on the element; no field leaves it open to everyone.
	forUsers?: number[],
	// Whether the title is drawn on the button; no field draws it, as before.
	showTitle?: boolean,
	// Icon of the element, a value of the builder icon enum; an unknown one keeps the title.
	icon?: string,
	// Size of a chip, named the way the application names it; no field draws the smaller of the two.
	size?: 's' | 'm',
};

export type LinkFooterElement = BaseFooterElement & {
	type: 'linkButton',
	url: string,
};

export type ActionFooterElement = BaseFooterElement & {
	type: 'eventButton',
	actionId: string,
	actionParams?: { [string]: any } | null,
};

export type AnyFooterElement = LinkFooterElement | ActionFooterElement;

export type FooterRow = Array<AnyFooterElement>;

export type CardBlockType = BaseBlock & {
	imageUrl?: string,
	title: string,
	text?: string,
	buttons?: EventButtonBlockType[],
};

type Progress = {
	value: number,
	colorToken?: $Values<typeof MessageBuilderPlainColorToken> | $Values<typeof MessageBuilderGradientColorToken>,
};

export type AiAssistantSearchBlockType = BaseBlock & {
	title: string,
	text: string,
	progress?: Progress,
};

export type GalleryBlockType = BaseBlock & {
	title: string,
	fileIds: number[],
};

export type FileBlockType = BaseBlock & {
	fileIds: number[],
};

export type AudioBlockType = BaseBlock & {
	fileId: number,
};

export type FormFieldOption = {
	id: string,
	label: string,
};

export type FormFieldBlockType = {
	id: string,
	type: $Values<typeof FormFieldType>,
	label?: string,
	placeholder?: string,
	options?: FormFieldOption[],
	disabled: boolean,
};

export type FormBlockType = BaseBlock & {
	elements: FormFieldBlockType[],
	buttons: RequestButtonBlockType[][],
};

export type AnyBlockType =
	TitleBlockType
	| TextBlockType
	| OrderedListBlockType
	| UnorderedListBlockType
	| MapBlockType
	| LineDividerBlockType
	| SpaceDividerBlockType
	| TableBlockType
	| CardBlockType
	| GalleryBlockType
	| FileBlockType
	| AudioBlockType
	| FormBlockType
	| AiAssistantSearchBlockType;

export const MessageBuilderPlainColorToken = {
	base: 'base',
	primary: 'primary',
	secondary: 'secondary',
	alert: 'alert',
	success: 'success',
	tertiary: 'tertiary',
};

export const MessageBuilderGradientColorToken = {
	'ai-assistant': 'ai-assistant',
};

export const MessageBuilderBackgroundPlainToken = 'plain';

// Mirrors SendContextualStatus::THINKING_SEARCH_BLOCK_ID. messages/builder/updateBlock silently
// does nothing on a mismatched id, so the plan player must address the block by the server's id.
export const AiAssistantThinkingBlockId = 'aiassistant-thinking-search';

export const FormFieldType = Object.freeze({
	singleLineText: 'singleLineText',
	multilineText: 'multilineText',
	select: 'select',
	radio: 'radio',
	checkbox: 'checkbox',
});

// The `kind` field of a footer element (DTO-01) - how it looks. Mirrors the server enum
// (Footer\Kind): an element of an unknown kind is drawn as a button.
export const FooterElementKind = Object.freeze({
	button: 'button',
	chip: 'chip',
});

// The `footerSpacing` field of a block - the gap it keeps between its content and its footer.
// Mirrors the server enum (Footer\Spacing); a step the web does not know falls back to the default,
// because the gap is a look and not what the element is recognized by.
export const FooterSpacing = Object.freeze({
	none: 'none',
	sm: 'sm',
	md: 'md',
	lg: 'lg',
});

// The `type` field of a footer element (DTO-01) - what the element does, not how it looks.
// An element with a behaviour missing from this list is not drawn and is not an error (AC-021, ERR-008).
export const FooterElementBehavior = Object.freeze({
	linkButton: 'linkButton',
	eventButton: 'eventButton',
});

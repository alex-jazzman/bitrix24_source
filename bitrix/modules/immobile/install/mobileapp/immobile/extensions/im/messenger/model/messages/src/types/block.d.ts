export type BlockBackgroundType = 'plain';

export type BlockConfig = {
	elements: Array<BaseBlockElementType>,
	background?: BlockBackgroundType,
	unsupportedBlock?: { text: string, iconColor: string },
	sourceButton?: { icon: string, text: string },
}

export type BaseBlockElementType =
	BaseTextBlockElementType
	| TitleBlockElementType
	| LineDividerBlockElementType
	| SpaceDividerBlockElementType
	| MapBlockElementType
	| UnorderedListBlockElementType
	| OrderedListBlockElementType
	| ActionButtonBlockElementType
	| GalleryBlockElementType
	| AudioBlockElementType
	| FileBlockElementType
	| ContextBlockElementType
	| DropdownMenuBlockElementType
	| GeoBlockElementType
	| TableBlockElementType
	| BulletListBlockElementType
	| CardBlockElementType
	| InlineElementBlockType
	| AiAssistantSearchBlockElementType
	| FormBlockElementType
	| MarkdownTableBlockElementType
	| MarkdownCodeBlockElementType
	| MarkdownQuoteBlockElementType;

export type TitleBlockElementType = {
	id: string,
	type: 'title',
	text: string,
	size?: TitleSizeType,
	color?: BlockColorToken,
	colorGradient?: BlockColorGradient,
	footer?: BlockFooterType,
}
export type TitleSizeType = 1 | 2;

export type BaseTextBlockElementType = {
	id: string,
	type: 'text',
	text: string,
	sources?: BlockSourcesType,
	footer?: BlockFooterType,
}

export type LineDividerBlockElementType = {
	id: string,
	type: 'lineDivider',
}

export type SpaceDividerBlockElementType = {
	id: string,
	type: 'spaceDivider',
	size?: SpaceDividerSizeType,
}
export type SpaceDividerSizeType = 's' | 'm' | 'l';

export type MapBlockElementType = {
	id: string,
	type: 'map',
	imageUrl: string,
	text?: string | null,
	status?: string | null,
	footer?: BlockFooterType,
	action?: MapBlockActionType,
}

export type MapBlockActionType = {
	type: 'linkButton',
	url: string,
}

export type UnorderedListBlockElementType = {
	id: string,
	type: 'unorderedList',
	icon?: UnorderedListBlockIconType,
	elements: Array<{ text: string, color?: BlockColorToken, colorGradient?: BlockColorGradient, icon?: UnorderedListBlockIconType }>,
	fold?: BlockFoldType,
	sources?: BlockSourcesType,
	color?: BlockColorToken,
	colorGradient?: BlockColorGradient,
	footer?: BlockFooterType,
}
export type UnorderedListBlockIconType = { type: UnorderedListIconTypeValue, color?: BlockColorToken, colorGradient?: BlockColorGradient };
export type UnorderedListIconTypeValue = 'bullet' | 'arrow' | 'search' | 'circle_check';

export type OrderedListBlockElementType = {
	id: string,
	type: 'orderedList',
	elements: Array<{ text: string, color?: BlockColorToken, colorGradient?: BlockColorGradient }>,
	fold?: BlockFoldType,
	sources?: BlockSourcesType,
	color?: BlockColorToken,
	colorGradient?: BlockColorGradient,
	footer?: BlockFooterType,
}

export type TableBlockElementType = {
	id: string,
	type: 'table',
	rows: Array<Array<{ text: string }>>,
	footer?: BlockFooterType,
}

export type ActionButtonBlockElementType = {
	id: string,
	type: 'action_button',
	text: string,
	actionId: string,
	params?: object,
	style?: object,
}

export type GalleryBlockElementType = {
	id: string,
	type: 'gallery',
	fileIds: Array<number>,
	footer?: BlockFooterType,
}

export type AudioBlockElementType = {
	id: string,
	type: 'audio',
	fileId: number,
}

export type FileBlockElementType = {
	id: string,
	type: 'file',
	fileIds: Array<number>,
}

export type ContextBlockElementType = {
	id: string,
	type: 'context',
	elements: Array<ContextElementType>,
	alignment?: 'left' | 'right',
}

export type DropdownMenuBlockElementType = {
	id: string,
	type: 'dropdown_menu',
	placeholder: string,
	options?: Array<{ label: string, value: string }>,
	optionsUrl?: string,
	actionId: string,
}

export type GeoBlockElementType = {
	id: string,
	type: 'geo',
	coordinates: { lat: number, lng: number } | string,
	zoom?: number,
	width?: string | number,
	height?: string | number,
	markers?: Array<GeoMarkerType>,
}

export type BulletListBlockElementType = {
	id: string,
	type: 'bullet_list',
	items: Array<string>,
	bulletStyle?: 'circle' | 'square' | string,
	color?: string,
}

export type CardBlockElementType = {
	id: string,
	type: 'card',
	imageUrl?: string,
	title: string,
	text?: string,
	buttons?: Array<Array<BlockButtonTypeData>>,
}

export type BlockButtonTypeData = EventButtonType | LinkButtonType | RequestButtonType;

export type EventButtonType = {
	id: string,
	type: 'eventButton',
	title: string,
	design?: CardButtonDesignType,
	actionId: string,
	actionParams?: object,
}

export type LinkButtonType = {
	id: string,
	type: 'linkButton',
	title: string,
	design?: CardButtonDesignType,
	url: string,
}

export type RequestButtonType = {
	id: string,
	type: 'requestButton',
	title: string,
	design?: CardButtonDesignType,
	actionId: string,
	actionParams?: object,
	/** transient client-side lock state during a form submit; never sent to the server */
	disabled?: boolean,
	/** transient client-side loader state during a form submit; never sent to the server */
	hasLoader?: boolean,
	/** client-only marker: disabled/hasLoader were set transiently by the submit lock */
	isTransientDisabled?: boolean,
}

export type CardButtonDesignType = 'FILLED' | 'OUTLINE_ACCENT_2' | 'PLAIN_NO_ACCENT';

export type AiAssistantSearchBlockElementType = {
	id: string,
	type: 'aiAssistantSearch',
	title: string,
	text: string,
	progress?: BlockProgressType,
	footer?: BlockFooterType,
}

export type BlockProgressType = {
	value: number,
	colorToken?: BlockColorToken,
}

export type FormBlockElementType = {
	id: string,
	type: 'form',
	elements: Array<FormFieldType>,
	buttons: Array<Array<RequestButtonType>>,
}

export type BlockFooterType = {
	buttons?: Array<Array<BlockButtonTypeData>>,
	chips?: Array<Array<object>>,
}

export type MarkdownTableCellType = { text: string };

export type MarkdownTableBlockElementType = BlockFooterType & {
	id: string,
	type: 'markdownTable',
	header: Array<MarkdownTableCellType>,
	rows: Array<Array<MarkdownTableCellType>>,
}

export type MarkdownCodeBlockElementType = BlockFooterType & {
	id: string,
	type: 'markdownCode',
	text: string,
}

export type MarkdownQuoteBlockElementType = BlockFooterType & {
	id: string,
	type: 'markdownQuote',
	text: string,
}

export type FormFieldType = {
	id: string,
	type: FormFieldTypeValue,
	label?: string | null,
	placeholder?: string | null,
	options?: Array<{ id: string, label: string }>,
	disabled: boolean,
	/** client-only marker: disabled was set transiently by the submit lock */
	isTransientDisabled?: boolean,
}
export type FormFieldTypeValue = 'singleLineText' | 'multilineText' | 'select' | 'radio' | 'checkbox';

export type InlineElementBlockType =
	| { type: 'user', userId: string, name?: string, avatarUrl?: string }
	| { type: 'icon', iconId: string, color?: string }
	| { type: 'task', taskId: string, title?: string }

export type ContextElementType =
	| { type: 'text', text: string, color?: string }
	| { type: 'icon', iconId: string, color?: string }

export type GeoMarkerType = {
	coordinates: object,
	iconDiskId?: number,
}

/** Footer of a block as the server sends it (DTO-01): rows of elements, at most 2 rows of 3. */
export type BlockFooterType = Array<Array<BlockFooterElementType>>;

export type BlockFooterElementType = {
	id: string,
	/** `button` when the server sends none */
	kind?: BlockFooterKindType,
	type: BlockFooterElementBehaviourType,
	title: string,
	design?: string,
	/** only for `linkButton` */
	url?: string,
	/** only for `eventButton` */
	actionId?: string,
	actionParams?: object | null,
	/** the element is drawn only to these users; no field means every user, an empty list means none */
	forUsers?: Array<number>,
	/** the title is drawn next to the icon; `false` leaves the icon alone */
	showTitle?: boolean,
	/** icon of the builder enum; a value the client has no icon for is drawn without one */
	icon?: string,
	/** size of a chip; no field draws the smaller of the two, the one chips have always been drawn in */
	size?: 's' | 'm',
}

export type BlockFooterKindType = 'button' | 'chip';
export type BlockFooterElementBehaviourType = 'linkButton' | 'eventButton';

/** Footer of a block as the native widget takes it (TPL-01): one of the two keys, never both. */
export type DialogWidgetFooterButtonType = {
	id: string,
	text: string,
	design: string,
	disabled: boolean,
	hasLoader: boolean,
	iconName?: string,
	/** name of a button drawn without its title; sent only to a build with the icon-only footer key */
	accessibilityLabel?: string,
	/** title a build with the icon-only footer key draws when it does not know the icon */
	fallbackTitle?: string,
	/** icon a build with the icon-only footer key draws when it does not know iconName */
	fallbackIcon?: string,
}

export type DialogWidgetFooterChipType = {
	id: string,
	text: string,
	size: 's' | 'm',
	design: string,
	mode: string,
	iconName?: string,
	/** name of a chip drawn without its title; sent only to a build with the icon-only footer key */
	accessibilityLabel?: string,
	/** title a build with the icon-only footer key draws when it does not know the icon */
	fallbackTitle?: string,
	/** icon a build with the icon-only footer key draws when it does not know iconName */
	fallbackIcon?: string,
}

export type BlockColorToken = 'base' | 'primary' | 'secondary' | 'alert' | 'success' | 'tertiary' | 'ai-assistant';

export type BlockColorGradient = {
	colors: Array<string>,
	positions?: Array<number>,
	angle?: number,
}

export type BlockSourcesType = Record<number, BlockSourceItem>;

export type BlockSourceItem = {
	url: string,
	metaData?: {
		title?: string | null,
		description?: string | null,
	},
}

export type BlockFoldType = {
	title: string,
	isOpened?: boolean,
}

export type DialogWidgetBlockItemBlockType = Omit<BaseBlockElementType, 'sources' | 'footer'> & {
	buttons?: Array<Array<DialogWidgetFooterButtonType>>,
	chips?: Array<Array<DialogWidgetFooterChipType>>,
}

export type DialogWidgetBlockItem = Omit<BlockConfig, 'elements'> & {
	blocks: Array<DialogWidgetBlockItemBlockType>
}

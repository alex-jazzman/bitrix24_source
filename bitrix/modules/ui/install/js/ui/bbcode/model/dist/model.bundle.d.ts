/* eslint-disable */
declare global {
	namespace BX.UI.BBCode {
		type BBCodeNodeOptions = {
			name?: string;
			parent?: BBCodeParentNode | null;
			children?: Array<BBCodeContentNode | BBCodeFragmentNode>;
			scheme?: BBCodeScheme;
		};

		type BBCodeParentNode = BBCodeRootNode | BBCodeElementNode | BBCodeFragmentNode;

		type BBCodeContentNode = BBCodeElementNode | BBCodeTextNode | BBCodeSpecialCharNode;

		type BBCodeTextNodeContent = string | number;

		type BBCodeTextNodeConstructorOptions = string | (BBCodeNodeOptions & {
			content?: BBCodeTextNodeContent;
		});

		type BBCodeToStringOptions = {
			encode?: boolean;
		};

		type BBCodeSerializedTextNode = {
			name: string;
			content: BBCodeTextNodeContent;
		};

		type BBCodeSpecialCharNode = BBCodeNewLineNode | BBCodeTabNode;

		type FragmentNodeOptions = {
			children?: Array<BBCodeContentNode | BBCodeFragmentNode>;
			scheme: BBCodeScheme;
		};

		type BBCodeNodeName = string;

		type BBCodeGroupName = string;

		type BBCodeNodeStringifier = (node: BBCodeElementNode, scheme: BBCodeScheme, toStringOptions: BBCodeToStringOptions) => string;

		type BBCodeNodeSerializer = (node: BBCodeContentNode, scheme: BBCodeScheme) => unknown;

		type BBCodeNodeSchemeOptions = {
			name: BBCodeNodeName | Array<BBCodeNodeName>;
			group?: BBCodeGroupName | Array<BBCodeGroupName>;
			stringify?: BBCodeNodeStringifier | null;
			serialize?: BBCodeNodeSerializer | null;
			allowedIn?: Array<BBCodeNodeName>;
			onChange?: () => void;
		};

		type BBCodeNodeConverter = (node: BBCodeContentNode, scheme: BBCodeScheme, parent: BBCodeElementNode) => BBCodeContentNode | Array<BBCodeContentNode> | null;

		type NotAllowedChildrenCallbackOptions = {
			node: BBCodeElementNode;
			scheme: BBCodeScheme;
			children: Array<BBCodeContentNode>;
		};

		type BBCodeNodeOnParse = (node: BBCodeContentNode, scheme?: BBCodeScheme) => void;

		type BBCodeTagSchemeOptions = BBCodeNodeSchemeOptions & {
			void?: boolean;
			canBeEmpty?: boolean;
			convertChild?: BBCodeNodeConverter | null;
			allowedChildren?: Array<BBCodeNodeName>;
			onNotAllowedChildren?: (options: NotAllowedChildrenCallbackOptions) => void;
			onParse?: BBCodeNodeOnParse;
		};

		type OutputTagCases = (typeof BBCodeScheme.Case)[keyof typeof BBCodeScheme.Case];

		type ParentChildMap = Map<BBCodeNodeName | BBCodeGroupName, ParentChildMapEntry>;

		type ParentChildMapEntry = {
			allowedChildren: Set<BBCodeNodeName | BBCodeGroupName>;
			allowedIn: Set<BBCodeNodeName | BBCodeGroupName>;
			aliases: Set<BBCodeNodeName | BBCodeGroupName>;
		};

		type BBCodeSchemeOptions = {
			tagSchemes?: Array<BBCodeTagScheme>;
			outputTagCase?: OutputTagCases | null;
			unresolvedNodesHoisting?: boolean | null;
			encoder?: BX.UI.BBCode.BBCodeEncoder;
		};

		type RootNodeOptions = {
			children?: Array<BBCodeContentNode | BBCodeFragmentNode>;
			scheme: BBCodeScheme;
		};

		type BBCodeElementNodeOptions = BBCodeNodeOptions & {
			scheme: BBCodeScheme;
			attributes?: BX.JsonObject;
			value?: BBCodeElementNodeValue;
		};

		type BBCodeElementNodeValue = string | number | boolean;

		type BBCodeTextNodeOptions = BBCodeTextNodeContent | BBCodeTextNodeConstructorOptions;

		type SerializedBBCodeNode = {
			name: string;
			children: Array<SerializedBBCodeNode | BBCodeSerializedTextNode>;
		};

		type FilteredChildren = {
			resolved: Array<BBCodeContentNode>;
			unresolved: Array<BBCodeContentNode>;
		};

		type SerializedBBCodeElementNode = SerializedBBCodeNode & {
			attributes: BX.JsonObject;
			value: BBCodeElementNodeValue;
			void: boolean;
		};

		type DefaultBBCodeSchemeOptions = BBCodeSchemeOptions & {
			fileTag?: 'disk' | 'file' | 'none';
		};

		class BBCodeRootNode extends BBCodeElementNode {
			constructor(options: RootNodeOptions);
			setScheme(scheme: BBCodeScheme, onUnknown?: (node: BBCodeContentNode, scheme: BBCodeScheme) => void): void;
			getParent(): null;
			clone(options?: {
				deep?: boolean;
			}): BBCodeRootNode;
			toString(options?: BBCodeToStringOptions): string;
			toJSON(): any;
		}

		class BBCodeElementNode extends BBCodeNode {
			attributes: BX.JsonObject;
			value: BBCodeElementNodeValue;
			[elementVoidSymbol]: boolean;
			constructor(options: BBCodeElementNodeOptions);
			setScheme(scheme: BBCodeScheme, onUnknown?: (node: BBCodeContentNode, scheme: BBCodeScheme) => void): void;
			filterChildren(children: Array<BBCodeContentNode>): FilteredChildren;
			convertChildren(children: Array<BBCodeContentNode>): Array<BBCodeContentNode>;
			setValue(value: BBCodeElementNodeValue | undefined): void;
			getValue(): BBCodeElementNodeValue;
			isVoid(): boolean;
			canBeEmpty(): boolean;
			hasGroup(groupName: string): boolean;
			setAttributes(attributes: BX.JsonObject | undefined): void;
			setAttribute(name: string, value: BX.JsonValue | null | undefined): void;
			getAttribute(name: string): BX.JsonValue | null | undefined;
			getAttributes(): BX.JsonObject;
			[appendChildrenSymbol](children: Array<BBCodeContentNode | BBCodeFragmentNode>): void;
			prependChild(...children: Array<BBCodeContentNode | BBCodeFragmentNode>): void;
			replaceChild(targetNode: BBCodeContentNode, ...children: Array<BBCodeContentNode | BBCodeFragmentNode>): void;
			toStringValue(): string;
			toStringAttributes(): string;
			getContent(options?: BBCodeToStringOptions): string;
			getOpeningTag(): string;
			getClosingTag(): string;
			clone(options?: {
				deep?: boolean;
			}): BBCodeElementNode;
			splitByChildIndex(index: number): Array<BBCodeElementNode | null>;
			getTagScheme(): BBCodeTagScheme;
			trimStartLinebreaks(): void;
			trimEndLinebreaks(): void;
			trimLinebreaks(): void;
			trimLinebreaksOnce(): void;
			toString(options?: BBCodeToStringOptions): string;
			toJSON(): SerializedBBCodeElementNode;
		}

		class BBCodeNode {
			[nameSymbol]: string;
			children: Array<BBCodeContentNode | BBCodeFragmentNode>;
			constructor(options?: BBCodeNodeOptions);
			static get ELEMENT_NODE(): number;
			static get TEXT_NODE(): number;
			static get ROOT_NODE(): number;
			static get FRAGMENT_NODE(): number;
			static freezeProperty(node: BBCodeNode, property: string | symbol, value: unknown, enumerable?: boolean): void;
			static makeNonEnumerableProperty(node: BBCodeNode, property: string): void;
			static flattenChildren(children: Array<BBCodeContentNode | BBCodeFragmentNode>): Array<BBCodeContentNode>;
			setScheme(scheme: BBCodeScheme, onUnknown?: (node: BBCodeContentNode, scheme: BBCodeScheme) => void): void;
			getScheme(): BBCodeScheme;
			getTagScheme(): BBCodeNodeScheme;
			getEncoder(): BX.UI.BBCode.BBCodeEncoder;
			prepareCase(value: string): string;
			setName(name: string | undefined): void;
			getName(): string;
			getDisplayedName(): string;
			setParent(parent?: BBCodeParentNode | null): void;
			getParent(): BBCodeParentNode | null;
			getType(): number;
			hasParent(): boolean;
			remove(): void;
			setChildren(children: Array<BBCodeContentNode | BBCodeFragmentNode> | undefined): void;
			getChildren(): Array<BBCodeContentNode>;
			getLastChild(): BBCodeContentNode | null | undefined;
			getLastChildOfType(type: number): BBCodeContentNode | null | undefined;
			getLastChildOfName(name: string): BBCodeContentNode | null | undefined;
			getFirstChild(): BBCodeContentNode | null | undefined;
			getFirstChildOfType(type: number): BBCodeContentNode | null | undefined;
			getFirstChildOfName(name: string): BBCodeContentNode | null | undefined;
			getPreviewsSibling(): BBCodeContentNode | null | undefined;
			getPreviewsSiblings(): Array<BBCodeContentNode> | null;
			getNextSibling(): BBCodeContentNode | null | undefined;
			getNextSiblings(): Array<BBCodeContentNode> | null;
			getChildrenCount(): number;
			hasChildren(): boolean;
			isEmpty(): boolean;
			adjustChildren(): void;
			setDelayedChildren(children: Array<BBCodeContentNode>): void;
			addDelayedChildren(children: Array<BBCodeContentNode>): void;
			hasDelayedChildren(): boolean;
			getDelayedChildren(): Array<BBCodeContentNode>;
			appendChild(...children: Array<BBCodeContentNode | BBCodeFragmentNode>): void;
			[appendChildrenSymbol](children: Array<BBCodeContentNode | BBCodeFragmentNode>): void;
			prependChild(...children: Array<BBCodeContentNode | BBCodeFragmentNode>): void;
			insertBefore(...nodes: Array<BBCodeContentNode>): void;
			insertAfter(...nodes: Array<BBCodeContentNode>): void;
			propagateChild(...children: Array<BBCodeContentNode>): void;
			[propagateChildrenSymbol](children: Array<BBCodeContentNode>): void;
			onNodeDidMount(): void;
			removeChild(...children: Array<BBCodeContentNode>): void;
			replaceChild(targetNode: BBCodeContentNode, ...children: Array<BBCodeContentNode | BBCodeFragmentNode>): void;
			replace(...children: Array<BBCodeContentNode | BBCodeFragmentNode>): void;
			clone(options?: {
				deep?: boolean;
			}): BBCodeNode;
			toPlainText(): string;
			getTextContent(): string;
			getPlainTextLength(): number;
			removePreviewsSiblings(): void;
			removeNextSiblings(): void;
			findByTextIndex(index: number): {
				node: BBCodeTextNode;
				startIndex: number;
				endIndex: number;
			} | null;
			split(options: {
				offset: number;
				byWord?: boolean;
			}): Array<this | null>;
			static flattenAst(ast: BBCodeNode): Array<BBCodeContentNode>;
			toJSON(): SerializedBBCodeNode | BBCodeSerializedTextNode;
		}

		class BBCodeTextNode extends BBCodeNode {
			[nameSymbol]: string;
			[contentSymbol]: BBCodeTextNodeContent;
			constructor(options?: BBCodeTextNodeConstructorOptions);
			static isTextNodeContent(value: unknown): value is BBCodeTextNodeContent;
			setName(name: string | undefined): void;
			setContent(content: BBCodeTextNodeContent | undefined): void;
			getContent(): BBCodeTextNodeContent;
			adjustChildren(): void;
			getLength(): number;
			isEmpty(): boolean;
			clone(options?: {
				deep?: boolean;
			}): BBCodeTextNode;
			split(options: {
				offset: number;
				byWord?: boolean;
			}): Array<this | null>;
			toString(options?: BBCodeToStringOptions): string;
			toPlainText(): string;
			toJSON(): BBCodeSerializedTextNode;
		}

		class BBCodeNewLineNode extends BBCodeTextNode {
			[nameSymbol]: string;
			[contentSymbol]: string;
			constructor(options?: BBCodeTextNodeConstructorOptions);
			setContent(options: BBCodeTextNodeContent | undefined): void;
			clone(options?: {
				deep?: boolean;
			}): BBCodeNewLineNode;
		}

		class BBCodeTabNode extends BBCodeTextNode {
			[nameSymbol]: string;
			[contentSymbol]: string;
			constructor(options?: BBCodeTextNodeConstructorOptions);
			setContent(options: BBCodeTextNodeContent | undefined): void;
			clone(options?: {
				deep?: boolean;
			}): BBCodeTabNode;
		}

		class BBCodeFragmentNode extends BBCodeElementNode {
			constructor(options: FragmentNodeOptions);
			clone(options?: {
				deep?: boolean;
			}): BBCodeFragmentNode;
		}

		class BBCodeScheme {
			static Case: {
				LOWER: 'lower';
				UPPER: 'upper';
			};
			tagSchemes: Array<BBCodeTagScheme>;
			outputTagCase: OutputTagCases;
			unresolvedNodesHoisting: boolean;
			encoder: BX.UI.BBCode.BBCodeEncoder;
			parentChildMap: ParentChildMap | null;
			static isNodeScheme(value: unknown): boolean;
			static getTagName(node: string | BBCodeNode): string | null;
			constructor(options?: BBCodeSchemeOptions);
			onTagSchemeChange(): void;
			setTagSchemes(tagSchemes: Array<BBCodeTagScheme> | undefined): void;
			setTagScheme(...tagSchemes: Array<BBCodeTagScheme>): void;
			getTagSchemes(): Array<BBCodeTagScheme>;
			getTagScheme(node: string | BBCodeNode): BBCodeTagScheme | null | undefined;
			setOutputTagCase(tagCase: OutputTagCases | null | undefined): void;
			getOutputTagCase(): OutputTagCases;
			setUnresolvedNodesHoisting(value: boolean | null | undefined): void;
			isAllowedUnresolvedNodesHoisting(): boolean;
			setEncoder(encoder: BX.UI.BBCode.BBCodeEncoder | undefined): void;
			getEncoder(): BX.UI.BBCode.BBCodeEncoder;
			getAllowedTags(): Array<string>;
			isAllowedTag(node: string | BBCodeNode): boolean;
			isVoid(node: string | BBCodeNode): boolean;
			isElement(node: BBCodeNode): boolean;
			isRoot(node: BBCodeNode): boolean;
			isFragment(node: BBCodeNode): boolean;
			isAnyText(node: BBCodeNode): boolean;
			isText(node: BBCodeNode): boolean;
			isNewLine(node: BBCodeNode): boolean;
			isTab(node: BBCodeNode): boolean;
			getParentChildMap(): ParentChildMap;
			isChildAllowed(parent: string | BBCodeNode, child: string | BBCodeNode): boolean;
			createRoot(options?: Omit<RootNodeOptions, 'scheme'>): BBCodeRootNode;
			createNode(options: BBCodeNodeOptions): BBCodeNode;
			createElement(options: Omit<BBCodeElementNodeOptions, 'scheme' | 'name'> & {
				name: string;
			}): BBCodeElementNode;
			createText(options?: BBCodeTextNodeOptions): BBCodeTextNode;
			createNewLine(options?: BBCodeTextNodeOptions): BBCodeNewLineNode;
			createTab(options?: BBCodeTextNodeOptions): BBCodeTabNode;
			createFragment(options?: Omit<FragmentNodeOptions, 'scheme'>): BBCodeFragmentNode;
		}

		class BBCodeTagScheme extends BBCodeNodeScheme {
			[tagSchemeVoidSymbol]: boolean;
			[canBeEmptySymbol]: boolean;
			childConverter: BBCodeNodeConverter | null;
			allowedChildren: Array<BBCodeNodeName>;
			notAllowedChildrenCallback: ((options: NotAllowedChildrenCallbackOptions) => void) | null | undefined;
			onParseHandler: BBCodeNodeOnParse | null | undefined;
			constructor(options: BBCodeTagSchemeOptions);
			static defaultBlockStringifier(node: BBCodeElementNode, scheme: BBCodeScheme, options?: BBCodeToStringOptions): string;
			static defaultOnBlockParseHandler(node: BBCodeContentNode): void;
			static stripFormatting({ node, children }: NotAllowedChildrenCallbackOptions): void;
			setVoid(value: boolean | undefined): void;
			isVoid(): boolean;
			setCanBeEmpty(value: boolean | undefined): void;
			canBeEmpty(): boolean;
			setChildConverter(converter: BBCodeNodeConverter | null | undefined): void;
			getChildConverter(): BBCodeNodeConverter | null;
			setAllowedChildren(allowedChildren: Array<BBCodeNodeName> | undefined): void;
			getAllowedChildren(): Array<BBCodeNodeName>;
			isChildAllowed(tagName: string): boolean;
			setNotAllowedChildrenCallback(callback: ((options: NotAllowedChildrenCallbackOptions) => void) | undefined): void;
			hasNotAllowedChildrenCallback(): boolean;
			runNotAllowedChildrenCallback(options: NotAllowedChildrenCallbackOptions): void;
			setOnParseHandler(handler: BBCodeNodeOnParse | undefined): void;
			getOnParseHandler(): BBCodeNodeOnParse | null | undefined;
			runOnParseHandler(node: BBCodeContentNode): void;
		}

		class BBCodeNodeScheme {
			name: Array<BBCodeNodeName>;
			group: Array<BBCodeGroupName>;
			stringifier: BBCodeNodeStringifier | null;
			serializer: BBCodeNodeSerializer | null;
			allowedIn: Array<BBCodeNodeName>;
			onChangeHandler: (() => void) | null | undefined;
			constructor(options: BBCodeNodeSchemeOptions);
			setName(name: BBCodeNodeSchemeOptions['name']): void;
			getName(): Array<string>;
			removeName(...names: Array<BBCodeNodeName>): void;
			setGroup(name: BBCodeNodeSchemeOptions['group']): void;
			removeGroup(...groups: Array<BBCodeGroupName>): void;
			getGroup(): Array<BBCodeGroupName>;
			hasGroup(groupName: string): boolean;
			setStringifier(stringifier: BBCodeNodeStringifier | null | undefined): void;
			getStringifier(): BBCodeNodeStringifier | null;
			setSerializer(serializer: BBCodeNodeSerializer | null | undefined): void;
			getSerializer(): BBCodeNodeSerializer | null;
			setAllowedIn(allowedParents: Array<BBCodeNodeName> | undefined): void;
			getAllowedIn(): Array<BBCodeNodeName>;
			isAllowedIn(tagName: string): boolean;
			setOnChangeHandler(handler: (() => void) | undefined): void;
			getOnChangeHandler(): (() => void) | null | undefined;
			runOnChangeHandler(): void;
		}

		class BBCodeTextScheme extends BBCodeNodeScheme {
			constructor(options?: Omit<BBCodeNodeSchemeOptions, 'name'>);
		}

		class BBCodeNewLineScheme extends BBCodeNodeScheme {
			constructor(options?: Omit<BBCodeNodeSchemeOptions, 'name'>);
		}

		class BBCodeTabScheme extends BBCodeNodeScheme {
			constructor(options?: Omit<BBCodeNodeSchemeOptions, 'name'>);
		}

		class DefaultBBCodeScheme extends BBCodeScheme {
			constructor(options?: DefaultBBCodeSchemeOptions);
		}
	}
}

declare const nameSymbol: unique symbol;

declare const contentSymbol: unique symbol;

declare const tagSchemeVoidSymbol: unique symbol;

declare const canBeEmptySymbol: unique symbol;

/**
 * The model passes a list of children between its own methods through these, as an array. The public
 * methods take children as rest arguments, and a list spread back into arguments throws a RangeError
 * once it grows into the hundreds of thousands -- a single tag with that many children in a saved text.
 */
declare const appendChildrenSymbol: unique symbol;

declare const propagateChildrenSymbol: unique symbol;

declare const elementVoidSymbol: unique symbol;

export {};

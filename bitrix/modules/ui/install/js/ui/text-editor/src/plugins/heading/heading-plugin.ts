/* eslint-disable @bitrix24/bitrix24-rules/no-native-dom-methods */

import { Loc, Type } from 'main.core';
import { type BBCodeNode, type BBCodeNodeOptions } from 'ui.bbcode.model';
import { Outline } from 'ui.icon-set.api.core';
import {
	$createParagraphNode,
	$getSelection,
	$hasUpdateTag,
	$isElementNode,
	$isLineBreakNode,
	$isParagraphNode,
	$isRangeSelection,
	$isRootOrShadowRoot,
	$isTextNode,
	COMMAND_PRIORITY_HIGH,
	COMMAND_PRIORITY_LOW,
	createCommand,
	isModifierMatch,
	KEY_DOWN_COMMAND,
	SELECTION_INSERT_CLIPBOARD_NODES_COMMAND,
	type BaseSelection,
	type CaretDirection,
	type ElementNode,
	type KeyboardEventModifierMask,
	type LexicalCommand,
	type LexicalNode,
	type LexicalNodeConfig,
	type PointType,
	type RangeSelection,
} from 'ui.lexical.core';
import { $isListItemNode } from 'ui.lexical.list';
import { $createHeadingNode, $isHeadingNode, HeadingNode, type HeadingTagType } from 'ui.lexical.rich-text';
import { $copyBlockFormatIndent, $isAtEdgeOfElement } from 'ui.lexical.selection';
import { $findMatchingParent } from 'ui.lexical.utils';

import {
	type BBCodeConversion,
	type BBCodeConversionOutput,
	type BBCodeExportConversion,
	type BBCodeExportOutput,
	type BBCodeImportConversion,
} from '../../bbcode';
import { DIALOG_VISIBILITY_COMMAND, HIDE_DIALOG_COMMAND } from '../../commands';
import { SET_TEXT_TAG } from '../../constants';
import { type SchemeNodeValidation, type SchemeValidationOptions } from '../../types/scheme-validation-options';
import { type TextEditorOptions } from '../../types/text-editor-options';

import { BasePlugin } from '../base-plugin';
import { FileNode } from '../file/file/file-node';
import { FilePlugin } from '../file/file-plugin';
import { FileImageNode } from '../file/image/file-image-node';
import { FileVideoNode } from '../file/video/file-video-node';
import { MentionNode } from '../mention/mention-node';

import { $isInsideUnformatted } from '../../helpers/is-unformatted';
import { getKeystrokeCaption, isApplePlatform } from '../../helpers/platform-shortcut';
import { type TextEditor } from '../../text-editor';
import { Button } from '../../toolbar/button';

import { HeadingMenu, type HeadingMenuLevel } from './heading-menu';

export type HeadingLevel = 'h1' | 'h2' | 'h3' | 'h4' | 'h5' | 'h6';

export const FORMAT_HEADING_COMMAND: LexicalCommand<HeadingLevel | 'paragraph'> = createCommand(
	'FORMAT_HEADING_COMMAND',
);
export const TOGGLE_HEADING_COMMAND: LexicalCommand<HeadingLevel> = createCommand('TOGGLE_HEADING_COMMAND');

const HEADING_TAGS: HeadingTagType[] = ['h1', 'h2', 'h3', 'h4', 'h5', 'h6'];
const DEFAULT_MAX_LEVEL = 6;

// the icon set has no sixth level, so there is no heading-6 button
const LEVEL_ICONS: Partial<Record<HeadingLevel, string>> = {
	h1: Outline.HEADLINES_H1,
	h2: Outline.HEADLINES_H2,
	h3: Outline.HEADLINES_H3,
	h4: Outline.HEADLINES_H4,
	h5: Outline.HEADLINES_H5,
};

// the menu takes the level icons of the buttons and the common heading icon where the set has none
function getHeadingMenuIcon(level: HeadingMenuLevel): string
{
	if (level === 'paragraph')
	{
		return Outline.TEXT;
	}

	return LEVEL_ICONS[level] ?? Outline.HEADLINES;
}

// each mask is free on its own platform only: Ctrl+Alt is AltGr on Windows, Option+Shift types characters on Apple
const APPLE_SHORTCUT_MASK: KeyboardEventModifierMask = { ctrlKey: true, altKey: true };
const OTHER_SHORTCUT_MASK: KeyboardEventModifierMask = { altKey: true, shiftKey: true };

/** How the shortcut of a heading level reads on the platform the editor runs on. */
export function getHeadingKeystrokeCaption(level: HeadingLevel): string
{
	const digit = level.slice(1);

	return getKeystrokeCaption({ mac: `⌃⌥${digit}`, other: `Alt+Shift+${digit}` });
}

// one caption for the whole range of levels, the tooltip of the toolbar button
function getLevelsKeystrokeCaption(maxLevel: number): string
{
	const digits = maxLevel === 1 ? '1' : `1–${maxLevel}`;

	return getKeystrokeCaption({ mac: `⌃⌥${digits}`, other: `Alt+Shift+${digits}` });
}

// the physical key: under Alt or Option the layout turns the digit into another character
function getShortcutLevel(event: KeyboardEvent): HeadingLevel | null
{
	const match = /^Digit([1-6])$/.exec(event.code);
	if (match === null)
	{
		return null;
	}

	const mask = isApplePlatform() ? APPLE_SHORTCUT_MASK : OTHER_SHORTCUT_MASK;

	return isModifierMatch(event, mask) ? `h${match[1]}` as HeadingLevel : null;
}

function $isInsideHeading(node: LexicalNode): boolean
{
	return $findMatchingParent(node, $isHeadingNode) !== null;
}

function $unwrap(node: HeadingNode | MentionNode): void
{
	node.getChildren().forEach((child: LexicalNode): void => {
		node.insertBefore(child);
	});

	node.remove();
}

// a block in the sense of $setBlocksType: an element holding inline content, not other blocks
function $isConvertibleBlock(node: LexicalNode | null): node is ElementNode
{
	if (!$isElementNode(node) || node.isInline() || $isRootOrShadowRoot(node) || node.canBeEmpty() === false)
	{
		return false;
	}

	const firstChild = node.getFirstChild();

	return firstChild === null || $isTextNode(firstChild) || $isLineBreakNode(firstChild) || firstChild.isInline();
}

// a block the point merely touches: it sits at the edge of a non-empty block facing away from the rest
// of the selection, and the block holds none of the selected content
function $isMerelyTouched(point: PointType, block: ElementNode | null, edge: CaretDirection): boolean
{
	const node = point.getNode();

	return (
		$isConvertibleBlock(block)
		&& !($isElementNode(node) && node.isEmpty())
		&& $isAtEdgeOfElement(point, block, edge)
	);
}

/**
 * The blocks a heading command changes. They are picked the way $setBlocksType picks them -- the
 * blocks of both ends of the selection and every block inside it -- except a block an end merely
 * touches: a selection made with Shift+Down from the start of a line ends at the start of the next
 * block, one made with Shift+Up begins at the end of the previous one. $setBlocksType leaves out
 * only such a focus, both ends are left out here. An empty paragraph of a selection that holds
 * other blocks is left out as well: it would become an empty heading, and the empty paragraph the
 * editor keeps at the end of the text would make a selection of the whole text never read as one
 * level.
 */
function $getSelectedBlocks(selection: RangeSelection): ElementNode[]
{
	const [start, end] = selection.isBackward()
		? [selection.focus, selection.anchor]
		: [selection.anchor, selection.focus]
	;
	const startBlock = $findMatchingParent(start.getNode(), $isConvertibleBlock);
	const endBlock = $findMatchingParent(end.getNode(), $isConvertibleBlock);
	const isMultiBlock = !Type.isNull(startBlock) && !startBlock.is(endBlock);
	const skipped: Array<ElementNode | null> = isMultiBlock
		? [
			$isMerelyTouched(start, startBlock, 'next') ? startBlock : null,
			$isMerelyTouched(end, endBlock, 'previous') ? endBlock : null,
		]
		: [];

	const blocks: Map<string, ElementNode> = new Map();
	[startBlock, endBlock, ...selection.getNodes()].forEach((node: LexicalNode | null): void => {
		if ($isConvertibleBlock(node) && !skipped.some((block: ElementNode | null) => node.is(block)))
		{
			blocks.set(node.getKey(), node);
		}
	});

	const selected: ElementNode[] = [...blocks.values()];
	const kept: ElementNode[] = selected.filter((block: ElementNode): boolean => {
		return !($isParagraphNode(block) && block.isEmpty());
	});

	return kept.length > 0 ? kept : selected;
}

/**
 * Whether the blocks may become headings. A list item, a code line or a spoiler title may not: the
 * item or the title itself would be replaced, and the list or the spoiler around it would break.
 */
function $canFormatBlocks(blocks: ElementNode[]): boolean
{
	return blocks.length > 0 && blocks.every((block: ElementNode): boolean => {
		return !$isListItemNode(block) && !$isInsideUnformatted(block);
	});
}

/** Whether the blocks of the selection may become headings, see $canFormatBlocks. */
export function $canFormatHeading(selection: BaseSelection | null): boolean
{
	return $isRangeSelection(selection) && $canFormatBlocks($getSelectedBlocks(selection));
}

/**
 * Whether the toolbar offers the levels. An editor that has not been focused yet holds no
 * selection, and a click puts the caret at the start first, as it does for the format buttons.
 */
function $isHeadingAvailable(selection: BaseSelection | null): boolean
{
	return selection === null || $canFormatHeading(selection);
}

function $isSelectionOfLevel(selection: RangeSelection, level: HeadingLevel): boolean
{
	const blocks = $getSelectedBlocks(selection);

	return blocks.length > 0 && blocks.every((block: ElementNode): boolean => {
		return $isHeadingNode(block) && block.getTag() === level;
	});
}

/**
 * The level all blocks of the selection share: a heading level or 'paragraph'. A mix of levels or
 * a block of another kind answers null.
 */
export function $getSelectionHeadingLevel(selection: BaseSelection | null): HeadingMenuLevel | null
{
	if (!$isRangeSelection(selection))
	{
		return null;
	}

	const levels = new Set<HeadingMenuLevel | null>();
	$getSelectedBlocks(selection).forEach((block: ElementNode): void => {
		if ($isHeadingNode(block))
		{
			levels.add(block.getTag());
		}
		else if ($isParagraphNode(block))
		{
			levels.add('paragraph');
		}
		else
		{
			levels.add(null);
		}
	});

	return levels.size === 1 ? [...levels][0] : null;
}

// the line of the block the point is on: the number of line breaks before it
function $getLineOfPoint(block: ElementNode, point: PointType): number
{
	const children = block.getChildren();
	const node = point.getNode();
	const child = node.is(block)
		? null
		: $findMatchingParent(node, (parent: LexicalNode): boolean => block.is(parent.getParent()));
	const before = child === null ? children.slice(0, point.offset) : children.slice(0, child.getIndexWithinParent());

	return before.filter((sibling: LexicalNode): boolean => $isLineBreakNode(sibling)).length;
}

// whether the point sits where a line of the block begins (edge 'previous') or ends (edge 'next')
function $isAtEdgeOfLine(block: ElementNode, point: PointType, edge: CaretDirection): boolean
{
	const node = point.getNode();
	if (node.is(block))
	{
		const neighbour = block.getChildAtIndex(edge === 'previous' ? point.offset - 1 : point.offset);

		return neighbour === null || $isLineBreakNode(neighbour);
	}

	let current: LexicalNode = node;
	if ($isTextNode(node) && point.offset !== (edge === 'previous' ? 0 : node.getTextContentSize()))
	{
		return false;
	}

	while (!block.is(current.getParent()))
	{
		const sibling = edge === 'previous' ? current.getPreviousSibling() : current.getNextSibling();
		if (sibling !== null)
		{
			return false;
		}

		current = current.getParentOrThrow();
	}

	const sibling = edge === 'previous' ? current.getPreviousSibling() : current.getNextSibling();

	return sibling === null || $isLineBreakNode(sibling);
}

/**
 * Enter adds a line to the paragraph rather than a paragraph in the line break and mixed modes, so
 * a paragraph may hold what the user sees as several paragraphs. The lines the selection reaches
 * stay in the block, the lines before and after them move out into paragraphs of their own. An end
 * that merely touches a line, as Shift+Down from the start of a line leaves it, does not reach it.
 */
function $detachSelectedLines(block: ElementNode, selection: RangeSelection): void
{
	const children = block.getChildren();
	const breaks = children.filter((child: LexicalNode): boolean => $isLineBreakNode(child));
	if (breaks.length === 0)
	{
		return;
	}

	const [start, end] = selection.isBackward()
		? [selection.focus, selection.anchor]
		: [selection.anchor, selection.focus]
	;
	const startsHere = $findMatchingParent(start.getNode(), $isConvertibleBlock)?.is(block) === true;
	const endsHere = $findMatchingParent(end.getNode(), $isConvertibleBlock)?.is(block) === true;
	let firstLine = startsHere ? $getLineOfPoint(block, start) : 0;
	let lastLine = endsHere ? $getLineOfPoint(block, end) : breaks.length;
	if (!selection.isCollapsed())
	{
		if (endsHere && lastLine > firstLine && $isAtEdgeOfLine(block, end, 'previous'))
		{
			lastLine--;
		}

		if (startsHere && firstLine < lastLine && $isAtEdgeOfLine(block, start, 'next'))
		{
			firstLine++;
		}
	}

	// element points on the block count its children, which are about to move
	const points = [selection.anchor, selection.focus].filter((point: PointType) => point.getNode().is(block));
	const offsets = points.map((point: PointType): number => point.offset);
	const removedBefore = firstLine > 0 ? breaks[firstLine - 1].getIndexWithinParent() + 1 : 0;

	if (lastLine < breaks.length)
	{
		const tail = $createParagraphNode();
		$copyBlockFormatIndent(block, tail);
		tail.append(...children.slice(breaks[lastLine].getIndexWithinParent() + 1));
		breaks[lastLine].remove();
		block.insertAfter(tail);
	}

	if (firstLine > 0)
	{
		const head = $createParagraphNode();
		$copyBlockFormatIndent(block, head);
		head.append(...children.slice(0, removedBefore - 1));
		breaks[firstLine - 1].remove();
		block.insertBefore(head);
	}

	points.forEach((point: PointType, index: number): void => {
		const offset = Math.min(Math.max(offsets[index] - removedBefore, 0), block.getChildrenSize());
		point.set(block.getKey(), offset, 'element');
	});
}

// the blocks are converted one by one rather than by $setBlocksType, so that exactly the blocks
// the checks above have looked at change
function $formatHeading(level: HeadingLevel | 'paragraph'): boolean
{
	const selection = $getSelection();
	if (!$isRangeSelection(selection))
	{
		return false;
	}

	const blocks = $getSelectedBlocks(selection);
	if (!$canFormatBlocks(blocks))
	{
		return false;
	}

	blocks.forEach((block: ElementNode): void => {
		// a heading keeps its lines: they were made with Shift+Enter, on purpose
		if ($isParagraphNode(block) && level !== 'paragraph')
		{
			$detachSelectedLines(block, selection);
		}

		const element = level === 'paragraph' ? $createParagraphNode() : $createHeadingNode(level);
		$copyBlockFormatIndent(block, element);
		block.replace(element, true);
	});

	return true;
}

function readMaxLevel(editor: TextEditor): number
{
	const maxLevel: unknown = editor.getOption('heading.maxLevel', DEFAULT_MAX_LEVEL);
	if (Number.isInteger(maxLevel) && (maxLevel as number) >= 1 && (maxLevel as number) <= DEFAULT_MAX_LEVEL)
	{
		return maxLevel as number;
	}

	// eslint-disable-next-line no-console
	console.warn(
		`TextEditor: heading.maxLevel must be an integer from 1 to ${DEFAULT_MAX_LEVEL}, `
		+ `got "${String(maxLevel)}". Falling back to ${DEFAULT_MAX_LEVEL}.`,
	);

	return DEFAULT_MAX_LEVEL;
}

export class HeadingPlugin extends BasePlugin
{
	#maxLevel: number;
	// one per toolbar that shows the heading button
	#menus: Set<HeadingMenu> = new Set();

	constructor(editor: TextEditor)
	{
		super(editor);

		this.#maxLevel = readMaxLevel(editor);
		this.#registerTransforms();
		this.#registerCommands();
		this.#registerComponents();
	}

	static getName(): string
	{
		return 'Heading';
	}

	static getDefaultOptions(): TextEditorOptions
	{
		return { heading: { maxLevel: DEFAULT_MAX_LEVEL } } as TextEditorOptions;
	}

	static getNodes(editor: TextEditor): Array<LexicalNodeConfig>
	{
		return [HeadingNode];
	}

	/** The levels the editor may create; loaded content keeps any level. */
	getLevels(): HeadingLevel[]
	{
		return HEADING_TAGS.slice(0, this.#maxLevel);
	}

	#isAllowedLevel(level: HeadingLevel | 'paragraph'): boolean
	{
		return level === 'paragraph' || this.getLevels().includes(level);
	}

	// the level a heading that comes into the text takes: its own, or the deepest one the editor creates
	#bringDown(tag: HeadingTagType): HeadingTagType
	{
		return this.getLevels().includes(tag) ? tag : HEADING_TAGS[this.#maxLevel - 1];
	}

	#bringDownLevels(node: LexicalNode): void
	{
		if ($isHeadingNode(node))
		{
			const tag = this.#bringDown(node.getTag());
			if (tag !== node.getTag())
			{
				node.setTag(tag);
			}
		}

		if ($isElementNode(node))
		{
			node.getChildren().forEach((child: LexicalNode): void => this.#bringDownLevels(child));
		}
	}

	importBBCode(): BBCodeImportConversion
	{
		const conversions: BBCodeImportConversion = {};
		HEADING_TAGS.forEach((tag: HeadingTagType): void => {
			conversions[tag] = (): BBCodeConversion => ({
				conversion: (node: BBCodeNode): BBCodeConversionOutput | null => {
					// a loaded text keeps its levels, an inserted one -- a quote, a markdown paste -- does not
					return { node: $createHeadingNode($hasUpdateTag(SET_TEXT_TAG) ? tag : this.#bringDown(tag)) };
				},
				priority: 0,
			});
		});

		return conversions;
	}

	exportBBCode(): BBCodeExportConversion
	{
		return {
			heading: (lexicalNode: LexicalNode): BBCodeExportOutput => {
				const scheme = this.getEditor().getBBCodeScheme();

				return {
					node: scheme.createElement({ name: (lexicalNode as HeadingNode).getTag() } as BBCodeNodeOptions),
				};
			},
		};
	}

	validateScheme(): SchemeValidationOptions | null
	{
		const nodes: SchemeNodeValidation[] = [
			{
				// a heading that got into a paragraph, as a CoPilot html answer added below the caret
				// does, is moved out next to it; in a list item the heading transform unwraps it instead
				nodeClass: HeadingNode,
				validate: (node: LexicalNode): boolean => $isListItemNode(node.getParent()),
			},
		];
		if (this.getLexicalEditor().hasNode(MentionNode))
		{
			nodes.push({
				nodeClass: MentionNode,
				validate: (node: LexicalNode): boolean => {
					if (!$isInsideHeading(node))
					{
						return false;
					}

					// a mention is not allowed in a heading, but its text is
					$unwrap(node as MentionNode);

					return true;
				},
			});
		}

		// the file plugin maps its nodes to a bbcode tag only while enabled, and the scheme
		// validation refuses a declared node without a tag
		if (this.getLexicalEditor().hasNode(FileNode) && this.getEditor().getPlugin(FilePlugin)?.isEnabled())
		{
			[FileNode, FileImageNode, FileVideoNode].forEach((nodeClass): void => {
				nodes.push({
					nodeClass,
					// a heading unwraps the void file tag into nothing on export, so the scheme moves
					// the file out next to the heading; elsewhere the file stays as it was
					validate: (node: LexicalNode): boolean => !$isInsideHeading(node),
				});
			});
		}

		return {
			nodes,
			// all levels share one scheme entry, so any of them answers parent-child questions
			bbcodeMap: {
				heading: 'h1',
			},
		};
	}

	#registerComponents(): void
	{
		this.getEditor()
			.getComponentRegistry()
			.register('heading', (): Button => {
				const button = new Button();
				button.setIcon(Outline.HEADLINES);
				button.setTooltip(
					Loc.getMessage('TEXT_EDITOR_BTN_HEADING', {
						'#keystroke#': getLevelsKeystrokeCaption(this.#maxLevel),
					}) as string | null,
				);
				button.setBlockType('heading');
				button.setHasPopup('menu');
				button.setExpanded(false);

				const menu = new HeadingMenu({
					editor: this.getEditor(),
					button,
					levels: this.getLevels(),
					$describeSelection: (selection: BaseSelection | null) => ({
						level: $getSelectionHeadingLevel(selection),
						disabled: !$isHeadingAvailable(selection),
					}),
					getIcon: getHeadingMenuIcon,
					format: (level: HeadingMenuLevel): void => {
						if (level === 'paragraph')
						{
							this.getEditor().dispatchCommand(FORMAT_HEADING_COMMAND, level);
						}
						else
						{
							this.getEditor().dispatchCommand(TOGGLE_HEADING_COMMAND, level);
						}
					},
				});
				this.#menus.add(menu);
				this.cleanUpRegister((): void => {
					this.#menus.delete(menu);
					menu.destroy();
				});
				button.subscribe('onClick', (): void => {
					menu.toggle();
				});

				return button;
			});

		// a level the editor does not create has no button: the toolbar warns about its item and skips it
		this.getLevels().forEach((level: HeadingLevel): void => {
			const icon: string | undefined = LEVEL_ICONS[level];
			if (icon === undefined)
			{
				return;
			}

			this.getEditor()
				.getComponentRegistry()
				.register(`heading-${level.slice(1)}`, (): Button => this.#createLevelButton(level, icon));
		});
	}

	// toggles the level like the shortcut: a click on the own level returns plain text
	#createLevelButton(level: HeadingLevel, icon: string): Button
	{
		const button = new Button();
		button.setIcon(icon);
		button.setTooltip(
			Loc.getMessage('TEXT_EDITOR_BTN_HEADING_LEVEL', {
				'#level#': level.slice(1),
				'#keystroke#': getHeadingKeystrokeCaption(level),
			}) as string | null,
		);
		button.setBlockType(level);
		button.setDisableCallback((): boolean => {
			return !this.getLexicalEditor().isEditable() || !$isHeadingAvailable($getSelection());
		});
		// like the format buttons: the focus puts the caret at the start of an editor without one
		button.subscribe('onClick', (): void => {
			this.getEditor().focus();
			this.getEditor().update((): void => {
				this.getEditor().dispatchCommand(TOGGLE_HEADING_COMMAND, level);
			});
		});

		return button;
	}

	#registerTransforms(): void
	{
		this.cleanUpRegister(
			this.getEditor().registerNodeTransform(HeadingNode, (heading: HeadingNode): void => {
				if ($isListItemNode(heading.getParent()))
				{
					// a list item holds no blocks, so the heading leaves its content to the item
					$unwrap(heading);

					return;
				}

				// BBCode stores neither alignment nor indent of a heading
				if (heading.getFormatType() !== '')
				{
					heading.setFormat('');
				}

				if (heading.getIndent() !== 0)
				{
					heading.setIndent(0);
				}
			}),
		);
	}

	#registerCommands(): void
	{
		this.cleanUpRegister(
			// the menu is a popup of the editor like its dialogs: it closes with them, for one when the
			// editor turns read-only, and reports itself to the floating toolbar
			this.getEditor().registerCommand(
				HIDE_DIALOG_COMMAND,
				(payload): boolean => {
					const keepPending = payload?.context === 'resize';
					this.#menus.forEach((menu: HeadingMenu): void => menu.close(keepPending));

					return false;
				},
				COMMAND_PRIORITY_LOW,
			),
			// a paste and a drop insert what they bring through here, before it gets into the text; a
			// heading the paste splits takes the level of its loaded part, being made later, by the insertion
			this.getEditor().registerCommand(
				SELECTION_INSERT_CLIPBOARD_NODES_COMMAND,
				({ nodes }): boolean => {
					nodes.forEach((node: LexicalNode): void => this.#bringDownLevels(node));

					return false;
				},
				COMMAND_PRIORITY_HIGH,
			),
			this.getEditor().registerCommand(
				DIALOG_VISIBILITY_COMMAND,
				(): boolean => [...this.#menus].some((menu: HeadingMenu): boolean => menu.isShown()),
				COMMAND_PRIORITY_LOW,
			),
			this.getEditor().registerCommand(
				FORMAT_HEADING_COMMAND,
				(level: HeadingLevel | 'paragraph'): boolean => {
					return this.#isAllowedLevel(level) && $formatHeading(level);
				},
				COMMAND_PRIORITY_LOW,
			),
			this.getEditor().registerCommand(
				TOGGLE_HEADING_COMMAND,
				(level: HeadingLevel): boolean => {
					const selection = $getSelection();
					if (!this.#isAllowedLevel(level) || !$isRangeSelection(selection))
					{
						return false;
					}

					// $formatHeading refuses the blocks a heading may not replace
					return $formatHeading($isSelectionOfLevel(selection, level) ? 'paragraph' : level);
				},
				COMMAND_PRIORITY_LOW,
			),
			this.getEditor().registerCommand(
				KEY_DOWN_COMMAND,
				(event: KeyboardEvent): boolean => {
					const level = getShortcutLevel(event);
					if (
						level === null
						|| !this.#isAllowedLevel(level)
						|| !this.getLexicalEditor().isEditable()
						|| !$canFormatHeading($getSelection())
					)
					{
						return false;
					}

					event.preventDefault();

					return this.getEditor().dispatchCommand(TOGGLE_HEADING_COMMAND, level);
				},
				COMMAND_PRIORITY_LOW,
			),
		);
	}
}

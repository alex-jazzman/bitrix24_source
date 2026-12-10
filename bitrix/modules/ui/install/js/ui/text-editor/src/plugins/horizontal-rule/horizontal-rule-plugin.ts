import { Loc } from 'main.core';
import { type BBCodeNodeOptions } from 'ui.bbcode.model';
import { Outline } from 'ui.icon-set.api.core';
import {
	$caretFromPoint,
	$getSelection,
	$insertNodeToNearestRootAtCaret,
	$isRangeSelection,
	createCommand,
	COMMAND_PRIORITY_LOW,
	type LexicalCommand,
	type LexicalNode,
	type LexicalNodeConfig,
} from 'ui.lexical.core';
import {
	$getNearestBlockElementAncestorOrThrow,
	$insertNodeToNearestRoot,
	$isAtStartOfNode,
} from 'ui.lexical.utils';

import {
	type BBCodeConversion,
	type BBCodeConversionOutput,
	type BBCodeExportConversion,
	type BBCodeExportOutput,
	type BBCodeImportConversion,
} from '../../bbcode';
import { $isInsideUnformatted } from '../../helpers/is-unformatted';
import { type TextEditor } from '../../text-editor';
import { Button } from '../../toolbar/button';
import { type SchemeValidationOptions } from '../../types/scheme-validation-options';
import { BasePlugin } from '../base-plugin';
import { $createHorizontalRuleNode, HorizontalRuleNode } from './horizontal-rule-node';

import './horizontal-rule-plugin.css';

export const INSERT_HORIZONTAL_RULE_COMMAND: LexicalCommand<void> = createCommand('INSERT_HORIZONTAL_RULE_COMMAND');

export class HorizontalRulePlugin extends BasePlugin
{
	constructor(editor: TextEditor)
	{
		super(editor);

		this.cleanUpRegister(editor.registerCommand(
			INSERT_HORIZONTAL_RULE_COMMAND,
			() => {
				const selection = $getSelection();
				if (!$isRangeSelection(selection))
				{
					$insertNodeToNearestRoot($createHorizontalRuleNode());

					return true;
				}

				if (
					$isInsideUnformatted(selection.anchor.getNode())
					|| $isInsideUnformatted(selection.focus.getNode())
				)
				{
					return false;
				}

				// $insertNodeToNearestRoot inserts at the focus and splits every ancestor at its leading edge
				// too, and a list item left behind empty stays as an empty marker; here the rule goes before them
				const block = $getNearestBlockElementAncestorOrThrow(selection.focus.getNode());
				if ($isAtStartOfNode(selection.focus, block))
				{
					$insertNodeToNearestRootAtCaret(
						$createHorizontalRuleNode(),
						$caretFromPoint(selection.focus, 'next'),
						{ $shouldSplit: (): boolean => false },
					);
				}
				else
				{
					$insertNodeToNearestRoot($createHorizontalRuleNode());
				}

				return true;
			},
			COMMAND_PRIORITY_LOW,
		));

		this.#registerComponents();
	}

	static getName(): string
	{
		return 'HorizontalRule';
	}

	static getNodes(editor: TextEditor): Array<LexicalNodeConfig>
	{
		return [HorizontalRuleNode];
	}

	#registerComponents(): void
	{
		this.getEditor()
			.getComponentRegistry()
			.register('horizontalRule', (): Button => {
				const button: Button = new Button();
				button.setIcon(Outline.MINUS_M);
				button.setTooltip(Loc.getMessage('TEXT_EDITOR_BTN_HORIZONTAL_RULE') as string | null);
				button.disableInsideUnformatted();
				button.subscribe('onClick', (): void => {
					this.getEditor().focus();
					this.getEditor().update((): void => {
						this.getEditor().dispatchCommand(INSERT_HORIZONTAL_RULE_COMMAND);
					});
				});

				return button;
			});
	}

	importBBCode(): BBCodeImportConversion
	{
		return {
			hr: (): BBCodeConversion => ({
				conversion: (): BBCodeConversionOutput => ({ node: $createHorizontalRuleNode() }),
				priority: 0,
			}),
		};
	}

	exportBBCode(): BBCodeExportConversion
	{
		return {
			'horizontal-rule': (lexicalNode: LexicalNode): BBCodeExportOutput => ({
				node: this.getEditor().getBBCodeScheme().createElement({ name: 'hr' } as BBCodeNodeOptions),
			}),
		};
	}

	validateScheme(): SchemeValidationOptions
	{
		return {
			nodes: [{ nodeClass: HorizontalRuleNode }],
			bbcodeMap: { 'horizontal-rule': 'hr' },
		};
	}
}

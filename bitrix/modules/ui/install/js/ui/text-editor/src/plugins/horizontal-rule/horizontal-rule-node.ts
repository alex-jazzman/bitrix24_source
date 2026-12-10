import { Tag } from 'main.core';

import {
	DecoratorNode,
	$applyNodeReplacement,
	type DOMConversionMap,
	type DOMConversionOutput,
	type EditorConfig,
	type LexicalNode,
} from 'ui.lexical.core';

import { DecoratorComponent } from '../../decorator-component';
import { type DecoratorOptions } from '../../types/decorator-options';

export class HorizontalRuleNode extends DecoratorNode<DecoratorOptions>
{
	static useDecoratorComponent = true;

	$config()
	{
		return this.config('horizontal-rule', { extends: DecoratorNode });
	}

	createDOM(config: EditorConfig): HTMLElement
	{
		return Tag.render`<hr class="ui-typography-hr">`;
	}

	updateDOM(): boolean
	{
		return false;
	}

	// the base component selects the rule on click and removes it on Delete and Backspace
	decorate(): DecoratorOptions
	{
		return { componentClass: DecoratorComponent, options: {} };
	}

	static importDOM(): DOMConversionMap
	{
		return {
			hr: () => ({
				conversion: (): DOMConversionOutput => ({ node: $createHorizontalRuleNode() }),
				priority: 0,
			}),
		};
	}

	getTextContent(): string
	{
		return '';
	}

	isInline(): false
	{
		return false;
	}
}

export function $createHorizontalRuleNode(): HorizontalRuleNode
{
	return $applyNodeReplacement(new HorizontalRuleNode());
}

export function $isHorizontalRuleNode(node: LexicalNode | null | undefined): node is HorizontalRuleNode
{
	return node instanceof HorizontalRuleNode;
}

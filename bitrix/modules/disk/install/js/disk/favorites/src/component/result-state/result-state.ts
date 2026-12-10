import { Loc, Tag, Text } from 'main.core';
import 'ui.buttons';
import 'ui.design-tokens';

function phrase(code: string): string
{
	return Text.encode(Loc.getMessage(code) ?? '');
}

// The states have no stylesheet of their own: the few rules they need stay with the markup, on design tokens.
const BLOCK_STYLE = 'display: flex; flex-direction: column; align-items: center; gap: var(--ui-space-stack-xs);'
	+ ' padding: var(--ui-space-inset-3xl) var(--ui-space-inset-md); text-align: center;';
const TITLE_STYLE = 'color: var(--ui-color-base-1); font-size: var(--ui-font-size-xl);'
	+ ' font-weight: var(--ui-font-weight-semi-bold); line-height: var(--ui-font-line-height-md);';
const TEXT_STYLE = 'color: var(--ui-color-base-3); font-size: var(--ui-font-size-md);'
	+ ' line-height: var(--ui-font-line-height-lg);';

/**
 * The states of the list of the favorites without rows: nothing is marked yet, or the list failed to load.
 * They differ in text and in role, so neither a person nor a screen reader takes a failure for an empty list.
 */
export class ResultState
{
	static empty(): HTMLElement
	{
		return Tag.render`
			<div class="disk-favorites-result-state" data-testid="disk-favorites-empty" role="status" style="${BLOCK_STYLE}">
				<div class="disk-favorites-result-state__title" style="${TITLE_STYLE}">
					${phrase('DISK_FAVORITES_EMPTY_TITLE')}
				</div>
				<div class="disk-favorites-result-state__text" style="${TEXT_STYLE}">
					${phrase('DISK_FAVORITES_EMPTY_TEXT')}
				</div>
			</div>
		`;
	}

	static error(onRetry: () => void): HTMLElement
	{
		return Tag.render`
			<div class="disk-favorites-result-state" data-testid="disk-favorites-error" role="alert" style="${BLOCK_STYLE}">
				<div class="disk-favorites-result-state__text" style="${TEXT_STYLE}">
					${phrase('DISK_FAVORITES_ERROR_TEXT')}
				</div>
				<button
					type="button"
					class="ui-btn ui-btn-light-border ui-btn-sm disk-favorites-result-state__retry"
					data-testid="disk-favorites-error-retry"
					onclick="${(): void => onRetry()}"
				>${phrase('DISK_FAVORITES_ERROR_RETRY')}</button>
			</div>
		`;
	}
}

import { Dom, Event, Tag } from 'main.core';
import {
	closeSearchPanel,
	findNext,
	findPrevious,
	getSearchQuery,
	replaceAll,
	replaceNext,
	SearchQuery,
	selectMatches,
	setSearchQuery,
} from '@codemirror/search';
import { type Extension } from '@codemirror/state';
import { EditorView, type Panel, runScopeHandlers, type ViewUpdate } from '@codemirror/view';
import { AirButtonStyle, Button, type ButtonIconValue, ButtonSize } from 'ui.buttons';
import { Outline } from 'ui.icon-set.api.core';
import { Checkbox, CheckboxSize } from 'ui.system.checkbox';
import { Input, InputDesign, InputSize } from 'ui.system.input';

type SearchFields = {
	search: HTMLInputElement,
	replace: HTMLInputElement,
	caseSensitive: HTMLInputElement,
	regexp: HTMLInputElement,
	wholeWord: HTMLInputElement,
};

/**
 * The search panel of CodeMirror built of the design system of the portal. The names of the fields and
 * buttons repeat the built-in panel: keyboard handling and tests rely on them.
 */
export function createSearchPanel(view: EditorView): Panel
{
	let query: SearchQuery = getSearchQuery(view.state);
	const phrase = (text: string): string => view.state.phrase(text);

	const searchInput = renderField(phrase('Find'), 'search', query.search);
	const replaceInput = renderField(phrase('Replace'), 'replace', query.replace);
	const caseSensitive = renderCheckbox(phrase('match case'), 'case', query.caseSensitive);
	const regexp = renderCheckbox(phrase('regexp'), 're', query.regexp);
	const wholeWord = renderCheckbox(phrase('by word'), 'word', query.wholeWord);

	const fields: SearchFields = {
		search: searchInput.field,
		replace: replaceInput.field,
		caseSensitive: caseSensitive.field,
		regexp: regexp.field,
		wholeWord: wholeWord.field,
	};
	Dom.attr(fields.search, 'main-field', 'true');

	const commit = (): void => {
		const next = new SearchQuery({
			search: fields.search.value,
			caseSensitive: fields.caseSensitive.checked,
			regexp: fields.regexp.checked,
			wholeWord: fields.wholeWord.checked,
			replace: fields.replace.value,
		});
		if (!next.eq(query))
		{
			query = next;
			view.dispatch({ effects: setSearchQuery.of(next) });
		}
	};

	const replaceRow: HTMLElement | null = view.state.readOnly ? null : Tag.render`
		<div class="disk-md-editor-search__row">
			${replaceInput.root}
			${renderButton(phrase('replace'), 'replace', () => replaceNext(view))}
			${renderButton(phrase('replace all'), 'replaceAll', () => replaceAll(view))}
		</div>
	`;

	const dom: HTMLElement = Tag.render`
		<div class="cm-search disk-md-editor-search">
			<div class="disk-md-editor-search__rows">
				<div class="disk-md-editor-search__row">
					${searchInput.root}
					${renderButton(phrase('next'), 'next', () => findNext(view))}
					${renderButton(phrase('previous'), 'prev', () => findPrevious(view))}
					${renderButton(phrase('all'), 'select', () => selectMatches(view))}
					<div class="disk-md-editor-search__options">
						${caseSensitive.root}${regexp.root}${wholeWord.root}
					</div>
				</div>
				${replaceRow}
			</div>
			${renderCloseButton(phrase('close'), () => closeSearchPanel(view))}
		</div>
	`;

	Event.bind(dom, 'input', commit);
	Event.bind(dom, 'change', commit);
	Event.bind(dom, 'keyup', commit);
	Event.bind(dom, 'keydown', (event: KeyboardEvent): void => {
		handleKeydown(view, event, fields, commit);
	});

	return {
		dom,
		top: true,
		mount(): void
		{
			fields.search.select();
		},
		update(update: ViewUpdate): void
		{
			for (const transaction of update.transactions)
			{
				for (const effect of transaction.effects)
				{
					if (effect.is(setSearchQuery) && !effect.value.eq(query))
					{
						query = effect.value;
						fields.search.value = query.search;
						fields.replace.value = query.replace;
						fields.caseSensitive.checked = query.caseSensitive;
						fields.regexp.checked = query.regexp;
						fields.wholeWord.checked = query.wholeWord;
					}
				}
			}
		},
	};
}

function handleKeydown(view: EditorView, event: KeyboardEvent, fields: SearchFields, commit: () => void): void
{
	if (runScopeHandlers(view, event, 'search-panel'))
	{
		event.preventDefault();

		return;
	}

	if (event.key !== 'Enter')
	{
		return;
	}

	if (event.target === fields.search)
	{
		event.preventDefault();
		commit();
		(event.shiftKey ? findPrevious : findNext)(view);
	}
	else if (event.target === fields.replace)
	{
		event.preventDefault();
		commit();
		replaceNext(view);
	}
}

function renderField(placeholder: string, name: string, value: string): { root: HTMLElement, field: HTMLInputElement }
{
	const root = new Input({
		value,
		placeholder,
		ariaLabel: placeholder,
		size: InputSize.Sm,
		design: InputDesign.Grey,
	}).render();
	Dom.addClass(root, 'disk-md-editor-search__field');
	const field = root.querySelector('input') as HTMLInputElement;
	Dom.attr(field, 'name', name);

	return { root, field };
}

function renderCheckbox(text: string, name: string, checked: boolean): { root: HTMLElement, field: HTMLInputElement }
{
	const box = new Checkbox({ checked, size: CheckboxSize.Sm, attributes: { name } }).render();
	const field = box.querySelector('input') as HTMLInputElement;
	const caption: HTMLElement = Tag.render`<span class="disk-md-editor-search__option-text"></span>`;
	caption.textContent = text;
	const root: HTMLElement = Tag.render`<span class="disk-md-editor-search__option">${box}${caption}</span>`;
	Event.bind(caption, 'click', (): void => {
		field.click();
	});

	return { root, field };
}

function renderButton(text: string, name: string, onClick: () => void): HTMLElement
{
	const button = new Button({
		useAirDesign: true,
		style: AirButtonStyle.OUTLINE,
		size: ButtonSize.SMALL,
		collapsedIcon: '',
		text,
	}).render();
	Dom.attr(button, { name, type: 'button' });
	Event.bind(button, 'click', onClick);

	return button;
}

function renderCloseButton(label: string, onClick: () => void): HTMLElement
{
	const button = new Button({
		useAirDesign: true,
		style: AirButtonStyle.PLAIN_NO_ACCENT,
		size: ButtonSize.SMALL,
		icon: Outline.CROSS_L,
		// not a ButtonIconValue: only the collapsed-icon classes are wanted, the cross is drawn by `icon`
		collapsedIcon: Outline.CROSS_L as unknown as ButtonIconValue,
	}).render();
	// an icon-only button: the empty text box would show as a square next to the icon
	Dom.remove(button.querySelector('.ui-btn-text'));
	Event.bind(button, 'click', onClick);
	Dom.attr(button, { type: 'button', 'aria-label': label, title: label });
	Dom.addClass(button, 'disk-md-editor-search__close');

	return button;
}

export const searchPanelTheme: Extension = EditorView.baseTheme({
	// overrides the margins and the sizes the built-in panel gives to its inputs, buttons and labels
	'.cm-panel.cm-search.disk-md-editor-search': {
		display: 'flex',
		alignItems: 'flex-start',
		gap: 'var(--ui-space-inline-sm)',
		padding: 'var(--ui-space-inset-xs) var(--ui-space-inset-sm)',
		'& input, & button, & label': {
			margin: 0,
		},
		'& label': {
			fontSize: 'inherit',
		},
		fontFamily: 'var(--ui-font-family-primary, var(--ui-font-family-system))',
	},
	'.disk-md-editor-search__rows': {
		display: 'flex',
		flex: '1',
		flexDirection: 'column',
		gap: 'var(--ui-space-stack-xs)',
		minWidth: '0',
	},
	'.disk-md-editor-search__row': {
		display: 'flex',
		flexWrap: 'wrap',
		alignItems: 'center',
		gap: 'var(--ui-space-inline-2xs)',
	},
	'.disk-md-editor-search__field': {
		width: '240px',
		maxWidth: '100%',
	},
	// the field has no label: its empty box with a bottom margin would push the field down
	'.disk-md-editor-search__field .ui-system-input-label': {
		display: 'none',
	},
	'.disk-md-editor-search__options': {
		display: 'flex',
		flexWrap: 'wrap',
		alignItems: 'center',
		gap: 'var(--ui-space-inline-md)',
		marginLeft: 'var(--ui-space-inline-sm)',
	},
	'.disk-md-editor-search__option': {
		display: 'inline-flex',
		alignItems: 'center',
		gap: 'var(--ui-space-inline-2xs)',
		fontSize: 'var(--ui-font-size-sm)',
		cursor: 'pointer',
		userSelect: 'none',
	},
	'.disk-md-editor-search__close': {
		marginLeft: 'auto',
	},
});

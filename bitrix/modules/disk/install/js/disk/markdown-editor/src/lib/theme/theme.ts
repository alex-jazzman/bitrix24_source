import { HighlightStyle, syntaxHighlighting } from '@codemirror/language';
import { EditorView } from '@codemirror/view';
import { type Extension } from '@codemirror/state';
import { tags } from '@lezer/highlight';

export type EditorThemeName = 'light' | 'dark';

const MONOSPACE_FONT = 'var(--ui-font-family-system-mono, monospace)';

const highlightStyle = HighlightStyle.define([
	{
		tag: [tags.heading, tags.heading1, tags.heading2, tags.heading3, tags.heading4, tags.heading5, tags.heading6],
		fontWeight: 'bold',
		color: 'var(--ui-color-accent-light-blue)',
	},
	{ tag: tags.strong, fontWeight: 'bold' },
	{ tag: tags.emphasis, fontStyle: 'italic' },
	{ tag: tags.strikethrough, textDecoration: 'line-through' },
	{ tag: [tags.link, tags.url], color: 'var(--ui-color-link-primary-base)', textDecoration: 'underline' },
	{ tag: tags.list, color: 'var(--ui-color-accent-purple)' },
	{ tag: tags.quote, color: 'var(--ui-color-text-secondary)' },
	{ tag: tags.monospace, color: 'var(--ui-color-accent-brown)', fontFamily: MONOSPACE_FONT },
	{ tag: [tags.processingInstruction, tags.contentSeparator], color: 'var(--ui-color-base-50)' },
	{ tag: [tags.tagName, tags.angleBracket], color: 'var(--ui-color-accent-turquoise)' },
	{ tag: tags.attributeName, color: 'var(--ui-color-accent-aqua)' },
	{ tag: [tags.attributeValue, tags.string, tags.special(tags.string)], color: 'var(--ui-color-accent-green)' },
	{ tag: [tags.keyword, tags.operatorKeyword, tags.modifier], color: 'var(--ui-color-accent-pink)' },
	{ tag: [tags.number, tags.bool, tags.null, tags.atom], color: 'var(--ui-color-accent-yellow)' },
	{ tag: [tags.comment, tags.blockComment, tags.lineComment], color: 'var(--ui-color-base-50)', fontStyle: 'italic' },
	{ tag: [tags.propertyName, tags.definition(tags.variableName)], color: 'var(--ui-color-accent-light-blue)' },
	{ tag: [tags.function(tags.variableName), tags.className], color: 'var(--ui-color-accent-aqua)' },
	{ tag: tags.invalid, color: 'var(--ui-color-text-alert)' },
]);

type Palette = {
	text: string,
	textSecondary: string,
	muted: string,
	background: string,
	backgroundSecondary: string,
	backgroundTertiary: string,
	divider: string,
	selection: string,
	searchMatch: string,
	searchMatchSelected: string,
};

const LightPalette: Palette = Object.freeze({
	text: 'var(--ui-color-text-primary)',
	textSecondary: 'var(--ui-color-text-secondary)',
	muted: 'var(--ui-color-base-50)',
	background: 'var(--ui-color-background-primary)',
	backgroundSecondary: 'var(--ui-color-background-secondary)',
	backgroundTertiary: 'var(--ui-color-background-tertiary)',
	divider: 'var(--ui-color-base-10)',
	selection: 'var(--ui-color-background-info)',
	searchMatch: 'var(--ui-color-background-warning)',
	searchMatchSelected: 'var(--ui-color-background-note)',
});

/*
 * The tokens of ui.design-tokens have no dark values, and the shell of the page stays light: the dark
 * editor takes the dark content context of the design tokens, with its values as the fallback.
 */
const DarkContextClass = '--ui-context-content-dark';

const DarkPalette: Palette = Object.freeze({
	text: 'var(--ui-color-base-1, #f8f8f8)',
	textSecondary: 'var(--ui-color-base-3, #a7a9ab)',
	muted: 'var(--ui-color-base-4, #828385)',
	background: 'var(--ui-color-bg-content-primary, #262626)',
	backgroundSecondary: 'var(--ui-color-bg-content-secondary, #1f1f1f)',
	backgroundTertiary: 'var(--ui-color-bg-content-tertiary, #171717)',
	divider: 'var(--ui-color-divider-accent, #383838)',
	selection: 'rgba(94, 174, 255, 0.35)',
	searchMatch: 'rgba(255, 196, 0, 0.35)',
	searchMatchSelected: 'rgba(255, 145, 0, 0.55)',
});

function createViewTheme(dark: boolean): Extension
{
	const palette = dark ? DarkPalette : LightPalette;

	return EditorView.theme({
		'&': {
			height: '100%',
			color: palette.text,
			backgroundColor: palette.background,
		},
		'.cm-scroller': {
			fontFamily: MONOSPACE_FONT,
		},
		'.cm-content': {
			caretColor: palette.text,
		},
		'.cm-cursor, .cm-dropCursor': {
			borderLeftColor: palette.text,
		},
		'&.cm-focused > .cm-scroller > .cm-selectionLayer .cm-selectionBackground, .cm-selectionBackground': {
			backgroundColor: palette.selection,
		},
		'.cm-activeLine': {
			backgroundColor: 'transparent',
		},
		'.cm-gutters': {
			color: palette.muted,
			backgroundColor: palette.backgroundSecondary,
			borderRight: `1px solid ${palette.divider}`,
		},
		'.cm-activeLineGutter': {
			color: palette.text,
			backgroundColor: palette.backgroundTertiary,
		},
		'.cm-foldPlaceholder': {
			color: palette.textSecondary,
			backgroundColor: palette.backgroundTertiary,
			border: 'none',
		},
		'.cm-searchMatch': {
			backgroundColor: palette.searchMatch,
		},
		'.cm-searchMatch.cm-searchMatch-selected': {
			backgroundColor: palette.searchMatchSelected,
		},
		'.cm-selectionMatch': {
			backgroundColor: palette.backgroundSecondary,
		},
		'&.cm-focused .cm-matchingBracket': {
			backgroundColor: 'var(--ui-color-background-success)',
		},
		'&.cm-focused .cm-nonmatchingBracket': {
			backgroundColor: 'var(--ui-color-background-alert)',
		},
		'.cm-panels': {
			color: palette.text,
			backgroundColor: palette.backgroundSecondary,
		},
		'.cm-panels.cm-panels-top': {
			borderBottom: `1px solid ${palette.divider}`,
		},
		'.cm-tooltip': {
			color: palette.text,
			backgroundColor: palette.background,
			border: `1px solid ${palette.divider}`,
		},
	}, { dark });
}

export function editorTheme(theme: EditorThemeName): Extension
{
	return [
		createViewTheme(theme === 'dark'),
		EditorView.editorAttributes.of(theme === 'dark' ? { class: DarkContextClass } : {}),
		syntaxHighlighting(highlightStyle),
	];
}

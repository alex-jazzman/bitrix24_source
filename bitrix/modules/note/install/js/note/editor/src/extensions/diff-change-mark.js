import { Mark, mergeAttributes } from '@tiptap/core';
// The markup surface of the design-system tooltip: loading the extension is what arms it, and from
// then on any element carrying data-ui-tooltip gets a bubble. Nothing here is called by name.
import 'ui.system.tooltip';

// Inline mark that tags a text run as added/removed in the version diff. The diff lives
// IN the document model (a mark), not as a positional decoration overlay — so it rides along with the
// text through every later transaction (image/mention resolve via setNodeMarkup, etc.) without any
// recompute. It is applied only inside the read-only version-preview instance and carries no
// renderMarkdown handler, so it never serializes into markdown and never affects the live editor.
export const DiffChangeMark = Mark.create({
	name: 'diffChange',

	// Excluded from nothing and never merged away: added and removed runs must keep their own spans.
	excludes: '',

	addAttributes()
	{
		return {
			state: {
				default: null,
				parseHTML: (element) => element.getAttribute('data-diff'),
				renderHTML: (attributes) => (attributes.state ? { 'data-diff': attributes.state } : {}),
			},
			// Which version brought this run in or took it out. Carried on the mark rather than added
			// to the DOM afterwards, for the same reason as the state: it has to ride along with the
			// text through every later transaction.
			//
			// Not the browser's own `title`: that one keeps the reader waiting about a second before it
			// says anything, and a mark of the difference is read by running the cursor along the text.
			// The design-system tooltip shows without a delay.
			//
			// The hover is narrowed away from the design system on purpose. Its bubble anchors to the
			// element, and a run of changed text is one span however long it is, so over a phrase
			// wrapped across several lines the bubble landed above the middle of the whole run instead
			// of next to the cursor. The hover is raised by diff-hint-cursor.js against the point the
			// cursor entered at. The focus trigger left here only keeps the design system's own hover
			// off: a run is not focusable, so the hint has no keyboard path and no aria-describedby.
			hint: {
				default: null,
				// Never read back from markup: the hint is the page's own words, not something a pasted
				// span may put into a bubble.
				parseHTML: () => null,
				renderHTML: (attributes) => (attributes.hint
					? { 'data-ui-tooltip': attributes.hint, 'data-ui-tooltip-trigger': 'focus' }
					: {}),
			},
		};
	},

	// Only the version diff puts this mark into a document. Markup that merely looks like it - a span
	// copied out of the preview and pasted into the live editor - is plain text there.
	parseHTML()
	{
		return [];
	},

	renderHTML({ HTMLAttributes })
	{
		return ['span', mergeAttributes(HTMLAttributes, { class: 'note-version-diff-mark' }), 0];
	},
});

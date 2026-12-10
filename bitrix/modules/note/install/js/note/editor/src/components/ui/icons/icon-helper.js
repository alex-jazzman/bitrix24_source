// Icons are decorative: the control around them carries the name, so the svg stays out of the
// accessibility tree and out of the tab order.
const ROOT_SVG_TAG = /<svg\b/;
const HIDDEN_ROOT_SVG_TAG = '<svg aria-hidden="true" focusable="false"';

export function icon(svg: string): Object
{
	return {
		name: 'NoteEditorIcon',
		// language=Vue
		template: svg.replace(ROOT_SVG_TAG, HIDDEN_ROOT_SVG_TAG),
	};
}

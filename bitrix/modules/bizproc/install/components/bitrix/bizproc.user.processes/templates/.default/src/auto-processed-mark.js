import { Dom, Loc, Tag, Text, Type } from 'main.core';

/**
 * The mark of a process whose approval tasks the automation takes on. What it says is applicability and
 * not a decision that has already happened: the server sets `isAutoProcessed` while the process runs and
 * an approval task of it waits, and drops it as soon as either of the two ends - so the client draws the
 * field as it stands and works nothing out of the task or the state of the process on its own.
 *
 * A list opened for somebody else carries the field on no row at all: the tasks shown there are decided
 * by the rules of that person, and the reader of the list is not asked about them.
 */
export function renderAutoProcessedMark(
	workflow: ?Object,
	renderAirLabel: ?(text: string) => HTMLElement = null,
): ?HTMLElement
{
	if (workflow?.isAutoProcessed !== true)
	{
		return null;
	}

	const hint = Loc.getMessage('BIZPROC_USER_PROCESSES_TEMPLATE_AUTO_PROCESSED_MARK_HINT') ?? '';
	const label = Loc.getMessage('BIZPROC_USER_PROCESSES_TEMPLATE_AUTO_PROCESSED_MARK') ?? '';

	if (Type.isFunction(renderAirLabel))
	{
		// the Air view draws the same mark as a label of ui: the name, the hint and the marker stay the same
		const mark = renderAirLabel(label);
		Dom.addClass(mark, 'bp-user-processes__auto-label');
		Dom.attr(mark, {
			role: 'img',
			'aria-label': hint,
			title: hint,
			'data-testid': 'bizproc-user-processes-auto-processed-mark',
		});

		return mark;
	}

	// the mark speaks as a whole: a role with a name of its own keeps the short word of the badge from
	// being read on its own, where "automatically" says nothing about what happens to the process
	return Tag.render`
		<span
			class="bp-user-processes__auto-mark"
			role="img"
			aria-label="${Text.encode(hint)}"
			title="${Text.encode(hint)}"
			data-testid="bizproc-user-processes-auto-processed-mark"
		>${Text.encode(label)}</span>
	`;
}

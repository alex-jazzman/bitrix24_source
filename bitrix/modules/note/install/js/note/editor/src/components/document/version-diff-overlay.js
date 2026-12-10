/**
 * The diff fields to push into the editor for the past state currently on screen — a single version
 * being read, or a comparison of two.
 *
 * The switcher above the timeline decides for both. Choosing a pair turns the switcher on, and from
 * then on the reader is free to turn it off and read the version plainly.
 *
 * Which body the difference is measured from depends on what is on screen: for a comparison it is
 * the older of the two chosen versions, for a single version its own N-1 snapshot.
 *
 * @return {?{highlight: boolean, baseMarkdown: string}} null when no past state is on screen and
 *         there is nothing to push
 */
export function buildDiffOverlay(state: Object): ?Object
{
	const isComparing = Boolean(state?.isComparing);
	const isPreviewing = Boolean(state?.isPreviewing);

	if (!isComparing && !isPreviewing)
	{
		return null;
	}

	return {
		highlight: Boolean(state?.highlight),
		baseMarkdown: String(
			(isComparing ? state?.compareBaseMarkdown : state?.previewBaseMarkdown) ?? '',
		),
	};
}

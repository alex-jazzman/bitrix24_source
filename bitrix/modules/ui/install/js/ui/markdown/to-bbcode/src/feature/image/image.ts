import { encodeTagValue, type ConversionLossCode } from 'ui.bbcode.parser';

import { type NodePlan } from '../../model/result/result';

export type ImageContext = {
	readonly supportedTags: ReadonlySet<string>;
	// The alt goes to the attribute of [img] instead of the text next to it
	readonly altAttribute: boolean;
	readonly plan: (
		name: string,
		children?: readonly NodePlan[],
		value?: string,
		attributes?: Readonly<Record<string, string>>,
	) => NodePlan;
	readonly text: (value: string) => NodePlan[];
	readonly loss: (code: Exclude<ConversionLossCode, 'unsafe-url'>) => void;
	readonly url: (value: string, image: boolean) => boolean;
};

// A picture of Markdown or of HTML keeps its alt and title as text next to it, or its alt as the attribute when
// the context asks; only an img element has a size.
export function imagePlans(
	source: string,
	alt: string,
	title: string,
	context: ImageContext,
	size: Readonly<Record<string, string>> = {},
): NodePlan[]
{
	const extraTitle = title.length > 0 && title !== alt ? title : '';
	const holdsImages = context.supportedTags.has('img');
	// without the img tag the picture becomes a link and takes the policy of links
	const allowed = context.url(source, holdsImages);
	if (allowed && holdsImages)
	{
		const altAttribute = context.altAttribute && alt.length > 0;
		const attributes = altAttribute ? { ...size, alt } : size;
		const image = context.plan('img', context.text(encodeTagValue(source)), '', attributes);
		const metadata = [altAttribute ? '' : alt, extraTitle].filter((value) => value.length > 0);
		if (metadata.length === 0)
		{
			return [image];
		}
		context.loss('structure-simplified');

		return [image, ...context.text(` (${metadata.join('; ')})`)];
	}
	context.loss('structure-simplified');
	const label = alt.length > 0 || !allowed ? alt : source;
	// An address the policy rejected stays out of the output: the editor linkifies the text it imports.
	const result = allowed && context.supportedTags.has('url')
		? [context.plan('url', context.text(label), encodeTagValue(source))]
		: context.text(allowed && label !== source ? `${label} (${source})` : label)
	;

	return extraTitle.length > 0 ? [...result, ...context.text(` (${extraTitle})`)] : result;
}

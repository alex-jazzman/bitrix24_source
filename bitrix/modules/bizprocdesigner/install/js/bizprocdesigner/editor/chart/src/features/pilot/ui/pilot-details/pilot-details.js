import { Loc, Type } from 'main.core';
import { DateTimeFormat } from 'main.date';
import { TextXs } from 'ui.system.typography.vue';
import { mapState } from 'ui.vue3.pinia';

import { diagramStore as useDiagramStore } from '../../../../entities/blocks';

import './pilot-details.css';

/**
 * The publication is named by the minute it happened, not by the second. The culture of the site has no
 * format of its own for a datetime without seconds, and the platform makes one the same way for its own
 * strings: it takes the datetime format of the culture and drops the seconds from it (see
 * `formatLastActivityDate` of main.date). Composing the date and the short time by hand instead would
 * put a separator of our own between them, and cultures do not agree on that separator.
 */
const SECONDS_IN_FORMAT = ':s';

function publishedAtFormat(): string
{
	return (DateTimeFormat.getFormat('FORMAT_DATETIME') ?? '').replaceAll(SECONDS_IN_FORMAT, '');
}

/**
 * What is known about the publication in force: who published it and when, in one line. The size of the
 * audience is not among them - the composition itself stands above this line, and a number beside the
 * faces would only say the same thing twice.
 *
 * The line belongs to the right of publication: without it the server sends both fields as null, and
 * then the block says nothing at all instead of showing empty labels. Either field can be missing on
 * its own as well - the author of a publication may have been deleted since - so each half has a
 * wording of its own and the line never turns into "Author: , 18.09.2026".
 */
// @vue/component
export const PilotDetails = {
	name: 'PilotDetails',
	components: {
		TextXs,
	},
	computed: {
		...mapState(useDiagramStore, ['pilot']),
		authorName(): ?string
		{
			return this.pilot.hasPilot && Type.isStringFilled(this.pilot.publishedByName)
				? this.pilot.publishedByName
				: null
			;
		},
		publishedAtDate(): ?string
		{
			if (!this.pilot.hasPilot || !Type.isStringFilled(this.pilot.publishedAt))
			{
				return null;
			}

			const publishedAt = new Date(this.pilot.publishedAt);
			if (Number.isNaN(publishedAt.getTime()))
			{
				return null;
			}

			return DateTimeFormat.format(publishedAtFormat(), publishedAt);
		},
		detailsText(): ?string
		{
			const name = this.authorName;
			const date = this.publishedAtDate;

			if (name !== null && date !== null)
			{
				return Loc.getMessage(
					'BIZPROCDESIGNER_EDITOR_PILOT_CARD_AUTHOR_AT',
					{ '#NAME#': name, '#DATE#': date },
				);
			}

			if (name !== null)
			{
				return Loc.getMessage('BIZPROCDESIGNER_EDITOR_PILOT_CARD_AUTHOR', { '#NAME#': name });
			}

			return date === null
				? null
				: Loc.getMessage('BIZPROCDESIGNER_EDITOR_PILOT_CARD_PUBLISHED_AT', { '#DATE#': date })
			;
		},
	},
	template: `
		<span
			v-if="detailsText"
			class="editor-chart-pilot-details"
			data-testid="bizprocdesigner-pilot-details"
		>
			<TextXs
				class="editor-chart-pilot-details__line"
				data-testid="bizprocdesigner-pilot-details-line"
			>
				{{ detailsText }}
			</TextXs>
		</span>
	`,
};

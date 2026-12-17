import { Loc } from 'main.core';

import './loading-skeleton.css';

export const LoadingSkeleton = {
	name: 'IntranetImplementationSectionLoadingSkeleton',
	props: {
		variant: {
			type: String,
			default: 'list',
		},
	},
	setup(): Object
	{
		return { Loc };
	},
	template: `
		<div
			class="intranet-implementation-section-loading-skeleton"
			:class="'--' + variant"
			role="status"
			:aria-label="Loc.getMessage('INTRANET_IMPLEMENTATION_SECTION_LOADING')"
		>
			<div class="intranet-implementation-section-loading-skeleton__content" aria-hidden="true">
				<div class="intranet-implementation-section-loading-skeleton__line --title"></div>
				<div class="intranet-implementation-section-loading-skeleton__line --description"></div>
				<div class="intranet-implementation-section-loading-skeleton__line --description --short"></div>
				<div
					v-if="variant !== 'hero'"
					class="intranet-implementation-section-loading-skeleton__cards"
				>
					<div class="intranet-implementation-section-loading-skeleton__card"></div>
					<div class="intranet-implementation-section-loading-skeleton__card"></div>
					<div class="intranet-implementation-section-loading-skeleton__card"></div>
				</div>
			</div>
		</div>
	`,
};

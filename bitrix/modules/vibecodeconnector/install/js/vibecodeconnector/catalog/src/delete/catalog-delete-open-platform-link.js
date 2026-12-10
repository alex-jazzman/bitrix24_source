import { Event, Loc, Tag } from 'main.core';
import { Icon, Outline } from 'ui.icon-set.api.core';
import 'ui.icon-set.outline';

import { openUrl } from '../utils/links';

export class CatalogDeleteOpenPlatformLink
{
	#editUrl: string;

	constructor(editUrl: string)
	{
		this.#editUrl = editUrl;
	}

	render(): HTMLAnchorElement
	{
		const link = Tag.render`
			<a
				class="ui-link ui-link-primary vibecode-catalog__delete-confirm-open-platform"
				href="${this.#editUrl}"
				target="_blank"
				rel="noopener noreferrer"
				data-testid="vibecode-catalog-delete-confirm-open-platform"
			>
				<span>${Loc.getMessage('VIBECODECONNECTOR_CATALOG_DELETE_CONFIRM_OPEN_PLATFORM')}</span>
				${new Icon({ icon: Outline.GO_TO_S, size: 16 }).render()}
			</a>
		`;

		Event.bind(link, 'click', (event: MouseEvent) => {
			event.preventDefault();
			openUrl(this.#editUrl);
		});

		return link;
	}
}

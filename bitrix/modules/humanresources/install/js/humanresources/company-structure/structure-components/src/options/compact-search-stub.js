import { Tag, Text, Type } from 'main.core';
import { BaseStub } from 'ui.entity-selector';

export class CompactSearchStub extends BaseStub
{
	getContainer(): HTMLElement
	{
		return this.cache.remember('container', () => {
			// Tag.render interpolates through innerHTML, so both phrases are encoded before insertion
			const title = Type.isStringFilled(this.getOption('title')) ? Text.encode(this.getOption('title')) : '';
			const subtitle = Type.isStringFilled(this.getOption('subtitle')) ? Text.encode(this.getOption('subtitle')) : '';

			return Tag.render`
				<div
					class="hr-selector-compact-stub"
					data-test-id="hr-company-structure_compact-search-stub__container"
				>
					<div
						class="hr-selector-compact-stub__title"
						data-test-id="hr-company-structure_compact-search-stub__title"
					>${title}</div>
					${subtitle ? Tag.render`
						<div
							class="hr-selector-compact-stub__subtitle"
							data-test-id="hr-company-structure_compact-search-stub__subtitle"
						>${subtitle}</div>
					` : ''}
				</div>
			`;
		});
	}

	render(): HTMLElement
	{
		return this.getContainer();
	}
}

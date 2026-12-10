export const SearchCorrection = {
	props: ['correction'],
	emits: ['original'],
	template: `
		<div class="market-menu-catalog__search-correction">
			<span class="market-menu-catalog__search-correction-text">{{ $Bitrix.Loc.getMessage('MARKET_TOOLBAR_JS_SEARCH_CORRECTED', {'#QUERY#': correction.correctedQuery}) }}</span>
			<a href="#" @click.prevent="$emit('original')">{{ $Bitrix.Loc.getMessage('MARKET_TOOLBAR_JS_SEARCH_ORIGINAL', {'#QUERY#': correction.originalQuery}) }}</a>
		</div>
	`,
};

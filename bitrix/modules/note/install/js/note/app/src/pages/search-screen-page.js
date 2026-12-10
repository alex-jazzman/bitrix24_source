import { NoteSearchScreen } from 'note.search-window';
import { ROUTE_NAME_DOCUMENT, ROUTE_NAME_TREE, ROUTE_NAME_WORKSPACE } from '../router/route-names';

export function cancelSearchScreen(router)
{
	const back = router.options?.history?.state?.back;
	if (back && router.resolve(back).name === ROUTE_NAME_TREE)
	{
		router.back();
	}
	else
	{
		router.replace({ name: ROUTE_NAME_TREE });
	}
}

export const SearchScreenPage = {
	name: 'SearchScreenPage',
	components: { NoteSearchScreen },
	inject: { revealSearchCollection: { default: null } },
	props: { query: { type: String, default: '' } },
	methods: {
		// The address of a row as a link: for a new tab and the menu of a link; a tap opens it in the app.
		resolveItemUrl(item)
		{
			return this.$router.resolve({
				name: item.type === 'collection' ? ROUTE_NAME_WORKSPACE : ROUTE_NAME_DOCUMENT,
				params: { id: item.documentId || item.collectionId },
			}).href;
		},
		openDocument(item)
		{
			this.$router.push({ name: ROUTE_NAME_DOCUMENT, params: { id: item.documentId } });
		},
		async openCollection(item)
		{
			await this.$router.push({ name: ROUTE_NAME_TREE });
			await this.revealSearchCollection?.(item.collectionId);
		},
	},
	template: `
		<NoteSearchScreen :query="query" :resolve-item-url="resolveItemUrl"
			@open-document="openDocument" @open-collection="openCollection"/>
	`,
};

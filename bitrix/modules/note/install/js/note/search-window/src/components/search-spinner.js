import { Loader } from 'main.loader';

export const SearchSpinner = {
	name: 'NoteSearchSpinner',
	mounted()
	{
		this.loader = new Loader({ target: this.$el, size: 18, mode: 'inline', color: 'var(--ui-color-base-2)' });
		void this.loader.show();
	},
	beforeUnmount()
	{
		this.loader.destroy();
	},
	template: '<span class="note-search-input__spinner" aria-hidden="true"/>',
};

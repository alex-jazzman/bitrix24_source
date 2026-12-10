import { Loc } from 'main.core';
// provides the focus ring class and the phrases of the tile name
import 'salescenter.a11y';

/**
 * Makes the root of a tile a keyboard-operable button named by the tile title
 * and, for a service tile, by its connection state.
 * The component must define onClick() and bind tileButtonAttributes and onTileKeydown to its root.
 */
const TileButtonMixin = {
	props: {
		name: {
			type: String,
			default: '',
		},
		connected: {
			type: Boolean,
			default: null,
		},
	},
	computed: {
		tileAccessibleName()
		{
			if (this.connected === null)
			{
				return this.name;
			}

			const phraseCode = this.connected
				? 'SALESCENTER_A11Y_TILE_CONNECTED_ARIA'
				: 'SALESCENTER_A11Y_TILE_NOT_CONNECTED_ARIA';

			return Loc.getMessage(phraseCode, { '#NAME#': this.name }) || this.name;
		},
		tileButtonAttributes()
		{
			return {
				role: 'button',
				tabindex: 0,
				'aria-label': this.tileAccessibleName,
			};
		},
	},
	methods: {
		onTileKeydown(event)
		{
			if (event.key !== 'Enter' && event.key !== ' ')
			{
				return;
			}

			// prevents the page from scrolling on Space and a repeated activation of a parent form on Enter
			event.preventDefault();
			this.onClick();
		},
	},
};

export {
	TileButtonMixin,
};

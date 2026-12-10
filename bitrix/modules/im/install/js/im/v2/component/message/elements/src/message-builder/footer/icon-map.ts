import { Outline as OutlineIcons } from 'ui.icon-set.api.vue';

// Icons of the builder enum a footer button knows how to draw. Deliberately not the map of the list
// block: a list marker stands on its own and takes the large glyph, a footer button carries a medium
// one inside itself. A value missing from here is unknown to the button, and then the title is drawn
// whatever `showTitle` says - a button with neither name nor icon is of no use to anyone.
export const FooterIconMap = {
	stop: OutlineIcons.STOP_M,
	refresh: OutlineIcons.REFRESH,
	copy: OutlineIcons.COPY,
	like: OutlineIcons.LIKE,
	dislike: OutlineIcons.DISLIKE,
	link: OutlineIcons.LINK,
	share: OutlineIcons.SHARE,
	edit: OutlineIcons.EDIT_M,
	ai_stars: OutlineIcons.AI_STARS,
	play: OutlineIcons.PLAY_M,
};

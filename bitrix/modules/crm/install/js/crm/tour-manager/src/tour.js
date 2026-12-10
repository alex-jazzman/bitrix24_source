import { type Guide } from 'ui.tour';

export type TourInterface = {
	getId(): string;
	getGuide(): Guide;
	canShow(): boolean;
	show(): void;
	isShown(): boolean;
	closeWithoutSave(): void;
}

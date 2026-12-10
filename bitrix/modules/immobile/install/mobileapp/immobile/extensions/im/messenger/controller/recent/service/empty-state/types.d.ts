import { IBaseRecentService } from '../base/type';

export interface IEmptyStateService extends IBaseRecentService
{
    subscribeEvents: () => void;
    redraw: () => void;
    notifyActivatedWhenEmpty: () => void;
    show: () => Promise<void>;
    hide: () => Promise<void>;
}

declare interface IWelcomeScreen
{
    toChatRecentWidgetItem(): object;
    isLayoutComponentSupported(): boolean;
    toLayoutComponent(): LayoutComponent<any, any> | null;
    // present exactly when isLayoutComponentSupported() answers true: the layout presentation is built from it
    getLayoutProps?(): ZefirWelcomeScreenProps;
}

declare type CommonEmptyStateServiceProps = {
    welcomeScreenExtension: string,
	welcomeScreenProps?: object,
	onActivatedWhenEmpty?: () => void | Promise<void>,
};

// what the overlay shows, as the empty state row repeats it
declare type WelcomeScreenContent = Pick<ZefirWelcomeScreenProps, 'title' | 'description' | 'iconType'>;

// the empty state under the call rows: the native list keeps no overlay over rows
declare type EmptyStateRow = {
	id: string,
	type: string,
	sectionCode: string,
	title: string,
	subtitle: string,
	imageUrl: string,
	useLetterImage: boolean,
	unselectable: boolean,
	params: {
		disableTap: boolean,
	},
	styles: {
		image: {
			backgroundColor: string,
			image: {
				borderRadius: number,
			},
		},
	},
};

import { Loc, Text, Type } from 'main.core';
import { BitrixVue } from 'ui.vue3';
import { RatingReview } from 'market.rating-review';
import { MarketLinks } from 'market.market-links';
import { RatingStarsInput } from 'market.rating-stars-input';

type InfoBlockOptions = {
	dashboard: Object,
	publishedDate: string,
	updatedDate: string,
	reloadDashboardCallback: Function,
	isMarketModuleInstalled: boolean,
	appCode: string,
	imagesPath: string,
};

export class InfoBlock
{
	constructor(options: InfoBlockOptions)
	{
		this.dashboardTitle = options.dashboard?.TITLE ?? '';
		this.dashboard = options.dashboard;
		this.publishedDate = options.publishedDate;
		this.updatedDate = options.updatedDate;
		this.reloadDashboardCallback = options.reloadDashboardCallback;
		this.isMarketModuleInstalled = options.isMarketModuleInstalled;
		this.appCode = Type.isStringFilled(options.appCode) ? options.appCode : '';
		this.imagesPath = options.imagesPath;

		this.ratingInfo = null;
		this.rating = 0;
		this.reviewsCount = 0;
		this.canReview = false;
		this.fullFilledStars = 0;
		this.reviewPopup = null;
		this.ratingStarsApp = null;

		if (this.isRatingAvailable())
		{
			this.ratingInfo = this.dashboard?.RATING_INFO ?? {};
			this.rating = Type.isNumber(this.ratingInfo?.RATING?.RATING) ? this.ratingInfo.RATING.RATING : 0;
			this.reviewsCount = Type.isNumber(this.ratingInfo?.RATING?.COUNT) ? this.ratingInfo.RATING.COUNT : 0;
			this.canReview = this.ratingInfo?.CAN_REVIEW === 'Y';
			this.fullFilledStars = this.canReview ? 0 : this.ratingInfo.USER_RATING;
		}
	}

	static getDateValue(dateRaw: any): string
	{
		return Type.isStringFilled(dateRaw) ? Text.encode(dateRaw) : '&ndash;';
	}

	render(): string
	{
		const publishedLabel = this.getPublishedLabel();
		const publishedRow = this.renderPublishedRow(publishedLabel);
		const updatedLabel = Loc.getMessage('BICONNECTOR_APACHESUPERSET_DASHBOARD_DETAIL_INFO_UPDATED') ?? '';
		let ratingHintText = '';
		let ratingCountText = '';
		let ratingHintIcon = '';
		if (this.isRatingAvailable())
		{
			ratingHintText = (this.canReview
				? Loc.getMessage('BICONNECTOR_APACHESUPERSET_DASHBOARD_DETAIL_INFO_RATING_HINT')
				: Loc.getMessage('BICONNECTOR_APACHESUPERSET_DASHBOARD_DETAIL_INFO_RATING_ALREADY_HAS_REVIEW'))
				?? ''
			;

			ratingCountText = Loc.getMessagePlural(
				'BICONNECTOR_APACHESUPERSET_DASHBOARD_DETAIL_INFO_RATING_COUNT',
				this.reviewsCount,
				{ '#COUNT#': this.reviewsCount },
			)
				?? ''
			;
		}
		else
		{
			ratingHintText = Loc.getMessage('BICONNECTOR_APACHESUPERSET_DASHBOARD_DETAIL_INFO_RATING_CAN_NOT_REVIEW') ?? '';
			const ratingHintTooltip = Loc.getMessage('BICONNECTOR_APACHESUPERSET_DASHBOARD_DETAIL_INFO_RATING_CAN_NOT_REVIEW_HINT', { '[br]': '\n' }) ?? '';
			const ratingHintSpoken = Loc.getMessage(
				'BICONNECTOR_APACHESUPERSET_DASHBOARD_DETAIL_INFO_RATING_CAN_NOT_REVIEW_HINT',
				{ '[br]': ' ' },
			) ?? '';
			ratingHintIcon = `
				<span data-hint="${Text.encode(ratingHintTooltip)}" aria-hidden="true"></span>
				<span class="report-info__visually-hidden">${Text.encode(ratingHintSpoken)}</span>
			`;
		}

		const disabledClass = this.isRatingAvailable() ? '' : 'report-info--rating-disabled';
		const ratingTag = this.isRatingAvailable() ? 'button' : 'div';
		const ratingType = this.isRatingAvailable() ? ' type="button"' : '';
		// The name of the rating card stays the rating; where Enter leads is told by its description
		let ratingDescribedBy = '';
		let ratingOpensMarket = '';
		if (this.isRatingAvailable())
		{
			const descriptionId = `report-info-rating-opens-market-${Text.getRandom()}`;
			ratingDescribedBy = ` aria-describedby="${descriptionId}"`;
			ratingOpensMarket = `
				<span id="${descriptionId}" class="report-info__visually-hidden">${Text.encode(
					Loc.getMessage('BICONNECTOR_APACHESUPERSET_DASHBOARD_DETAIL_INFO_RATING_OPENS_MARKET_ARIA') ?? '',
				)}</span>
			`;
		}
		const hintTag = this.canReview ? 'button' : 'div';
		const hintType = this.canReview ? ' type="button"' : '';
		// Chromium makes every star a Tab stop by its focus listener, so the stars that cannot be rated are inert.
		// Inert also hides them from the screen reader: the rating they show is told by the holder around them,
		// which takes the focus after a review in their stead.
		const starsInert = this.canReview ? '' : ' inert';
		const starsLabel = this.isRatingAvailable() && !this.canReview ? this.getRatingStarsLabels().ariaLabel : '';
		let starsHolderAttributes = this.isRatingAvailable() ? '' : ' aria-hidden="true"';
		if (Type.isStringFilled(starsLabel))
		{
			starsHolderAttributes = ` role="img" aria-label="${Text.encode(starsLabel)}" tabindex="-1"`;
		}

		return `
			<div class="report-info ${disabledClass}">
				<div class="report-info__header">

					<${ratingTag}${ratingType} class="report-info__rating" data-role="open-market-detail"${ratingDescribedBy}>
						<span class="report-info__rating-value">
							<span class="report-info__rating-star" aria-hidden="true"></span>
							<span class="report-info__rating-number">${this.rating}</span>
						</span>
						<span class="report-info__rating-count">
							${Text.encode(ratingCountText)}
						</span>
					</${ratingTag}>
					${ratingOpensMarket}

					<div class="report-info__action-block" data-role="rating-add-review">
						<div class="report-info__rating-stars" data-role="rating-stars-input"${starsHolderAttributes}>
							<div class="report-info__rating-stars-input"${starsInert}></div>
						</div>
						<${hintTag}${hintType} class="report-info__hint">
							${Text.encode(ratingHintText)}
							${ratingHintIcon}
						</${hintTag}>
					</div>
				</div>

				<div class="report-info__list">
					${publishedRow}

					<div class="report-info__row">
						<div class="report-info__label">${Text.encode(updatedLabel)}</div>
						<div class="report-info__value">
							${this.getUpdatedSourceMarkup()}
							<span>${this.updatedDate}</span>
						</div>
					</div>
				</div>
			</div>
		`;
	}

	isRatingAvailable(): boolean
	{
		return this.isMarketModuleInstalled && Type.isStringFilled(this.appCode);
	}

	getPublishedLabel(): string
	{
		if (this.dashboard.TYPE === 'SYSTEM' || this.dashboard.TYPE === 'MARKET')
		{
			return Loc.getMessage('BICONNECTOR_APACHESUPERSET_DASHBOARD_DETAIL_INFO_INSTALLED') ?? '';
		}

		return Loc.getMessage('BICONNECTOR_APACHESUPERSET_DASHBOARD_DETAIL_INFO_PUBLISHED') ?? '';
	}

	renderPublishedRow(label: string): string
	{
		if (!this.shouldShowPublishedRow())
		{
			return '';
		}

		return `
			<div class="report-info__row">
				<div class="report-info__label">${Text.encode(label)}</div>
				<div class="report-info__value">
					${this.getAvatarMarkup(
						this.dashboard.PUBLISHED_BY_ID,
						this.dashboard.PUBLISHED_BY_PERSONAL_PHOTO,
						false,
						this.dashboard.PUBLISHED_BY_NAME,
					)}
					<span>${this.publishedDate}</span>
				</div>
			</div>
		`;
	}

	shouldShowPublishedRow(): boolean
	{
		return !(this.dashboard.TYPE === 'CUSTOM' && this.dashboard.STATUS === 'D');
	}

	getUpdatedSourceMarkup(): string
	{
		if (this.dashboard.TYPE === 'SYSTEM' || this.dashboard.TYPE === 'MARKET')
		{
			return '<div class="ui-icon-set --o-refresh report-info__value-icon"></div>';
		}

		return this.getAvatarMarkup(
			this.dashboard.UPDATED_BY_ID,
			this.dashboard.UPDATED_BY_PERSONAL_PHOTO,
			!Type.isStringFilled(this.dashboard.UPDATED_DATE),
			this.dashboard.UPDATED_BY_NAME,
		);
	}

	mountRatingStarsInput(container: HTMLElement): void
	{
		if (!Type.isDomNode(container))
		{
			return;
		}

		this.unmountRatingStarsInput();

		this.ratingStarsApp = BitrixVue.createApp(RatingStarsInput, {
			modelValue: Math.max(0, Math.min(5, Text.toNumber(this.fullFilledStars))),
			hoverable: this.canReview,
			clickable: this.canReview,
			allowClear: false,
			disabled: false,
			error: false,
			size: 26,
			...this.getRatingStarsLabels(),
			emptyStrokeColor: 'var(--ui-color-base-3)',
			emptyHoverStrokeColor: 'var(--ui-color-base-2)',
			onChange: (rating) => {
				const ratingNumber = Text.toNumber(rating);
				if (ratingNumber > 0)
				{
					this.showReviewPopup(ratingNumber);
				}
			},
		});

		this.ratingStarsApp.mount(container.querySelector('.report-info__rating-stars-input') ?? container);
	}

	getRatingStarsLabels(): { ariaLabel: string, ariaStarLabel: string }
	{
		if (!this.isRatingAvailable())
		{
			return { ariaLabel: '', ariaStarLabel: '' };
		}

		if (this.canReview)
		{
			return {
				ariaLabel: Loc.getMessage('BICONNECTOR_APACHESUPERSET_DASHBOARD_DETAIL_INFO_STARS_ARIA') ?? '',
				ariaStarLabel: Loc.getMessage('BICONNECTOR_APACHESUPERSET_DASHBOARD_DETAIL_INFO_STAR_ARIA') ?? '',
			};
		}

		const userRating = Math.max(0, Math.min(5, Text.toNumber(this.fullFilledStars)));
		const ariaLabel = userRating > 0
			? Loc.getMessage('BICONNECTOR_APACHESUPERSET_DASHBOARD_DETAIL_INFO_USER_RATING_ARIA', {
				'#VALUE#': userRating,
				'#TOTAL#': 5,
			})
			: Loc.getMessage('BICONNECTOR_APACHESUPERSET_DASHBOARD_DETAIL_INFO_ALREADY_RATED_ARIA')
		;

		return { ariaLabel: ariaLabel ?? '', ariaStarLabel: '' };
	}

	unmountRatingStarsInput(): void
	{
		if (this.ratingStarsApp)
		{
			this.ratingStarsApp.unmount();
			this.ratingStarsApp = null;
		}
	}

	destroy(): void
	{
		this.closeReviewPopup();
		this.unmountRatingStarsInput();
	}

	openMarketDetailSlider(): void
	{
		if (!this.isRatingAvailable())
		{
			return;
		}

		const url = MarketLinks.appDetail({ CODE: this.appCode }, { from: 'bi_dashboard' });

		BX.SidePanel.Instance.open(url, {
			width: 1100,
			cacheable: false,
		});
	}

	getAvatarMarkup(
		userIdRaw: number,
		personalPhotoRaw: string,
		forceEmpty: boolean = false,
		userName: ?string = null,
	): string
	{
		if (forceEmpty)
		{
			return '';
		}

		const userId = Text.toNumber(userIdRaw);
		const personalPhoto = Type.isStringFilled(personalPhotoRaw) ? Text.encode(personalPhotoRaw) : '';
		const style = personalPhoto ? ` style="background-image: url('${personalPhoto}');"` : '';
		const avatar = '<span class="report-info__avatar ui-icon ui-icon-common-user" aria-hidden="true">'
			+ `<i${style}></i></span>`
		;

		if (userId > 0 && Type.isStringFilled(userName))
		{
			return `
				<a
					class="report-info__avatar-link"
					href="/company/personal/user/${userId}/"
					aria-label="${Text.encode(userName)}"
				>
					${avatar}
				</a>
			`;
		}

		return avatar;
	}

	showReviewPopup(initialRatingRaw: number = 0): void
	{
		if (!this.isRatingAvailable() || !this.canReview)
		{
			return;
		}

		const initialRating = Math.max(0, Math.min(5, Text.toNumber(initialRatingRaw)));

		const popupContainer = document.createElement('div');
		const appInfo = {
			REVIEW_APP_CODE: this.appCode,
			NAME: this.dashboardTitle,
			ICON: this.dashboard?.ICON ?? `${this.imagesPath}/icon_empty.webp`,
			REVIEWS: {
				CAN_REVIEW: this.ratingInfo?.CAN_REVIEW ?? 'N',
			},
		};

		this.reviewPopup = BitrixVue.createApp(RatingReview, {
			appInfo,
			initialRating,
			isSite: false,
			notifyPosition: BX.UI.Notification.Position.TOP_RIGHT,
			onSuccess: (event) => {
				this.successReviewHandler(event);
			},
			onClose: () => {
				this.closeReviewPopup();
			},
		});
		this.reviewPopup.mount(popupContainer);
	}

	successReviewHandler()
	{
		this.closeReviewPopup();
		if (Type.isFunction(this.reloadDashboardCallback))
		{
			this.reloadDashboardCallback({ refreshMarket: true });
		}
	}

	closeReviewPopup()
	{
		if (this.reviewPopup)
		{
			this.reviewPopup.unmount();
			this.reviewPopup = null;
		}
	}
}

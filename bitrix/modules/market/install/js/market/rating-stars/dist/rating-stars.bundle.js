/* eslint-disable */
this.BX = this.BX || {};
(function (exports, main_core) {
	'use strict';

	const parseNumericValue = (value, pattern) => {
		if (main_core.Type.isNumber(value)) {
			return value;
		}
		return main_core.Type.isString(value) && pattern.test(value.trim()) ? Number(value.trim()) : null;
	};
	const normalizeCount = value => {
		const count = parseNumericValue(value, /^\d+$/);
		return Number.isSafeInteger(count) && count >= 0 ? count : null;
	};
	const normalizeRating = value => {
		const rating = parseNumericValue(value, /^\d+(\.\d+)?$/);
		return Number.isFinite(rating) && rating >= 1 && rating <= 5 ? rating : null;
	};
	const newAppPeriodInSeconds = 30 * 24 * 60 * 60;
	const normalizeTimestamp = value => {
		const timestamp = parseNumericValue(value, /^\d+$/);
		return Number.isSafeInteger(timestamp) && timestamp > 0 ? timestamp : null;
	};
	const RatingStars = {
		props: {
			ratingFloat: null,
			rating: null,
			reviewsNumber: null,
			datePublicTimestamp: null,
			listRatingMode: {
				type: Boolean,
				default: false
			}
		},
		computed: {
			selectedRating() {
				return this.ratingFloat ?? this.rating;
			},
			ratingState() {
				return this.getRatingState(this.reviewsNumber, this.selectedRating, this.datePublicTimestamp);
			},
			formattedCount() {
				return this.formatNumber(normalizeCount(this.reviewsNumber));
			},
			formattedReviews() {
				return main_core.Loc.getMessagePlural('MARKET_RATING_STARS_REVIEWS', normalizeCount(this.reviewsNumber), {
					'#COUNT#': this.formattedCount
				});
			},
			ratedLabel() {
				return this.$Bitrix.Loc.getMessage('MARKET_RATING_STARS_RATED_ARIA', {
					'#RATING#': this.selectedRating,
					'#REVIEWS#': this.formattedReviews
				});
			}
		},
		methods: {
			formatNumber(value) {
				const lang = this.$Bitrix.Loc.getMessage('LANGUAGE_ID');
				return new Intl.NumberFormat(lang === 'kz' ? 'kk-KZ' : lang || 'en').format(value);
			},
			getRatingState(reviewsNumber, rating, datePublicTimestamp, today = new Date()) {
				const count = normalizeCount(reviewsNumber);
				if (count === null) {
					return 'unknown';
				}
				if (count > 0) {
					return normalizeRating(rating) === null ? 'unknown' : 'rated';
				}
				const published = normalizeTimestamp(datePublicTimestamp);
				if (published === null) {
					return 'unrated';
				}
				const age = today.getTime() / 1000 - published;
				return age >= 0 && age < newAppPeriodInSeconds ? 'new' : 'unrated';
			},
			isActiveStar(currentStar, rating) {
				return currentStar <= parseInt(rating, 10);
			},
			getAppRating(value) {
				return value || 0;
			}
		},
		template: `
		<div v-if="listRatingMode && ratingState === 'rated'" class="market-rating__stars --list-rating"
			 role="img" :aria-label="ratedLabel">
			<img class="market-rating__star" src="/bitrix/js/market/rating-stars/images/rating-star.svg"
				 alt="" aria-hidden="true">
			<span class="market-rating__score">{{ selectedRating }}</span>
			<span class="market-rating__reviews">{{ formattedReviews }}</span>
		</div>
		<div v-else-if="!listRatingMode" class="market-rating__stars">
			<svg aria-hidden="true" class="market-rating__star"
				 :class="{'--active': isActiveStar(1, getAppRating(selectedRating))}"
				 width="16" height="16" viewBox="0 0 16 16" fill="none" xmlns="http://www.w3.org/2000/svg"
			>
				<path d="M7.53505 3.17539C7.70176 2.75395 8.29824 2.75395 8.46495 3.17539L9.55466 5.93021C9.62451 6.1068 9.78837 6.22857 9.97761 6.24452L12.8494 6.4866C13.2857 6.52338 13.4673 7.06336 13.142 7.35636L10.9179 9.35965C10.7833 9.48081 10.7248 9.66523 10.7649 9.84179L11.4379 12.8084C11.5369 13.2448 11.0566 13.5815 10.6801 13.3397L8.27019 11.792C8.10558 11.6863 7.89442 11.6863 7.72981 11.792L5.31993 13.3397C4.94338 13.5815 4.46312 13.2448 4.56213 12.8084L5.23514 9.84179C5.27519 9.66523 5.21667 9.48081 5.08215 9.35965L2.85797 7.35636C2.53266 7.06336 2.71434 6.52338 3.15059 6.4866L6.02239 6.24452C6.21163 6.22857 6.37549 6.1068 6.44534 5.93021L7.53505 3.17539Z"/>
			</svg>
			<svg aria-hidden="true" class="market-rating__star"
				 :class="{'--active': isActiveStar(2, getAppRating(selectedRating))}"
				 width="16" height="16" viewBox="0 0 16 16" fill="none" xmlns="http://www.w3.org/2000/svg"
			>
				<path d="M7.53505 3.17539C7.70176 2.75395 8.29824 2.75395 8.46495 3.17539L9.55466 5.93021C9.62451 6.1068 9.78837 6.22857 9.97761 6.24452L12.8494 6.4866C13.2857 6.52338 13.4673 7.06336 13.142 7.35636L10.9179 9.35965C10.7833 9.48081 10.7248 9.66523 10.7649 9.84179L11.4379 12.8084C11.5369 13.2448 11.0566 13.5815 10.6801 13.3397L8.27019 11.792C8.10558 11.6863 7.89442 11.6863 7.72981 11.792L5.31993 13.3397C4.94338 13.5815 4.46312 13.2448 4.56213 12.8084L5.23514 9.84179C5.27519 9.66523 5.21667 9.48081 5.08215 9.35965L2.85797 7.35636C2.53266 7.06336 2.71434 6.52338 3.15059 6.4866L6.02239 6.24452C6.21163 6.22857 6.37549 6.1068 6.44534 5.93021L7.53505 3.17539Z"/>
			</svg>
			<svg aria-hidden="true" class="market-rating__star"
				 :class="{'--active': isActiveStar(3, getAppRating(selectedRating))}"
				 width="16" height="16" viewBox="0 0 16 16" fill="none" xmlns="http://www.w3.org/2000/svg"
			>
				<path d="M7.53505 3.17539C7.70176 2.75395 8.29824 2.75395 8.46495 3.17539L9.55466 5.93021C9.62451 6.1068 9.78837 6.22857 9.97761 6.24452L12.8494 6.4866C13.2857 6.52338 13.4673 7.06336 13.142 7.35636L10.9179 9.35965C10.7833 9.48081 10.7248 9.66523 10.7649 9.84179L11.4379 12.8084C11.5369 13.2448 11.0566 13.5815 10.6801 13.3397L8.27019 11.792C8.10558 11.6863 7.89442 11.6863 7.72981 11.792L5.31993 13.3397C4.94338 13.5815 4.46312 13.2448 4.56213 12.8084L5.23514 9.84179C5.27519 9.66523 5.21667 9.48081 5.08215 9.35965L2.85797 7.35636C2.53266 7.06336 2.71434 6.52338 3.15059 6.4866L6.02239 6.24452C6.21163 6.22857 6.37549 6.1068 6.44534 5.93021L7.53505 3.17539Z"/>
			</svg>
			<svg aria-hidden="true" class="market-rating__star"
				 :class="{'--active': isActiveStar(4, getAppRating(selectedRating))}"
				 width="16" height="16" viewBox="0 0 16 16" fill="none" xmlns="http://www.w3.org/2000/svg"
			>
				<path d="M7.53505 3.17539C7.70176 2.75395 8.29824 2.75395 8.46495 3.17539L9.55466 5.93021C9.62451 6.1068 9.78837 6.22857 9.97761 6.24452L12.8494 6.4866C13.2857 6.52338 13.4673 7.06336 13.142 7.35636L10.9179 9.35965C10.7833 9.48081 10.7248 9.66523 10.7649 9.84179L11.4379 12.8084C11.5369 13.2448 11.0566 13.5815 10.6801 13.3397L8.27019 11.792C8.10558 11.6863 7.89442 11.6863 7.72981 11.792L5.31993 13.3397C4.94338 13.5815 4.46312 13.2448 4.56213 12.8084L5.23514 9.84179C5.27519 9.66523 5.21667 9.48081 5.08215 9.35965L2.85797 7.35636C2.53266 7.06336 2.71434 6.52338 3.15059 6.4866L6.02239 6.24452C6.21163 6.22857 6.37549 6.1068 6.44534 5.93021L7.53505 3.17539Z"/>
			</svg>
			<svg aria-hidden="true" class="market-rating__star"
				 :class="{'--active': isActiveStar(5, getAppRating(selectedRating))}"
				 width="16" height="16" viewBox="0 0 16 16" fill="none" xmlns="http://www.w3.org/2000/svg"
			>
				<path d="M7.53505 3.17539C7.70176 2.75395 8.29824 2.75395 8.46495 3.17539L9.55466 5.93021C9.62451 6.1068 9.78837 6.22857 9.97761 6.24452L12.8494 6.4866C13.2857 6.52338 13.4673 7.06336 13.142 7.35636L10.9179 9.35965C10.7833 9.48081 10.7248 9.66523 10.7649 9.84179L11.4379 12.8084C11.5369 13.2448 11.0566 13.5815 10.6801 13.3397L8.27019 11.792C8.10558 11.6863 7.89442 11.6863 7.72981 11.792L5.31993 13.3397C4.94338 13.5815 4.46312 13.2448 4.56213 12.8084L5.23514 9.84179C5.27519 9.66523 5.21667 9.48081 5.08215 9.35965L2.85797 7.35636C2.53266 7.06336 2.71434 6.52338 3.15059 6.4866L6.02239 6.24452C6.21163 6.22857 6.37549 6.1068 6.44534 5.93021L7.53505 3.17539Z"/>
			</svg>
			<span class="market-rating__stars-amount"
					v-if="listRatingMode || reviewsNumber"
			>({{ listRatingMode ? formattedCount : reviewsNumber }})</span>
		</div>
		<span v-else-if="ratingState === 'new'" class="market-rating__new">
			{{ $Bitrix.Loc.getMessage('MARKET_RATING_STARS_NEW') }}
		</span>
		<span v-else class="market-rating__sr-only">
			{{ $Bitrix.Loc.getMessage(ratingState === 'unrated'
				? 'MARKET_RATING_STARS_NO_RATINGS'
				: 'MARKET_RATING_STARS_UNKNOWN') }}
		</span>
	`
	};

	exports.RatingStars = RatingStars;

})(this.BX.Market = this.BX.Market || {}, BX);

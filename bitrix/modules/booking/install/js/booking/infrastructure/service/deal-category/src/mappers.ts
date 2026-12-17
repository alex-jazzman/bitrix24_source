import {
	type DealCategory,
	type DealCategoryDto,
	type DealCategoryList,
	type DealCategoryListDto,
} from './types';

export function mapDealCategoryListDtoToModel(dto: DealCategoryListDto): DealCategoryList
{
	return {
		crmAvailable: dto.crmAvailable,
		categories: dto.categories.map(
			(categoryDto: DealCategoryDto): DealCategory => mapDealCategoryDtoToModel(categoryDto),
		),
		defaultCategoryId: dto.defaultCategoryId,
		currentCategoryMissing: dto.currentCategoryMissing,
	};
}

function mapDealCategoryDtoToModel(dto: DealCategoryDto): DealCategory
{
	return {
		id: dto.id,
		name: dto.name,
		isDefault: dto.isDefault,
		canAdd: dto.canAdd,
		isHidden: dto.isHidden,
	};
}

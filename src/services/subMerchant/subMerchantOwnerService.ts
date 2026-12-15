import { associationService } from '../association/associationService';
import { businessService } from '../business/businessService';
import { userService } from '../user/userService';
import { AddressDTO } from '../../types/businesses/addressModel';
import { AssociationDto } from '../../types/association/associationDto';
import { BusinessDto } from '../../types/businesses/businessModel';
import { UserDTO, UserStatusEnum } from '../../types/users/userModel';
import { SubMerchantOwner, SubMerchantOwnerType } from '../../types/subMerchant';

const RESULT_LIMIT = 10;

const addressText = (address?: AddressDTO) =>
  address
    ? [address.street, address.description, [address.district, address.city].filter(Boolean).join(' / ')]
        .map((part) => part?.trim())
        .filter(Boolean)
        .join(', ')
    : '';

const placeText = (address?: AddressDTO) => [address?.district, address?.city].filter(Boolean).join(', ');

const fromAssociation = (item: AssociationDto): SubMerchantOwner => ({
  ownerType: 'ASSOCIATION',
  ownerId: item.id,
  displayName: item.name,
  subtitle: placeText(item.address) || item.email,
  imageUrl: item.logoUrl || item.profileImageUrl,
  email: item.email,
  phone: item.phoneNumber,
  address: addressText(item.address),
  iban: item.bankAccountInfo?.iban,
  taxNumber: item.taxNumber,
});

const fromBusiness = (item: BusinessDto): SubMerchantOwner => ({
  ownerType: 'BUSINESS',
  ownerId: item.id,
  displayName: item.name,
  subtitle: [item.categoryName, placeText(item.address)].filter(Boolean).join(', ') || item.email,
  imageUrl: item.logoUrl || item.profileImageUrl,
  email: item.email,
  phone: item.phoneNumber,
  address: addressText(item.address),
});

const fromUser = (item: UserDTO): SubMerchantOwner => {
  const fullName = [item.firstName, item.lastName].filter(Boolean).join(' ').trim();
  return {
    ownerType: 'INDIVIDUAL',
    ownerId: item.id,
    displayName: fullName || item.displayName || item.email,
    subtitle: item.email,
    imageUrl: item.imageUrl,
    email: item.email,
    phone: item.gsmNo ? `${item.gsmNo.startsWith('+') ? '' : item.phoneCode ?? ''}${item.gsmNo}` : undefined,
    firstName: item.firstName,
    lastName: item.lastName,
    address: addressText(item.currentAddress),
  };
};

export const subMerchantOwnerService = {
  search: async (ownerType: SubMerchantOwnerType, term: string): Promise<SubMerchantOwner[]> => {
    if (ownerType === 'ASSOCIATION') {
      const response = await associationService.getAllAssociations(term, 0, RESULT_LIMIT);
      // Uç, aramada tam dernek kaydını döndürür; özet tipi panelde dar tanımlı.
      const content = (response.data?.content ?? []) as unknown as AssociationDto[];
      return content.slice(0, RESULT_LIMIT).map(fromAssociation);
    }
    if (ownerType === 'BUSINESS') {
      const response = await businessService.getAllBusinesses({ keyword: term, page: 0, size: RESULT_LIMIT });
      return (response.data?.content ?? []).map(fromBusiness);
    }
    const response = await userService.getAllUsers({
      keyword: term,
      page: 0,
      size: RESULT_LIMIT,
      status: UserStatusEnum.ACTIVE,
    });
    return (response.data?.content ?? []).map(fromUser);
  },

  getById: async (ownerType: SubMerchantOwnerType, ownerId: string): Promise<SubMerchantOwner> => {
    if (ownerType === 'ASSOCIATION') {
      return fromAssociation((await associationService.getAssociationById(ownerId)).data);
    }
    if (ownerType === 'BUSINESS') {
      return fromBusiness((await businessService.getBusinessById(ownerId)).data);
    }
    return fromUser((await userService.getUserAdmin(ownerId)).data);
  },
};

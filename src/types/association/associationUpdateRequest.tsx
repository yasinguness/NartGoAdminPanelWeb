import { BusinessStatus } from '../enums/businessStatus';

export interface AssociationUpdateRequest {
  name?: string;
  description?: string;
  federationId?: string;
  taxNumber?: string;
  shortDescription?: string;
  /** Gönderilmezse sunucu görseli siler. */
  logoUrl?: string;
  coverImageUrl?: string;
  galleryImages?: string[];
  whatsappNumber?: string;
  /** Gönderilmezse sunucu kapatır. */
  hasOnlinePayment: boolean;
  hasSubscriptionSystem: boolean;
  website?: string;
  email?: string;
  phoneNumber?: string;
  status?: BusinessStatus;
}

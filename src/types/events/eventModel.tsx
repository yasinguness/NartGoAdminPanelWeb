import { AddressDTO } from '../businesses/addressModel';

export enum EventStatus {
    ACTIVE = 'ACTIVE',
    CANCELLED = 'CANCELLED',
    PASSIVE = 'PASSIVE',
    COMPLETED = 'COMPLETED'
}

export enum PaymentStatus {
    PENDING = 'PENDING',
    PAID = 'PAID',
    REFUNDED = 'REFUNDED',
    CANCELLED = 'CANCELLED'
}

export enum JoinStatus {
    PENDING = 'PENDING',
    CONFIRMED = 'CONFIRMED',
    CANCELLED = 'CANCELLED',
    COMPLETED = 'COMPLETED'
}

export interface EventCategoryDto {
    id: string;
    name: string;
    description?: string;
}

export interface ImageDTO {
    id: string;
    fileName: string;
    originalFileName: string;
    contentType: string;
    size: number;
    path: string;
    url: string;
    thumbnailUrl: string;
    createdAt: string;
    updatedAt: string;
}

export interface ParticipationDTO {
    id: string;
    userId: string;
    eventId: string;
    ticketCode?: string;
    paymentStatus: PaymentStatus;
    status: JoinStatus;
    joinedAt: string;
    userName: string;
    userImage: string;
}

export interface EventResponseDTO {
    id: string;
    name: string;
    description: string;
    address: AddressDTO;
    eventTime: string;
    endTime: string;
    eventTimeZone?: string;
    maxParticipants: number;
    currentParticipants: number;
    image: string;
    ticketPrice: number;
    category: EventCategoryDto;
    organizerId: string;
    organizerFirstName?: string;
    organizerLastName?: string;
    organizerEmail?: string;
    currency?: string;
    isPaid: boolean;
    /**
     * Ücretli etkinliğin biletleri NartGo'dan mı satılıyor.
     * `isPaid` ücret olup olmadığını, bu alan satışın nerede olduğunu söyler.
     * `undefined` = bilinmiyor (eski kayıt); iddia edilmez.
     */
    ticketsSoldOnNartgo?: boolean;
    /** Instagram, web sitesi; `url` ve `label` sunucudan gelir. */
    links?: EventLink[];
    isFeatured: boolean;
    isPrivate: boolean;
    checkInEnabled?: boolean;
    registrationDeadline: string;
    cancellationPolicy: string;
    additionalInfo: string;
    status: EventStatus;
    createdAt: string;
    updatedAt: string;
    isRegistrationOpen: boolean;
    images: ImageDTO[];
    participants: ParticipationDTO[];
    /** NartBusiness görünürlük flag'i (admin panelden yönetilir). */
    isShowNb?: boolean;
}

export interface EventSearchDTO {
    keyword?: string;
    categoryId?: string;
    startDate?: string;
    endDate?: string;
    minPrice?: number;
    maxPrice?: number;
    isPaid?: boolean;
    /** Biletler NartGo'dan mı satılıyor. undefined = bilinmiyor. */
    ticketsSoldOnNartgo?: boolean;
    isFeatured?: boolean;
    isPrivate?: boolean;
    isUpcoming?: boolean;
    hasAvailableSpots?: boolean;
    location?: string;
    latitude?: number;
    longitude?: number;
    radius?: number;
    sortBy?: string;
    status?: string;
}

export interface UpcomingEventDTO {
    id: string;
    title: string;
    eventTime: string;
    address: AddressDTO;
    participations: ParticipationDTO[];
    maxParticipants: number;
    imageUrl: string;
    /** NartBusiness görünürlük flag'i (admin panelden yönetilir). */
    isShowNb?: boolean;
}
/** Etkinlik bağlantısı (docs/plan/nartgo-etkinlik-baglantilari.md). */
export type EventLinkType = 'INSTAGRAM' | 'WEBSITE';
export interface EventLink {
    type: EventLinkType;
    /** Instagram'da hesap adı ("kisnisevent"), web sitesinde https adresi. */
    value: string;
    url?: string;
    label?: string;
}

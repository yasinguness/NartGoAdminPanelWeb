/**
 * Navigasyon tipleri — workspace'lerin ortak sözleşmesi.
 *
 * Nav tanımları eskiden Layout.tsx'in içinde 160 satırlık tek bir dizideydi.
 * İki workspace ortaya çıkınca o dizi ikiye ayrıldı; Layout artık hangi
 * listeyi çizeceğini bilmez, kendisine verilen bölümleri çizer.
 */

import type { ReactNode } from 'react';

export interface NavItem {
    text: string;
    icon: ReactNode;
    path: string;
    /**
     * Sadece görünürlük filtresi. Asıl yetki kararı her zaman
     * ROLE_ROUTE_MAP üzerinden `canAccess(path)` ile verilir; burası
     * menüyü sadeleştirmek içindir, güvenlik sınırı değildir.
     */
    allowedRoles?: string[];
    /**
     * Aynı işin öteki sayfaları: menüde ayrı satır olmaz, sayfanın üstünde
     * sekme olarak görünür. İlk sekme `path` sayfasının kendisidir.
     */
    tabs?: NavTab[];
}

export interface NavTab {
    text: string;
    path: string;
    allowedRoles?: string[];
}

export interface NavSection {
    title: string;
    /** Bölüm satırının simgesi. */
    icon?: ReactNode;
    /** Üst başlık ("Yönetim"); verilmezse bölüm ana alandır ve en üstte durur. */
    group?: string;
    items: NavItem[];
    /** Tüm öğeleri filtrelense bile bölümü tamamen gizlemek için. */
    allowedRoles?: string[];
}

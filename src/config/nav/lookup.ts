import type { NavItem, NavSection } from './types';

/** Menüde satırı olmayan sayfaların adı ve geri dönülecek liste. */
const DETAIL_TITLES: [RegExp, string][] = [
    [/^\/event-creation/, 'Yeni Etkinlik'],
    [/^\/events\/[^/]+$/, 'Etkinlik'],
    [/^\/my-events\/.+/, 'Etkinlik'],
    [/^\/users\/360/, 'Kişi Özeti'],
    [/^\/users\/[^/]+$/, 'Kullanıcı'],
    [/^\/associations\/(create|new|yeni)/, 'Yeni Dernek'],
    [/^\/associations\/.+/, 'Dernek'],
    [/^\/businesses\/(create|new)/, 'Yeni İşletme'],
    [/^\/businesses\/[^/]+$/, 'İşletme'],
    [/^\/music\/albums\/yeni/, 'Albüm Yükle'],
    [/^\/music\/albums\/[^/]+$/, 'Albüm'],
    [/^\/music\/lists\/[^/]+$/, 'Liste'],
    [/^\/music\/works\/aktar/, 'Toplu Şarkı Aktar'],
    [/^\/music\/works\/[^/]+$/, 'Şarkı'],
    [/^\/music\/recordings\//, 'Zamanlama'],
    [/^\/music\/listening\/dinleyici\//, 'Dinleyici'],
    [/^\/music\/listening\/sarki\//, 'Şarkının Dinlenmesi'],
    [/^\/raffle\/.+/, 'Çekiliş'],
    [/^\/seat-templates\/.+/, 'Salon Planı'],
    [/^\/sub-merchants\/.+/, 'Alt Üye İşyeri'],
    [/^\/(content|articles)/, 'Yazı'],
];

/** Menüde yeri olmayan ama bir listeye ait sayfalar. */
const PARENT: [RegExp, string][] = [
    [/^\/event-creation/, '/events'],
    [/^\/music\/recordings\//, '/music/works'],
    [/^\/heritage\/(photos|voices|announcements)/, '/heritage/desk'],
    [/^\/(content|articles)/, '/editor-masasi'],
];

export const tabPaths = (item: NavItem) => [item.path, ...(item.tabs ?? []).map((t) => t.path)];

export interface NavMatch {
    section?: NavSection;
    item?: NavItem;
    /** Menüde ya da sekmede kendisi olmayan bir alt sayfa. */
    detail: boolean;
    title: string;
}

/** Adresin menüdeki yeri: birebir eşleşen ya da adresin önüne en uzun oturan yol. */
export function matchNav(sections: NavSection[], pathname: string): NavMatch {
    const at = PARENT.find(([re]) => re.test(pathname))?.[1] ?? pathname;
    let best: { section: NavSection; item: NavItem; path: string } | null = null;
    for (const section of sections) {
        for (const item of section.items) {
            for (const path of tabPaths(item)) {
                const hit = at === path || (path !== '/dashboard' && at.startsWith(`${path}/`));
                if (hit && path.length > (best?.path.length ?? 0)) best = { section, item, path };
            }
        }
    }
    const detail = !!best && pathname !== best.path;
    const tab = best?.item.tabs?.find((t) => t.path === best?.path);
    const own = DETAIL_TITLES.find(([re]) => re.test(pathname))?.[1];
    return {
        section: best?.section,
        item: best?.item,
        detail,
        title: (detail || !best ? own : undefined) ?? tab?.text ?? best?.item.text ?? 'NartGo Paneli',
    };
}

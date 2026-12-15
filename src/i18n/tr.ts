// Türkçe arayüz metinleri. Birden fazla yerde geçen sözcükler ve bildirimler burada durur;
// tek bir bileşene ait etiketler o bileşenin içinde Türkçe yazılır.

import type { Blade, Corner, HoleShape, MaterialKind, MountKind } from '../model/types';

export const tr = {
  cut: {
    done: 'Kesildi ✂︎ Kesim yolunu sonradan düzenleyebilirsin',
    knifeDone: 'Parça çıktı, yerinde pencere kaldı',
    tearDone: 'İkiye yırtıldı',
    flattened: 'Kesim resme işlendi, Kesikler klasörüne de kaydedildi',
    missingImage: 'resim bulunamadı',
    pieceSuffix: '(parça)',
    tornSuffix: '(yırtık)',
    cutSuffix: '(kesik)',
    couldNot: 'Kesilemedi',
    drawLoop: 'Kesmek istediğin yerin çevresini çiz',
    drawKnife: 'Bıçakla oyulacak yeri çiz: parça çıkar, yerinde pencere kalır',
    drawTear: 'Yırtmak için kağıdın üstünden bir çizgi çek',
  },
  blades: {
    straight: 'Düz', pinking: 'Zikzak', wavy: 'Dalgalı', deckle: 'Tırtıklı',
  } satisfies Record<Blade, string>,
  materials: {
    paper: 'Kağıt', cardstock: 'Karton', vellum: 'Aydınger', photo: 'Fotoğraf', sticker: 'Sticker',
    puffy: 'Kabarık', epoxy: 'Epoksi', acetate: 'Asetat',
  } satisfies Record<MaterialKind, string>,
  mounts: {
    glued: 'Yapışık', popDot: 'Pop-dot', cornerTape: 'Köşe bandı', photoCorners: 'Foto köşeliği',
  } satisfies Record<MountKind, string>,
  corners: { tl: 'Sol üst', tr: 'Sağ üst', bl: 'Sol alt', br: 'Sağ alt' } satisfies Record<Corner, string>,
  holes: {
    circle: 'Daire', heart: 'Kalp', arch: 'Kemer', rect: 'Dikdörtgen', star: 'Yıldız', free: 'Serbest',
  } satisfies Record<HoleShape, string>,
  attach: {
    clipped: 'Kağıda takıldı: kağıdı taşıyınca o da gelir',
    released: 'Serbest bırakıldı',
  },
  common: {
    remove: 'Kaldır', cancel: 'Vazgeç', done: 'Bitti', close: 'Kapat', reset: 'Sıfırla', add: 'Ekle',
  },
};

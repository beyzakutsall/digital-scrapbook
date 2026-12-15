import type { CSSProperties } from 'react';
import type { CoverSpec } from '../model/types';
import { useAssetUrl } from '../lib/assets';

const MATERIAL: Record<CoverSpec['material'], string> = {
  linen: 'repeating-linear-gradient(0deg, rgba(255,255,255,.06) 0 2px, transparent 2px 4px), repeating-linear-gradient(90deg, rgba(0,0,0,.06) 0 2px, transparent 2px 4px)',
  leather: 'radial-gradient(circle at 30% 20%, rgba(255,255,255,.14), transparent 60%), radial-gradient(rgba(0,0,0,.10) 1px, transparent 1.5px)',
  kraft: 'radial-gradient(rgba(60,30,0,.18) 1px, transparent 1.4px), linear-gradient(135deg, rgba(255,255,255,.08), rgba(0,0,0,.08))',
  velvet: 'radial-gradient(ellipse at 40% 30%, rgba(255,255,255,.22), transparent 55%), linear-gradient(180deg, rgba(0,0,0,.0), rgba(0,0,0,.25))',
  paper: 'linear-gradient(135deg, rgba(255,255,255,.12), rgba(0,0,0,.05))',
};

export function CoverView({ cover, w, h, width }: { cover: CoverSpec; w: number; h: number; width: number }) {
  const img = useAssetUrl(cover.imageAssetId);
  const height = (h / w) * width;
  const style: CSSProperties = {
    width, height, backgroundColor: cover.color,
    backgroundImage: MATERIAL[cover.material],
    backgroundSize: cover.material === 'leather' || cover.material === 'kraft' ? 'auto, 5px 5px' : undefined,
  };
  return (
    <div className="cover" style={style}>
      <div className="cover-spine" />
      {img && <img className="cover-img" src={img} alt="" />}
      <div className="cover-title" style={{ fontFamily: `'${cover.titleFont}'`, color: cover.titleColor, fontSize: width * 0.11 }}>
        {cover.title}
      </div>
      {cover.strap && <div className="cover-strap" />}
    </div>
  );
}

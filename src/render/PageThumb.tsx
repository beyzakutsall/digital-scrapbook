import { memo } from 'react';
import type { Page } from '../model/types';
import { PageView } from './PageView';
import type { RenderEnv } from './LayerView';

const env: RenderEnv = { playing: false };

/** A live, scaled-down render of a page (no rasterising needed). */
export const PageThumb = memo(function PageThumb({ page, w, h, width }: { page: Page; w: number; h: number; width: number }) {
  const k = width / w;
  return (
    <div className="page-thumb" style={{ width, height: h * k }}>
      <div style={{ transform: `scale(${k})`, transformOrigin: '0 0', width: w, height: h, pointerEvents: 'none' }}>
        <PageView page={page} w={w} h={h} env={env} clip />
      </div>
    </div>
  );
});

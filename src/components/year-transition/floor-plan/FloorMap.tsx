'use client';

import type { FloorPlan, FloorRoom, RoomKind } from '@/lib/year-transition/floorPlan';

export type RoomView = {
  /** 첫 줄 (학급 "3-1" 또는 방 이름) */
  title: string;
  /** 둘째 줄 (담임) */
  sub?: string;
  /** 셋째 줄 (올해 쓰는 학급) */
  note?: string;
  tone: 'class' | 'changed' | 'error' | 'empty' | 'other';
};

type Props = {
  floor: FloorPlan;
  viewOf: (roomId: string) => RoomView;
  selectedId: string | null;
  onSelect: (roomId: string) => void;
};

const KIND_FILL: Record<RoomKind, string> = {
  elem: '#ffffff',
  middle: '#e2e8f0',
  common: '#f1f5f9',
  library: '#ede9fe',
  wc: '#f8fafc',
  stair: 'url(#fp-stair)',
  lift: '#cbd5e1',
  blank: '#f8fafc',
  garden: '#dcfce7',
  hatch: 'url(#fp-hatch)',
  void: '#f8fafc',
};

const TONE: Record<RoomView['tone'], { fill: string; stroke: string; text: string }> = {
  class: { fill: '#d1fae5', stroke: '#059669', text: '#064e3b' },
  changed: { fill: '#fef3c7', stroke: '#b45309', text: '#78350f' },
  error: { fill: '#ffe4e6', stroke: '#b01e23', text: '#881337' },
  empty: { fill: '#ffffff', stroke: '#64748b', text: '#475569' },
  other: { fill: '#f0fdf4', stroke: '#64748b', text: '#334155' },
};

function Lines({ room, lines }: { room: FloorRoom; lines: { text: string; size: number; bold?: boolean; color: string }[] }) {
  const heights = lines.map((l) => l.size * 1.2);
  let y = room.y + (room.h - heights.reduce((a, b) => a + b, 0)) / 2;
  return (
    <>
      {lines.map((l, i) => {
        const cy = y + heights[i] / 2;
        y += heights[i];
        return (
          <text key={i} x={room.x + room.w / 2} y={cy} textAnchor="middle" dominantBaseline="central" fontSize={l.size} fontWeight={l.bold ? 800 : 500} fill={l.color} pointerEvents="none">
            {l.text}
          </text>
        );
      })}
    </>
  );
}

function StaticRoom({ room }: { room: FloorRoom }) {
  const label = room.label || (room.kind === 'wc' ? '화장실' : room.kind === 'lift' ? '승강기' : '');
  const color = room.kind === 'library' ? '#5b21b6' : '#475569';
  return (
    <g>
      <rect x={room.x} y={room.y} width={room.w} height={room.h} fill={KIND_FILL[room.kind]} stroke="#94a3b8" strokeWidth={0.8} />
      {room.kind === 'void' && (
        <path d={`M${room.x} ${room.y}L${room.x + room.w} ${room.y + room.h}M${room.x + room.w} ${room.y}L${room.x} ${room.y + room.h}`} stroke="#cbd5e1" />
      )}
      {label && <Lines room={room} lines={label.split('\n').map((text) => ({ text, size: room.w < 30 ? 7 : 9, color }))} />}
    </g>
  );
}

/** 건물 한 층의 평면도. 초등이 쓰는 방만 누를 수 있고 중등 교실은 위치 참고용으로 회색 표시한다 */
export function FloorMap({ floor, viewOf, selectedId, onSelect }: Props) {
  return (
    <div className="overflow-x-auto overscroll-x-contain">
      <svg viewBox={`0 0 ${floor.width} ${floor.height}`} className="block w-full min-w-[850px]" role="group" aria-label={`${floor.label} 교실 배치도`}>
        <defs>
          <pattern id="fp-stair" width="4" height="4" patternUnits="userSpaceOnUse">
            <rect width="4" height="4" fill="#ffffff" />
            <path d="M0 0H4" stroke="#94a3b8" strokeWidth="1" />
          </pattern>
          <pattern id="fp-hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <rect width="6" height="6" fill="#f8fafc" />
            <path d="M0 0V6" stroke="#cbd5e1" strokeWidth="1.5" />
          </pattern>
        </defs>
        {floor.rooms.map((room) => {
          if (room.kind !== 'elem') return <StaticRoom key={room.id} room={room} />;
          const v = viewOf(room.id);
          const tone = TONE[v.tone];
          const selected = selectedId === room.id;
          const isClass = v.tone !== 'other' && v.tone !== 'empty';
          return (
            <g
              key={room.id}
              role="button"
              tabIndex={0}
              aria-pressed={selected}
              aria-label={[v.title, v.sub, v.note].filter(Boolean).join(', ').replace(/\n/g, ' ')}
              className="cursor-pointer focus:outline-none focus-visible:[&>rect]:stroke-[4]"
              onClick={() => onSelect(room.id)}
              onKeyDown={(e) => {
                if (e.key !== 'Enter' && e.key !== ' ') return;
                e.preventDefault();
                onSelect(room.id);
              }}
            >
              <rect
                x={room.x + 1}
                y={room.y + 1}
                width={room.w - 2}
                height={room.h - 2}
                fill={tone.fill}
                stroke={selected ? '#2471b2' : tone.stroke}
                strokeWidth={selected ? 3.5 : 1}
              />
              <Lines
                room={room}
                lines={[
                  ...v.title.split('\n').map((text) => ({ text, size: isClass ? 15 : 9, bold: isClass, color: tone.text })),
                  ...(v.sub ? [{ text: v.sub, size: 9.5, color: '#1e293b' }] : []),
                  ...(v.note ? [{ text: v.note, size: 8, color: '#475569' }] : []),
                ]}
              />
            </g>
          );
        })}
      </svg>
    </div>
  );
}

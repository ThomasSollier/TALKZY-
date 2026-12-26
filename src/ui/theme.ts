import type { Status } from '../core/types.ts';
export const C = {
  night: '#0B1437', card: '#16214A', line: '#2A376B', turquoise: '#1FD6C9', green: '#2ECC71',
  orange: '#FF9F1C', red: '#E5383B', gray: '#8A91A8', text: '#FFFFFF', muted: '#B4BCDA',
};
export const STATUS: Record<Status, { label: string; color: string }> = {
  available: { label: 'Disponible', color: C.green },
  dnd: { label: 'Ne pas déranger', color: C.red },
};

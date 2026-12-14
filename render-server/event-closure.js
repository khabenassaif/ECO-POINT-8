const closedAt = new Date(process.env.ECO_POINT_EVENT_CLOSED_AT || '');
export const eventClosedAt = Number.isFinite(closedAt.getTime()) ? closedAt.toISOString() : null;

export function configuredWinners() {
  try {
    const names = JSON.parse(process.env.ECO_POINT_EVENT_WINNERS || '[]');
    if (Array.isArray(names) && names.length === 3 && names.every(name => typeof name === 'string' && name.trim())) {
      return names.map(name => name.trim());
    }
  } catch {
    return [];
  }
  return [];
}

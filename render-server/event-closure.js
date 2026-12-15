const closedAt = new Date(process.env.ECO_POINT_EVENT_CLOSED_AT || '');
export const eventClosedAt = Number.isFinite(closedAt.getTime()) ? closedAt.toISOString() : null;
export const simulatedPoints = [185, 160, 145, 130, 115, 110, 95, 75, 65, 60];
export const contestPrizes = [
  { place: 1, name: 'Mouse JETE MO106', image: '/images/jete-mouse.webp', label: 'JUARA 1' },
  { place: 2, name: 'Earphone JETE Eazy 3', image: '/images/jete-earphone.webp', label: 'JUARA 2' },
  { place: 3, name: 'Mousepad JETE', image: '/images/jete-mousepad.webp', label: 'JUARA 3' }
];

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

export function renderClosedEvent(template) {
  const winners = configuredWinners();
  if (!winners.length) {
    return template.replace('{{EVENT_RESULTS}}', '<h1>Acara telah ditutup</h1><p class="message">Pemenang segera diumumkan dan akan dihubungi oleh panitia.</p>');
  }
  const escaped = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  const cards = contestPrizes.map(({ place, name, image }, index) => `
    <li class="prize-card">
      <span class="place">Juara ${place}</span>
      <h2>${winners[index].replace(/[&<>"']/g, character => escaped[character])}</h2>
      <p class="score"><strong>${simulatedPoints[index]}</strong> poin</p>
      <figure>
        <img src="${image}" alt="" width="640" height="640">
        <figcaption>Mendapatkan <strong>${name}</strong></figcaption>
      </figure>
    </li>`).join('');
  return template.replace('{{EVENT_RESULTS}}', () => `
    <h1>Selamat untuk para juara!</h1>
    <p class="message">Acara telah ditutup. Panitia akan menghubungi para juara untuk penyerahan hadiah. Angka poin di bawah adalah angka contoh.</p>
    <ol class="podium" aria-label="Juara Eco-Point">${cards}</ol>`);
}

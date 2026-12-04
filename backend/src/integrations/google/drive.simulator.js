// Demo mode (YOUTUBE_SIMULATOR=true): a fake Drive folder showing every naming style the importer understands.

const iso = (days) => new Date(Date.now() + days * 864e5).toISOString().slice(0, 10);
const dmy = (days) => { const [y, m, d] = iso(days).split('-'); return `${d}-${m}-${y}`; };

export function simulatedDriveFolder(folderId) {
  return { id: folderId, name: `Demo YouTube uploads (${folderId.slice(0, 6)})`, mimeType: 'application/vnd.google-apps.folder' };
}

export function simulatedDriveFiles(folderId) {
  const base = { mimeType: 'video/mp4', size: '48000000', videoMediaMetadata: { width: 1920, height: 1080, durationMillis: '95000' } };
  const f = (n, name, description = '', createdDaysAgo = 1) => ({
    ...base, id: `sim-${folderId}-${n}`, name, description,
    createdTime: new Date(Date.now() - createdDaysAgo * 864e5).toISOString(),
    webViewLink: `https://drive.google.com/file/d/sim-${folderId}-${n}/view`,
  });
  return [
    f(1, `${iso(2)} 18-30 Product launch teaser.mp4`, 'Our biggest launch of the year.\n\n#launch #ritzmediaworld'),
    f(2, `Client testimonial - ${dmy(4)} 11am.mp4`, 'Hear from our clients.'),
    f(3, 'Behind the scenes.mov', 'A day at the office.\nPublish: ' + dmy(6) + ' 7:15 pm', 2),
    f(4, 'Office tour raw cut.mp4', 'No date yet, still editing.', 3),
    f(5, `${iso(-3)} Old webinar recording.mp4`, '', 5),
  ];
}

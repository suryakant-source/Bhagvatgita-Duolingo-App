/**
 * Generates a 4:5 (Instagram-ready) streak share card on a canvas and shares it via the
 * Web Share API, falling back to a PNG download. Duolingo's shareable milestone cards
 * drove a 5-10x jump in organic sharing — the card is the artifact people post.
 */
export async function shareStreakCard(streak: number): Promise<'shared' | 'downloaded'> {
  const W = 1080;
  const H = 1350;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  // warm cream background with a soft radial glow
  ctx.fillStyle = '#FFFCF7';
  ctx.fillRect(0, 0, W, H);
  const glow = ctx.createRadialGradient(W / 2, 470, 60, W / 2, 470, 560);
  glow.addColorStop(0, '#FFF0DC');
  glow.addColorStop(1, 'rgba(255,240,220,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);

  // halo ring
  ctx.strokeStyle = '#F9C98A';
  ctx.lineWidth = 14;
  ctx.beginPath();
  ctx.arc(W / 2, 470, 300, 0, Math.PI * 2);
  ctx.stroke();

  // flame
  ctx.font = '420px serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('🔥', W / 2, 480);

  // streak count
  ctx.fillStyle = '#F4972D';
  ctx.font = '900 300px system-ui, sans-serif';
  ctx.fillText(String(streak), W / 2, 940);

  ctx.font = '900 92px system-ui, sans-serif';
  ctx.fillText('day streak!', W / 2, 1075);

  ctx.fillStyle = '#8A7A66';
  ctx.font = '700 44px system-ui, sans-serif';
  ctx.fillText('Learning the Bhagavad Gita, one verse a day', W / 2, 1185);

  ctx.fillStyle = '#3BB5F8';
  ctx.font = '900 54px system-ui, sans-serif';
  ctx.fillText('GITA YOGA', W / 2, 1275);

  const blob = await new Promise<Blob>((resolve) =>
    canvas.toBlob((b) => resolve(b!), 'image/png')
  );
  const file = new File([blob], `gita-yoga-${streak}-day-streak.png`, { type: 'image/png' });

  if (typeof navigator !== 'undefined' && navigator.canShare?.({ files: [file] })) {
    await navigator.share({
      files: [file],
      title: `${streak} day streak on Gita Yoga`,
      text: `I'm on a ${streak} day streak learning the Bhagavad Gita on Gita Yoga!`
    });
    return 'shared';
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = file.name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
  return 'downloaded';
}

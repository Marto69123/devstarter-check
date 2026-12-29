export function readinessScore({ pass, warn, error }) {
  const total = pass + warn + error;
  return total ? Math.round(100 * pass / total) : null;
}

export function guide({ checks }) {
  const lines = ['DevStarter next steps'];
  for (const [status, heading] of [
    ['error', 'Fix first'], ['warn', 'Review next'], ['info', 'Notes']
  ]) {
    const group = checks.filter(check => check.status === status);
    if (!group.length) continue;
    lines.push('', heading);
    for (const { message, suggestion } of group) {
      lines.push('- ' + message);
      if (suggestion) lines.push('  ' + suggestion);
    }
  }
  if (!checks.some(c => c.status === 'error' || c.status === 'warn')) {
    lines.push('', 'No errors or warnings.');
  }
  return lines.join('\n');
}

import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { leaksGameAddress, onOpenGame, OPENGAME_SITE_LABEL, ownAddressLink, siteLabelFor } from '../src/core/social/shareLinks';

describe('the game\'s own address is never shared on OpenGame (R8)', () => {
  const modes = ['starting', 'hosted', 'local', 'offline'];
  it('is on OpenGame for every mode but offline', () => {
    for (const m of ['starting', 'hosted', 'local']) expect(onOpenGame(m, 'example.com')).toBe(true);
    expect(onOpenGame('offline', 'example.com')).toBe(false);
  });
  it('is on OpenGame by address even if the SDK failed to start there', () => {
    for (const h of ['k3v9q2m7x4ab.opengame.gg', 'p-abc123.opengame.gg', 'opengame.gg', 'opengame.io', 'www.opengame.io', 'OPENGAME.GG']) expect(onOpenGame('offline', h)).toBe(true);
    expect(onOpenGame('offline', 'notopengame.gg.evil.com')).toBe(false);
    expect(onOpenGame('offline', 'opengame.gg.example.com')).toBe(false);
  });
  it('builds no own-address link on OpenGame, and the old link elsewhere', () => {
    for (const m of ['starting', 'hosted', 'local']) expect(ownAddressLink(m, 'https://x.opengame.gg', '/', 'x.opengame.gg', 'CODE')).toBeNull();
    expect(ownAddressLink('offline', 'https://x.opengame.gg', '/', 'x.opengame.gg', 'CODE')).toBeNull(); // by address
    expect(ownAddressLink('offline', 'https://chronicleofchagy.netlify.app', '/', 'chronicleofchagy.netlify.app', 'CODE')).toBe('https://chronicleofchagy.netlify.app/?c=CODE');
  });
  it('prints a fixed label on the card on OpenGame, and host and path elsewhere', () => {
    for (const m of ['hosted', 'local', 'starting']) expect(siteLabelFor(m, 'k3v9.opengame.gg', 'k3v9.opengame.gg', '/')).toBe(OPENGAME_SITE_LABEL);
    expect(siteLabelFor('offline', 'k3v9.opengame.gg', 'k3v9.opengame.gg', '/')).toBe(OPENGAME_SITE_LABEL);
    expect(siteLabelFor('offline', 'example.com', 'example.com', '/play/index.html')).toBe('example.com/play');
  });
  it('never puts an OpenGame game address in a link or label, for any mode, host or path', () => {
    fc.assert(fc.property(fc.constantFrom(...modes), fc.stringMatching(/^[a-z0-9]{3,12}$/), fc.constantFrom('opengame.gg', 'opengame.io'), fc.constantFrom('/', '/index.html', '/a/b'), (mode, label, domain, path) => {
      const host = `${label}.${domain}`;
      const link = ownAddressLink(mode, `https://${host}`, path, host, 'ABC');
      return link === null && !leaksGameAddress(siteLabelFor(mode, host, host, path));
    }));
  });
  it('leaksGameAddress finds a game address and nothing else', () => {
    expect(leaksGameAddress('see https://k3v9q2m7x4ab.opengame.gg/?c=1')).toBe(true);
    expect(leaksGameAddress('https://opengame.io/g/abc?join=ABCD2345')).toBe(false);
    expect(leaksGameAddress(OPENGAME_SITE_LABEL)).toBe(false);
  });
});

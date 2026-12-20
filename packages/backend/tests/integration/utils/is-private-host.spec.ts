import { isPrivateHost, isPrivateIp } from '@utils/is-private-host';

const hostnameOf = (url: string) => new URL(url).hostname;

describe('isPrivateHost', () => {
  it('Should accept public hostnames and public IPs', () => {
    expect(isPrivateHost('cdn.example.com')).toBe(false);
    expect(isPrivateHost('8.8.8.8')).toBe(false);
    expect(isPrivateHost('172.32.0.1')).toBe(false);
    expect(isPrivateHost('[2606:4700:4700::1111]')).toBe(false);
    expect(isPrivateHost('[64:ff9b::808:808]')).toBe(false);
    expect(isPrivateHost('[2002:808:808::]')).toBe(false);
    expect(isPrivateHost('[::ffff:0:808:808]')).toBe(false);
  });

  it('Should reject loopback and the unspecified address', () => {
    expect(isPrivateHost('localhost')).toBe(true);
    expect(isPrivateHost('LOCALHOST')).toBe(true);
    expect(isPrivateHost('127.0.0.1')).toBe(true);
    expect(isPrivateHost('127.255.255.254')).toBe(true);
    expect(isPrivateHost('0.0.0.0')).toBe(true);
    expect(isPrivateHost('[::1]')).toBe(true);
    expect(isPrivateHost('[::]')).toBe(true);
  });

  it('Should reject private, CGNAT and link-local IPv4 ranges', () => {
    expect(isPrivateHost('10.0.0.1')).toBe(true);
    expect(isPrivateHost('172.16.0.1')).toBe(true);
    expect(isPrivateHost('172.31.255.255')).toBe(true);
    expect(isPrivateHost('192.168.1.1')).toBe(true);
    expect(isPrivateHost('100.64.0.1')).toBe(true);
    expect(isPrivateHost('169.254.169.254')).toBe(true);
  });

  it('Should reject unique local and link-local IPv6 ranges', () => {
    expect(isPrivateHost('[fc00::1]')).toBe(true);
    expect(isPrivateHost('[fd12:3456:789a::1]')).toBe(true);
    expect(isPrivateHost('[fe80::1]')).toBe(true);
  });

  it('Should reject IPv4-mapped IPv6 addresses of private ranges', () => {
    expect(isPrivateHost(hostnameOf('http://[::ffff:127.0.0.1]'))).toBe(true);
    expect(isPrivateHost(hostnameOf('http://[::ffff:169.254.169.254]'))).toBe(
      true,
    );
    expect(isPrivateHost(hostnameOf('http://[::ffff:8.8.8.8]'))).toBe(false);
  });

  it('Should reject IPv6 translation and transition ranges with private embedded IPv4', () => {
    expect(isPrivateHost('[64:ff9b::a9fe:a9fe]')).toBe(true);
    expect(isPrivateHost('[64:ff9b::10.0.0.1]')).toBe(true);
    expect(isPrivateHost('[2002:a9fe:a9fe::]')).toBe(true);
    expect(isPrivateHost('[::ffff:0:7f00:1]')).toBe(true);
  });

  it('Should reject local-use NAT64 and IPv6 multicast ranges', () => {
    expect(isPrivateHost('[64:ff9b:1::1]')).toBe(true);
    expect(isPrivateHost('[ff02::1]')).toBe(true);
    expect(isPrivateHost('[ff00::]')).toBe(true);
  });

  it('Should reject the same transition ranges when a DNS lookup returns them', () => {
    expect(isPrivateIp('64:ff9b::a9fe:a9fe')).toBe(true);
    expect(isPrivateIp('2002:a9fe:a9fe::')).toBe(true);
    expect(isPrivateIp('::ffff:0:7f00:1')).toBe(true);
    expect(isPrivateIp('64:ff9b:1::1')).toBe(true);
    expect(isPrivateIp('ff02::1')).toBe(true);
  });

  it('Should accept public IPv4 addresses embedded in transition ranges', () => {
    expect(isPrivateIp('64:ff9b::808:808')).toBe(false);
    expect(isPrivateIp('2002:808:808::')).toBe(false);
    expect(isPrivateIp('::ffff:0:808:808')).toBe(false);
  });

  it('Should reject decimal, octal and hex notations of private IPs', () => {
    expect(isPrivateHost(hostnameOf('http://2130706433'))).toBe(true);
    expect(isPrivateHost(hostnameOf('http://0x7f000001'))).toBe(true);
    expect(isPrivateHost(hostnameOf('http://017700000001'))).toBe(true);
    expect(isPrivateHost(hostnameOf('http://127.1'))).toBe(true);
  });

  it('Should reject local names that a trailing dot would otherwise hide', () => {
    expect(isPrivateHost(hostnameOf('http://localhost./picture.jpg'))).toBe(
      true,
    );
    expect(isPrivateHost('localhost.')).toBe(true);
    expect(isPrivateHost('LOCALHOST...')).toBe(true);
    expect(isPrivateHost('cdn.example.com.')).toBe(false);
  });

  it('Should reject suffixes reserved for loopback and the local link', () => {
    expect(isPrivateHost('anything.localhost')).toBe(true);
    expect(isPrivateHost('printer.local')).toBe(true);
    expect(isPrivateHost('box.localdomain')).toBe(true);
    expect(isPrivateHost('not-local.example.com')).toBe(false);
  });

  it('Should reject malformed IPv6 literals instead of letting them through', () => {
    expect(isPrivateHost('[not:an:address]')).toBe(true);
    expect(isPrivateHost('[::1::2]')).toBe(true);
  });
});
